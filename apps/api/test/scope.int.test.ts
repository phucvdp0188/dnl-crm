import { randomUUID } from 'node:crypto';
import { pgSchema, uuid } from 'drizzle-orm/pg-core';
import { eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Actor, UserActor } from '../src/auth/actor.js';
import { ActorLoader } from '../src/auth/actor-loader.service.js';
import { defineSystemActor } from '../src/auth/system-actor.js';
import { ProblemError } from '../src/common/problem.js';
import { users } from '../src/db/schema/index.js';
import { ScopeService } from '../src/scope/scope.service.js';
import { createUser, type NewUser } from './support/factory.js';
import { createTestDatabase, type TestDatabase } from './support/test-db.js';

/**
 * Bảng khách hàng thật (crm.khach_hang) thuộc S3. Ở đây dựng bảng tạm chỉ có các cột phụ trách
 * để kiểm ScopeService.customerCondition (viết lại Auth.js:scopeCustomers_).
 */
const testScope = pgSchema('test_scope');
const khachHang = testScope.table('khach_hang', {
  id: uuid('id').primaryKey(),
  nvPhuTrach: uuid('nv_phu_trach'),
  truongNhom: uuid('truong_nhom'),
  nvPhapLy: uuid('nv_phap_ly'),
});
const cols = {
  id: khachHang.id,
  nvPhuTrach: khachHang.nvPhuTrach,
  truongNhom: khachHang.truongNhom,
  nvPhapLy: khachHang.nvPhapLy,
};

let tdb: TestDatabase;
let scope: ScopeService;
const id: Record<string, string> = {};
const kh: Record<string, string> = {};
const actor: Record<string, UserActor> = {};

/**
 * Cây quản lý (3 cấp dưới QL1, thêm 1 cấp dưới NV1):
 *   QL1 ─┬─ TN1 ─┬─ NV1 ── NV6
 *        │       └─ NV2 (đã khóa)
 *        └─ TN2 ─┬─ NV3
 *                └─ NV4
 *   QL2 ── NV5          (nhánh khác)
 *   AD, KHA (khách K2), KHB (khách không gắn), NCC
 *   VX ⇄ VY (TN, dữ liệu lỗi có vòng)
 */
beforeAll(async () => {
  tdb = await createTestDatabase();
  scope = new ScopeService(tdb.db);
  const mk = async (name: string, u: Omit<NewUser, 'username'>) => {
    id[name] = await createUser(tdb.db, { username: name.toLowerCase(), ...u });
  };
  await mk('AD', { role: 'AD' });
  await mk('QL1', { role: 'QL' });
  await mk('QL2', { role: 'QL' });
  await mk('TN1', { role: 'TN', manager: id.QL1 });
  await mk('TN2', { role: 'TN', manager: id.QL1 });
  await mk('NV1', { role: 'NV', manager: id.TN1 });
  await mk('NV2', { role: 'NV', manager: id.TN1, status: 'khoa' });
  await mk('NV3', { role: 'NV', manager: id.TN2 });
  await mk('NV4', { role: 'NV', manager: id.TN2 });
  await mk('NV5', { role: 'NV', manager: id.QL2 });
  await mk('NV6', { role: 'NV', manager: id.NV1 });
  await mk('NCC', { role: 'NCC' });
  await mk('VX', { role: 'TN' });
  await mk('VY', { role: 'TN', manager: id.VX });
  await tdb.db.update(users).set({ quanLyTrucTiep: id.VY }).where(eq(users.id, id.VX!));

  for (const k of ['K1', 'K2', 'K3', 'K4', 'K5']) kh[k] = randomUUID();
  await mk('KHA', { role: 'KH', khachHangId: kh.K2 });
  await mk('KHB', { role: 'KH' });

  await tdb.db.execute(sql`create schema test_scope`);
  await tdb.db.execute(
    sql`create table test_scope.khach_hang (id uuid primary key, nv_phu_trach uuid, truong_nhom uuid, nv_phap_ly uuid)`,
  );
  await tdb.db
    .insert(khachHang)
    .values([
      { id: kh.K1!, nvPhuTrach: id.NV1 },
      { id: kh.K2!, truongNhom: id.TN2 },
      { id: kh.K3!, nvPhapLy: id.NV5 },
      { id: kh.K4!, nvPhuTrach: id.NV6 },
      { id: kh.K5! },
    ]);

  const loader = new ActorLoader(tdb.db);
  for (const [name, uid] of Object.entries(id)) {
    actor[name] = await loader.toActor((await loader.findById(uid))!);
  }
});

afterAll(async () => {
  await tdb?.drop();
});

const names = (ids: string[], map: Record<string, string>) =>
  Object.entries(map)
    .filter(([, v]) => ids.includes(v))
    .map(([k]) => k)
    .sort();

async function usersOf(a: Actor) {
  return names(await scope.userIdsInScope(a), id);
}

async function customersOf(a: Actor) {
  const rows = await tdb.db
    .select({ id: khachHang.id })
    .from(khachHang)
    .where(scope.customerCondition(a, cols));
  return names(
    rows.map((r) => r.id),
    kh,
  );
}

describe('usersInScope (Auth.js:scopeUsers_)', () => {
  it('Admin: mọi người dùng', async () => {
    expect(await usersOf(actor.AD!)).toEqual(Object.keys(id).sort());
  });

  it('Quản lý: chính mình + cấp dưới đệ quy, gồm cả người đã khóa', async () => {
    expect(await usersOf(actor.QL1!)).toEqual([
      'NV1',
      'NV2',
      'NV3',
      'NV4',
      'NV6',
      'QL1',
      'TN1',
      'TN2',
    ]);
    expect(await usersOf(actor.QL2!)).toEqual(['NV5', 'QL2']);
  });

  it('Trưởng nhóm: nhánh của mình', async () => {
    expect(await usersOf(actor.TN1!)).toEqual(['NV1', 'NV2', 'NV6', 'TN1']);
    expect(await usersOf(actor.TN2!)).toEqual(['NV3', 'NV4', 'TN2']);
  });

  it('Nhân viên: chỉ chính mình, kể cả khi có người báo cáo cho mình', async () => {
    expect(await usersOf(actor.NV1!)).toEqual(['NV1']);
  });

  it('Khách hàng và nhà cung cấp: chỉ chính mình', async () => {
    expect(await usersOf(actor.KHA!)).toEqual(['KHA']);
    expect(await usersOf(actor.NCC!)).toEqual(['NCC']);
  });

  it('dữ liệu có vòng quản lý vẫn dừng', async () => {
    expect(await usersOf(actor.VX!)).toEqual(['VX', 'VY']);
  });

  it('system actor: mọi người dùng', async () => {
    expect(await usersOf(defineSystemActor('test', []))).toEqual(Object.keys(id).sort());
  });
});

describe('customerCondition (Auth.js:scopeCustomers_)', () => {
  it.each([
    ['AD', ['K1', 'K2', 'K3', 'K4', 'K5']],
    ['QL1', ['K1', 'K2', 'K4']],
    ['QL2', ['K3']],
    ['TN1', ['K1', 'K4']],
    ['TN2', ['K2']],
    ['NV1', ['K1']],
    ['NV3', []],
    ['NV5', ['K3']],
    ['KHA', ['K2']],
    ['KHB', []],
    ['NCC', []],
  ])('%s thấy %j', async (who, expected) => {
    expect(await customersOf(actor[who]!)).toEqual(expected);
  });

  it('system actor thấy mọi khách', async () => {
    expect(await customersOf(defineSystemActor('test', []))).toEqual([
      'K1',
      'K2',
      'K3',
      'K4',
      'K5',
    ]);
  });

  it('assertCustomer cho lệnh ghi', async () => {
    await expect(
      scope.assertCustomer(actor.NV1!, khachHang, cols, kh.K1!),
    ).resolves.toBeUndefined();
    const err = await scope
      .assertCustomer(actor.NV1!, khachHang, cols, kh.K2!)
      .catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ProblemError);
    expect((err as ProblemError).status).toBe(403);
    await expect(scope.assertCustomer(actor.KHA!, khachHang, cols, kh.K3!)).rejects.toBeInstanceOf(
      ProblemError,
    );
    await expect(
      scope.assertCustomer(actor.AD!, khachHang, cols, randomUUID()),
    ).rejects.toBeInstanceOf(ProblemError);
  });
});

describe('directoryCondition (TABLE_ACL.NguoiDung = nd)', () => {
  async function dir(a: Actor) {
    const rows = await tdb.db
      .select({ id: users.id })
      .from(users)
      .where(scope.directoryCondition(a));
    return names(
      rows.map((r) => r.id),
      id,
    );
  }

  it('nhân viên xem cả danh bạ; khách chỉ thấy mình; nhà cung cấp không thấy ai', async () => {
    expect(await dir(actor.NV3!)).toEqual(Object.keys(id).sort());
    expect(await dir(actor.KHA!)).toEqual(['KHA']);
    expect(await dir(actor.NCC!)).toEqual([]);
  });
});
