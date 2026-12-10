import { MA_QUYEN, MA_TRAN_MAC_DINH, MA_VAI_TRO, type MaQuyen, type MaVaiTro } from '@dnl/domain';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { and, eq, inArray } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { can, type UserActor } from '../src/auth/actor.js';
import { ActorLoader } from '../src/auth/actor-loader.service.js';
import { roleIdByCode, seedRbac } from '../src/db/seed.js';
import { permissions, rolePermissions } from '../src/db/schema/index.js';
import { createKhachHang, createUser, DEFAULT_PASSWORD } from './support/factory.js';
import { get, login, startApp } from './support/http.js';
import { createTestDatabase, type TestDatabase } from './support/test-db.js';
import { testEnv } from './support/test-env.js';

let tdb: TestDatabase;
let app: NestFastifyApplication;
const actors = new Map<MaVaiTro, UserActor>();
const tokens = new Map<MaVaiTro, string>();

beforeAll(async () => {
  tdb = await createTestDatabase();
  app = await startApp(testEnv({ DATABASE_URL: tdb.url }));
  const loader = new ActorLoader(tdb.db);
  for (const role of MA_VAI_TRO) {
    const id = await createUser(tdb.db, {
      username: `u_${role.toLowerCase()}`,
      role,
      khachHangId: role === 'KH' ? await createKhachHang(tdb.db) : null,
    });
    actors.set(role, await loader.toActor((await loader.findById(id))!));
    const res = await login(app, `u_${role.toLowerCase()}`, DEFAULT_PASSWORD, {
      ip: `10.1.0.${actors.size}`,
    });
    expect(res.statusCode, res.body).toBe(200);
    tokens.set(role, res.json<{ access_token: string }>().access_token);
  }
});

afterAll(async () => {
  await app?.close();
  await tdb?.drop();
});

const cases = MA_VAI_TRO.flatMap((role) => MA_QUYEN.map((code) => [role, code] as const));

describe('ma trận quyền sau seed: mỗi vai trò × mỗi mã quyền', () => {
  it('đủ 6 × 50 = 300 ca', () => {
    expect(cases).toHaveLength(300);
  });

  it.each(cases)('%s × %s', (role, code) => {
    expect(can(actors.get(role)!, code)).toBe(MA_TRAN_MAC_DINH[role].has(code));
  });
});

describe('PermissionGuard qua HTTP', () => {
  const probes: [string, MaQuyen[]][] = [
    ['/v1/test-probe/kh-xem', ['KH_XEM']],
    ['/v1/test-probe/gia-nhap', ['GIA_NHAP']],
    ['/v1/test-probe/nd-ql', ['ND_QL']],
    ['/v1/test-probe/kh-sua-va-cn-lap', ['KH_SUA', 'CN_LAP']],
  ];
  const httpCases = MA_VAI_TRO.flatMap((role) =>
    probes.map(([url, codes]) => [role, url, codes] as const),
  );

  it.each(httpCases)('%s gọi %s', async (role, url, codes) => {
    const res = await get(app, url, tokens.get(role));
    if (role === 'NCC') {
      // Nhà cung cấp bị chặn trước cả bước kiểm mã quyền (`Auth.js:can_`).
      expect(res.statusCode).toBe(403);
      return;
    }
    const allowed = codes.every((c) => MA_TRAN_MAC_DINH[role].has(c));
    expect(res.statusCode, res.body).toBe(allowed ? 200 : 403);
  });

  it('route không khai báo quyền bị từ chối, kể cả Admin', async () => {
    const res = await get(app, '/v1/test-probe/khong-khai-bao', tokens.get('AD'));
    expect(res.statusCode).toBe(403);
    expect(res.json()).toMatchObject({ code: 'route_not_declared' });
  });

  it('response không bao giờ chứa trường bí mật', async () => {
    const res = await get(app, '/v1/test-probe/ro-ri', tokens.get('NV'));
    expect(res.json()).toEqual({ id: 1, nested: {} });
  });

  it('/v1/me trả đúng danh sách quyền theo ma trận', async () => {
    for (const role of MA_VAI_TRO) {
      const res = await get(app, '/v1/me', tokens.get(role));
      expect(res.statusCode).toBe(200);
      expect(res.json<{ permissions: string[] }>().permissions).toEqual(
        MA_QUYEN.filter((c) => MA_TRAN_MAC_DINH[role].has(c)),
      );
    }
  });
});

describe('Admin không có ngoại lệ ngầm định', () => {
  it('gỡ GIA_NHAP khỏi Admin trong bảng thì Admin bị từ chối ngay', async () => {
    const adminRole = await roleIdByCode(tdb.db, 'AD');
    await tdb.db
      .delete(rolePermissions)
      .where(
        and(eq(rolePermissions.roleId, adminRole), eq(rolePermissions.permissionCode, 'GIA_NHAP')),
      );
    const res = await get(app, '/v1/test-probe/gia-nhap', tokens.get('AD'));
    expect(res.statusCode).toBe(403);
  });

  it('seed chạy lại không ghi đè thay đổi của Admin trên ma trận', async () => {
    const r = await seedRbac(tdb.db);
    expect(r).toEqual({ newRoles: [], newPermissions: [], grantsAdded: 0 });
    const res = await get(app, '/v1/test-probe/gia-nhap', tokens.get('AD'));
    expect(res.statusCode).toBe(403);
  });

  it('mã quyền mới (chưa có trong bảng) được bổ sung kèm quyền mặc định, như nangCapDuLieu_', async () => {
    await tdb.db.delete(permissions).where(eq(permissions.code, 'LICH_SUA'));
    const r = await seedRbac(tdb.db);
    expect(r.newPermissions).toEqual(['LICH_SUA']);
    expect(r.grantsAdded).toBe(2); // QL và AD
    const loader = new ActorLoader(tdb.db);
    expect((await loader.permissionsOfRole(await roleIdByCode(tdb.db, 'QL'))).has('LICH_SUA')).toBe(
      true,
    );
    expect((await loader.permissionsOfRole(await roleIdByCode(tdb.db, 'TN'))).has('LICH_SUA')).toBe(
      false,
    );
  });

  it('nâng cấp 42 → 44 mã (Q13): bản cũ chưa có CN_GIAMTRU, CN_DUYET được bổ sung đúng mặc định', async () => {
    await tdb.db.delete(permissions).where(inArray(permissions.code, ['CN_GIAMTRU', 'CN_DUYET']));
    const r = await seedRbac(tdb.db);
    expect([...r.newPermissions].sort()).toEqual(['CN_DUYET', 'CN_GIAMTRU']);
    expect(r.grantsAdded).toBe(3); // CN_GIAMTRU: AD; CN_DUYET: QL, AD
    const loader = new ActorLoader(tdb.db);
    const ql = await loader.permissionsOfRole(await roleIdByCode(tdb.db, 'QL'));
    expect(ql.has('CN_DUYET')).toBe(true);
    expect(ql.has('CN_GIAMTRU')).toBe(false);
    const ad = await loader.permissionsOfRole(await roleIdByCode(tdb.db, 'AD'));
    expect(ad.has('CN_GIAMTRU') && ad.has('CN_DUYET')).toBe(true);
  });

  it('nâng cấp 44 → 50 mã (S7-M2): bản cũ chưa có BV_* được bổ sung đúng mặc định', async () => {
    const moi = [
      'BV_CHOT',
      'BV_DUYET',
      'BV_KHOASO',
      'BV_MOKHOA',
      'BV_XEMCTY',
      'BV_XEMNHOM',
    ] as const;
    await tdb.db.delete(permissions).where(inArray(permissions.code, [...moi]));
    const r = await seedRbac(tdb.db);
    expect([...r.newPermissions].sort()).toEqual(moi);
    expect(r.grantsAdded).toBe(
      moi.reduce((n, c) => n + MA_VAI_TRO.filter((v) => MA_TRAN_MAC_DINH[v].has(c)).length, 0),
    );
  });
});
