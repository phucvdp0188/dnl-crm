/** Quản lý tài khoản (ND_QL, S5e). Dữ liệu giả từ `support/crm.ts`. */
import { randomUUID } from 'node:crypto';
import { and, eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { roleIdByCode } from '../src/db/seed.js';
import {
  auditLog,
  idempotencyKey,
  refreshTokens,
  rolePermissions,
  users,
} from '../src/db/schema/index.js';
import { datLaiMatKhauCli } from '../src/users/reset-password-cli.js';
import { createUser, DEFAULT_PASSWORD } from './support/factory.js';
import { createCrmWorld, type CrmWorld, type Res } from './support/crm.js';
import { login } from './support/http.js';
import { expectSchema } from './support/openapi.js';

let w: CrmWorld;
let ipSeq = 0;
const ip = () => `10.7.${Math.floor(++ipSeq / 250)}.${ipSeq % 250}`;

beforeAll(async () => {
  w = await createCrmWorld();
});

afterAll(() => w?.close());

/** Gọi bằng access token bất kỳ (không chỉ token có sẵn trong world). */
async function goi(token: string, method: 'GET' | 'POST', url: string, body?: object) {
  const res = await w.app.inject({
    method,
    url,
    headers: {
      authorization: `Bearer ${token}`,
      ...(method === 'POST' ? { 'idempotency-key': randomUUID() } : {}),
    },
    ...(body ? { payload: body } : {}),
  });
  return { status: res.statusCode, body: res.body ? res.json() : null };
}

async function dangNhap(username: string, password = DEFAULT_PASSWORD) {
  const res = await login(w.app, username, password, { ip: ip() });
  return { status: res.statusCode, body: res.json() };
}

/** Tạo tài khoản giả (không qua API) và đăng nhập mobile để có access + refresh. */
async function taiKhoanMoi(username: string, role: 'NV' | 'AD' = 'NV') {
  const id = await createUser(w.tdb.db, {
    username,
    role,
    manager: role === 'NV' ? w.id.TN1 : null,
  });
  const s = await dangNhap(username);
  expect(s.status).toBe(200);
  return {
    id,
    access: s.body.access_token as string,
    refresh: s.body.refresh_token as string,
  };
}

const refresh = (token: string) =>
  w.app.inject({
    method: 'POST',
    url: '/v1/auth/refresh',
    payload: { refresh_token: token },
  });

const tao = (who: string, body: object, key?: string) =>
  w.call(who, 'POST', '/v1/user-accounts', { body, key });

const loi = (res: Res, status: number, code: string) => {
  expect(res.status, JSON.stringify(res.body)).toBe(status);
  expect(res.body.code).toBe(code);
};

describe('quyền', () => {
  it('cần ND_QL: NV, TN, QL mặc định bị chặn; chưa đăng nhập là 401', async () => {
    for (const who of ['NV1', 'TN1', 'QL', 'KHA']) {
      expect((await w.call(who, 'GET', '/v1/user-accounts')).status, who).toBe(403);
    }
    expect((await w.call(null, 'GET', '/v1/user-accounts')).status).toBe(401);
    expect((await w.call('AD', 'GET', '/v1/user-accounts')).status).toBe(200);
  });
});

describe('danh sách và chi tiết', () => {
  it('khớp hợp đồng, lọc, phân trang, không lộ hash', async () => {
    const ds = await w.call('AD', 'GET', '/v1/user-accounts?limit=3');
    expectSchema('UserAccountPage', ds, 200);
    expect(ds.body.rows).toHaveLength(3);
    expect(ds.body.next_cursor).toBeTruthy();
    expect(JSON.stringify(ds.body)).not.toMatch(/argon2|password_hash|salt/i);

    const trang2 = await w.call(
      'AD',
      'GET',
      `/v1/user-accounts?limit=3&cursor=${ds.body.next_cursor}`,
    );
    const ma = [...ds.body.rows, ...trang2.body.rows].map((r: { code: string }) => r.code);
    expect(new Set(ma).size).toBe(6);

    const tim = await w.call('AD', 'GET', '/v1/user-accounts?q=tn1');
    expect(tim.body.rows.map((r: { username: string }) => r.username)).toEqual(['tn1']);
    const kh = await w.call('AD', 'GET', '/v1/user-accounts?vai_tro=KH');
    expect(kh.body.rows.map((r: { username: string }) => r.username)).toEqual(['kha']);

    const nv1 = await w.call('AD', 'GET', `/v1/user-accounts/${w.id.NV1}`);
    expectSchema('UserAccount', nv1, 200);
    expect(nv1.headers.etag).toBe(`"${nv1.body.version}"`);
    expect(nv1.body).toMatchObject({ vai_tro: 'NV', quan_ly_truc_tiep: w.id.TN1 });
    expect(nv1.body.ten_quan_ly).toBe('Người dùng tn1');
    expect((await w.call('AD', 'GET', `/v1/user-accounts/${randomUUID()}`)).status).toBe(404);
  });
});

describe('POST /v1/user-accounts', () => {
  it('tạo tài khoản, đăng nhập bằng mật khẩu tạm, bị buộc đổi rồi dùng được', async () => {
    const key = randomUUID();
    const res = await tao(
      'AD',
      {
        username: '  Lan.Moi ',
        ho_ten: 'Lan Mới',
        vai_tro: 'NV',
        mang: 'ke_toan',
        quan_ly_truc_tiep: w.id.TN1,
        sdt: '0901 222 333',
      },
      key,
    );
    expectSchema('UserAccountSecret', res, 201);
    expect(res.headers.etag).toBe('"1"');
    const { user, mat_khau_tam } = res.body;
    expect(user).toMatchObject({
      username: 'lan.moi',
      vai_tro: 'NV',
      mang: 'ke_toan',
      status: 'hoat_dong',
      must_change_password: true,
    });
    expect(user.code).toMatch(/^ND\d{3}$/);
    expect(mat_khau_tam).toMatch(/^[A-Za-z0-9_-]{20}$/);

    // Gửi lại cùng key: cùng tài khoản, mật khẩu không trả lại.
    const lai = await tao(
      'AD',
      {
        username: '  Lan.Moi ',
        ho_ten: 'Lan Mới',
        vai_tro: 'NV',
        mang: 'ke_toan',
        quan_ly_truc_tiep: w.id.TN1,
        sdt: '0901 222 333',
      },
      key,
    );
    expect(lai.status).toBe(201);
    expect(lai.headers['idempotency-replayed']).toBe('true');
    expect(lai.body.user.id).toBe(user.id);
    expect(lai.body.mat_khau_tam).toBeNull();

    // Mật khẩu tạm không nằm trong DB hay nhật ký.
    const luu = await w.tdb.db.select().from(idempotencyKey).where(eq(idempotencyKey.key, key));
    expect(JSON.stringify(luu)).not.toContain(mat_khau_tam);
    const nk = await w.tdb.db.select().from(auditLog).where(eq(auditLog.entityId, user.id));
    expect(nk.map((a) => a.action)).toEqual(['user.create']);
    expect(JSON.stringify(nk)).not.toContain(mat_khau_tam);

    const s = await dangNhap('lan.moi', mat_khau_tam);
    expect(s.status).toBe(200);
    expect(s.body.user.must_change_password).toBe(true);
    const bi = await goi(s.body.access_token, 'GET', '/v1/customers');
    loi(bi as Res, 403, 'password_change_required');
    const doi = await goi(s.body.access_token, 'POST', '/v1/auth/change-password', {
      old_password: mat_khau_tam,
      new_password: 'mat-khau-moi-123',
      client: 'mobile',
    });
    expect(doi.status).toBe(200);
    expect((await goi(doi.body.access_token, 'GET', '/v1/customers')).status).toBe(200);
  });

  it('kiểm dữ liệu', async () => {
    loi(
      await tao('AD', { username: 'NV1', ho_ten: 'X', vai_tro: 'NV' }),
      409,
      'trung_ten_dang_nhap',
    );
    loi(
      await tao('AD', { username: 'có dấu', ho_ten: 'X', vai_tro: 'NV' }),
      400,
      'ten_dang_nhap_khong_hop_le',
    );
    loi(await tao('AD', { username: 'kh.moi', ho_ten: 'X', vai_tro: 'KH' }), 400, 'validation');
    loi(await tao('AD', { username: 'x.moi', ho_ten: '', vai_tro: 'NV' }), 400, 'validation');
    loi(
      await tao('AD', { username: 'x.moi', ho_ten: 'X', vai_tro: 'NV', mat_khau: 'abc12345' }),
      400,
      'validation',
    );
    loi(
      await tao('AD', { username: 'x.moi', ho_ten: 'X', vai_tro: 'NV', email: 'sai' }),
      400,
      'email_khong_hop_le',
    );
    loi(
      await tao('AD', {
        username: 'x.moi',
        ho_ten: 'X',
        vai_tro: 'NV',
        quan_ly_truc_tiep: w.id.KHA,
      }),
      400,
      'quan_ly_khong_hop_le',
    );
  });

  it('vai trò Admin luôn mảng Tất cả', async () => {
    const res = await tao('AD', {
      username: 'ad.moi',
      ho_ten: 'AD',
      vai_tro: 'AD',
      mang: 'phap_ly',
    });
    expect(res.status).toBe(201);
    expect(res.body.user.mang).toBe('tat_ca');
  });
});

describe('PATCH /v1/user-accounts/{id}', () => {
  const sua = (who: string, id: string, body: object, version?: number) =>
    w.call(who, 'PATCH', `/v1/user-accounts/${id}`, { body, version });
  const ver = async (id: string) =>
    (await w.call('AD', 'GET', `/v1/user-accounts/${id}`)).body.version as number;

  it('If-Match: thiếu là 428, cũ là 409', async () => {
    expect((await sua('AD', w.id.NV2!, { ho_ten: 'X' })).status).toBe(428);
    loi(await sua('AD', w.id.NV2!, { ho_ten: 'X' }, 99), 409, 'version_conflict');
  });

  it('đổi vai trò có hiệu lực ngay, không đăng xuất', async () => {
    const res = await sua(
      'AD',
      w.id.NV2!,
      { vai_tro: 'TN', ho_ten: 'NV2 lên TN' },
      await ver(w.id.NV2!),
    );
    expectSchema('UserAccount', res, 200);
    expect(res.body).toMatchObject({ vai_tro: 'TN', ho_ten: 'NV2 lên TN' });
    const me = await w.call('NV2', 'GET', '/v1/me');
    expect(me.status).toBe(200);
    expect(me.body.vai_tro.code).toBe('TN');
    const nk = await w.tdb.db
      .select()
      .from(auditLog)
      .where(and(eq(auditLog.entityId, w.id.NV2!), eq(auditLog.action, 'user.update')));
    expect(nk[0]!.before).toMatchObject({ vai_tro: 'NV' });
    expect(nk[0]!.after).toMatchObject({ vai_tro: 'TN' });
  });

  it('đổi mảng bị chặn khi còn phụ trách khách ở mảng kia', async () => {
    // NV1 là NV phụ trách (kế toán) của K1.
    loi(
      await sua('AD', w.id.NV1!, { mang: 'phap_ly' }, await ver(w.id.NV1!)),
      400,
      'con_phu_trach_khach',
    );
    const ok = await sua('AD', w.id.NV1!, { mang: 'ke_toan' }, await ver(w.id.NV1!));
    expect(ok.body.mang).toBe('ke_toan');
  });

  it('quản lý trực tiếp không tạo vòng', async () => {
    loi(
      await sua('AD', w.id.TN1!, { quan_ly_truc_tiep: w.id.NV1 }, await ver(w.id.TN1!)),
      400,
      'vong_quan_ly',
    );
    loi(
      await sua('AD', w.id.TN1!, { quan_ly_truc_tiep: w.id.TN1 }, await ver(w.id.TN1!)),
      400,
      'vong_quan_ly',
    );
    const ok = await sua('AD', w.id.NV3!, { quan_ly_truc_tiep: w.id.TN1 }, await ver(w.id.NV3!));
    expect(ok.body.quan_ly_truc_tiep).toBe(w.id.TN1);
  });

  it('tài khoản khách chỉ sửa liên lạc', async () => {
    loi(
      await sua('AD', w.id.KHA!, { vai_tro: 'NV' }, await ver(w.id.KHA!)),
      400,
      'chi_sua_lien_lac',
    );
    const ok = await sua('AD', w.id.KHA!, { email: 'kha@vidu.vn' }, await ver(w.id.KHA!));
    expect(ok.body).toMatchObject({ email: 'kha@vidu.vn', vai_tro: 'KH' });
  });

  it('Admin cuối cùng không tự hạ vai trò được', async () => {
    // `ad.moi` tạo ở trên đang hoạt động: khóa nó trước để AD là Admin duy nhất.
    const [adMoi] = await w.tdb.db.select().from(users).where(eq(users.username, 'ad.moi'));
    await w.tdb.db.update(users).set({ status: 'khoa' }).where(eq(users.id, adMoi!.id));
    loi(await sua('AD', w.id.AD!, { vai_tro: 'QL' }, await ver(w.id.AD!)), 400, 'admin_cuoi');
    await w.tdb.db.update(users).set({ status: 'hoat_dong' }).where(eq(users.id, adMoi!.id));
  });
});

describe('khóa và mở', () => {
  it('khóa: access và refresh cũ mất hiệu lực ngay; mở thì đăng nhập lại được', async () => {
    const u = await taiKhoanMoi('bi.khoa');
    const res = await w.call('AD', 'POST', `/v1/user-accounts/${u.id}:lock`);
    expectSchema('UserAccount', res, 200);
    expect(res.body.status).toBe('khoa');
    expect((await goi(u.access, 'GET', '/v1/me')).status).toBe(401);
    expect((await refresh(u.refresh)).statusCode).toBe(401);
    expect((await dangNhap('bi.khoa')).status).toBe(401);
    // Khóa lần nữa: không đổi gì.
    const lai = await w.call('AD', 'POST', `/v1/user-accounts/${u.id}:lock`);
    expect(lai.body.version).toBe(res.body.version);

    const mo = await w.call('AD', 'POST', `/v1/user-accounts/${u.id}:unlock`);
    expect(mo.body.status).toBe('hoat_dong');
    expect((await dangNhap('bi.khoa')).status).toBe(200);

    const nk = await w.tdb.db.select().from(auditLog).where(eq(auditLog.entityId, u.id));
    expect(nk.map((a) => a.action)).toEqual(expect.arrayContaining(['user.lock', 'user.unlock']));
  });

  it('mở khóa xóa khóa tạm do nhập sai', async () => {
    const u = await taiKhoanMoi('nhap.sai');
    for (let i = 0; i < 5; i++) await dangNhap('nhap.sai', 'sai-mat-khau');
    expect((await dangNhap('nhap.sai')).status).toBe(429);
    await w.call('AD', 'POST', `/v1/user-accounts/${u.id}:lock`);
    await w.call('AD', 'POST', `/v1/user-accounts/${u.id}:unlock`);
    expect((await dangNhap('nhap.sai')).status).toBe(200);
  });

  it('không tự khóa mình', async () => {
    loi(await w.call('AD', 'POST', `/v1/user-accounts/${w.id.AD}:lock`), 400, 'tu_khoa');
  });
});

describe('khóa hoặc đặt lại xen giữa đăng nhập, refresh, đổi mật khẩu', () => {
  /**
   * Giữ một transaction đã đổi `session_version` nhưng chưa commit, gửi request (đọc bản cũ rồi
   * chờ khóa dòng), sau đó commit. Request không được để lại phiên nào còn sống.
   */
  async function xenGiua<T>(userId: string, request: () => PromiseLike<T>): Promise<T> {
    const c = await w.tdb.pool.connect();
    try {
      await c.query('begin');
      await c.query('update sys.users set session_version = session_version + 1 where id = $1', [
        userId,
      ]);
      await c.query('update sys.refresh_tokens set revoked_at = now() where user_id = $1', [
        userId,
      ]);
      const dangCho = Promise.resolve(request());
      for (let i = 0; ; i++) {
        const r = await w.tdb.pool.query(
          `select 1 from pg_stat_activity
           where datname = current_database() and wait_event_type = 'Lock'`,
        );
        if (r.rowCount) break;
        if (i > 200) throw new Error('request không chờ khóa dòng');
        await new Promise((ok) => setTimeout(ok, 50));
      }
      await c.query('commit');
      return await dangCho;
    } finally {
      await c.query('rollback');
      c.release();
    }
  }

  const conSong = async (userId: string) =>
    (await w.tdb.db.select().from(refreshTokens).where(eq(refreshTokens.userId, userId))).filter(
      (t) => t.revokedAt === null,
    );

  it('đăng nhập không mở được phiên', async () => {
    const u = await taiKhoanMoi('dua.login');
    const res = await xenGiua(u.id, () => dangNhap('dua.login'));
    expect(res.status).toBe(401);
    expect(await conSong(u.id)).toHaveLength(0);
  });

  it('refresh không sinh token mới', async () => {
    const u = await taiKhoanMoi('dua.refresh');
    const res = await xenGiua(u.id, () => refresh(u.refresh));
    expect(res.statusCode).toBe(401);
    expect(await conSong(u.id)).toHaveLength(0);
  });

  it('đổi mật khẩu không ghi đè mật khẩu vừa đặt lại', async () => {
    const u = await taiKhoanMoi('dua.doimk');
    const [truoc] = await w.tdb.db.select().from(users).where(eq(users.id, u.id));
    const res = await xenGiua(u.id, () =>
      goi(u.access, 'POST', '/v1/auth/change-password', {
        old_password: DEFAULT_PASSWORD,
        new_password: 'mat-khau-chen-ngang',
        client: 'mobile',
      }),
    );
    expect(res.status).toBe(401);
    const [sau] = await w.tdb.db.select().from(users).where(eq(users.id, u.id));
    expect(sau!.passwordHash).toBe(truoc!.passwordHash);
    expect(await conSong(u.id)).toHaveLength(0);
  });
});

describe('đặt lại mật khẩu', () => {
  it('mật khẩu tạm, bắt đổi, mọi phiên mất hiệu lực, xóa khóa tạm', async () => {
    const u = await taiKhoanMoi('quen.mk');
    for (let i = 0; i < 5; i++) await dangNhap('quen.mk', 'sai-mat-khau');
    expect((await dangNhap('quen.mk')).status).toBe(429);

    const key = randomUUID();
    const res = await w.call('AD', 'POST', `/v1/user-accounts/${u.id}:reset-password`, { key });
    expectSchema('UserAccountSecret', res, 200);
    const mk = res.body.mat_khau_tam as string;
    expect(mk).toMatch(/^[A-Za-z0-9_-]{20}$/);
    expect(res.body.user.must_change_password).toBe(true);

    expect((await goi(u.access, 'GET', '/v1/me')).status).toBe(401);
    expect((await refresh(u.refresh)).statusCode).toBe(401);
    const tokens = await w.tdb.db
      .select()
      .from(refreshTokens)
      .where(eq(refreshTokens.userId, u.id));
    expect(tokens.every((t) => t.revokedAt !== null)).toBe(true);

    expect((await dangNhap('quen.mk')).status).toBe(401);
    const s = await dangNhap('quen.mk', mk);
    expect(s.status).toBe(200);
    expect(s.body.user.must_change_password).toBe(true);

    const lai = await w.call('AD', 'POST', `/v1/user-accounts/${u.id}:reset-password`, { key });
    expect(lai.body.mat_khau_tam).toBeNull();
    const luu = await w.tdb.db.select().from(idempotencyKey).where(eq(idempotencyKey.key, key));
    expect(JSON.stringify(luu)).not.toContain(mk);
    const nk = await w.tdb.db.select().from(auditLog).where(eq(auditLog.entityId, u.id));
    expect(nk.map((a) => a.action)).toContain('user.reset_password');
    expect(JSON.stringify(nk)).not.toContain(mk);
  });

  it('không tự đặt lại mật khẩu của mình', async () => {
    loi(
      await w.call('AD', 'POST', `/v1/user-accounts/${w.id.AD}:reset-password`),
      400,
      'tu_dat_lai_mat_khau',
    );
  });

  it('CLI reset-password: như API, ghi nhật ký bằng tác nhân hệ thống', async () => {
    const u = await taiKhoanMoi('cli.mk');
    const r = await datLaiMatKhauCli(w.tdb.db, 'cli.mk', {
      memoryCost: 8192,
      timeCost: 1,
      parallelism: 1,
    });
    expect(r.status).toBe('hoat_dong');
    expect((await goi(u.access, 'GET', '/v1/me')).status).toBe(401);
    expect((await refresh(u.refresh)).statusCode).toBe(401);
    const s = await dangNhap('cli.mk', r.password);
    expect(s.status).toBe(200);
    expect(s.body.user.must_change_password).toBe(true);
    const [nk] = await w.tdb.db
      .select()
      .from(auditLog)
      .where(and(eq(auditLog.entityId, u.id), eq(auditLog.action, 'user.reset_password')));
    expect(nk).toMatchObject({ actorType: 'system', actorName: 'system:cli-reset-password' });
    await expect(datLaiMatKhauCli(w.tdb.db, 'khong.co')).rejects.toThrow(/Không tìm thấy/);
  });
});

describe('người quản lý không phải Admin (ma trận cấp ND_QL cho Quản lý)', () => {
  beforeAll(async () => {
    await w.tdb.db
      .insert(rolePermissions)
      .values({ roleId: await roleIdByCode(w.tdb.db, 'QL'), permissionCode: 'ND_QL' });
  });

  it('làm được với nhân viên thường', async () => {
    const res = await tao('QL', { username: 'ql.tao', ho_ten: 'QL tạo', vai_tro: 'NV' });
    expect(res.status).toBe(201);
    expect(
      (await w.call('QL', 'POST', `/v1/user-accounts/${res.body.user.id}:reset-password`)).status,
    ).toBe(200);
  });

  it('không đụng tới tài khoản Admin, không tự đổi vai trò', async () => {
    loi(await tao('QL', { username: 'ql.ad', ho_ten: 'X', vai_tro: 'AD' }), 403, 'chi_admin');
    loi(await w.call('QL', 'POST', `/v1/user-accounts/${w.id.AD}:lock`), 403, 'chi_admin');
    loi(
      await w.call('QL', 'POST', `/v1/user-accounts/${w.id.AD}:reset-password`),
      403,
      'chi_admin',
    );
    const ad = await w.call('AD', 'GET', `/v1/user-accounts/${w.id.AD}`);
    loi(
      await w.call('QL', 'PATCH', `/v1/user-accounts/${w.id.AD}`, {
        body: { ho_ten: 'X' },
        version: ad.body.version,
      }),
      403,
      'chi_admin',
    );
    loi(
      await w.call('QL', 'PATCH', `/v1/user-accounts/${w.id.NV3}`, {
        body: { vai_tro: 'AD' },
        version: (await w.call('AD', 'GET', `/v1/user-accounts/${w.id.NV3}`)).body.version,
      }),
      403,
      'chi_admin',
    );
    const minh = await w.call('QL', 'GET', `/v1/user-accounts/${w.id.QL}`);
    loi(
      await w.call('QL', 'PATCH', `/v1/user-accounts/${w.id.QL}`, {
        body: { vai_tro: 'TN' },
        version: minh.body.version,
      }),
      403,
      'tu_doi_vai_tro',
    );
  });
});

describe('không leo thang quyền (ma trận cấp ND_QL cho Trưởng nhóm)', () => {
  beforeAll(async () => {
    await w.tdb.db
      .insert(rolePermissions)
      .values({ roleId: await roleIdByCode(w.tdb.db, 'TN'), permissionCode: 'ND_QL' });
  });

  it('chỉ thao tác trên vai trò có tập quyền nằm trong quyền của mình', async () => {
    const nv = await tao('TN2', { username: 'tn.tao', ho_ten: 'TN tạo', vai_tro: 'NV' });
    expect(nv.status).toBe(201);

    // Quản lý có GIA_NHAP, DT_QL… mà Trưởng nhóm không có.
    loi(await tao('TN2', { username: 'tn.ql', ho_ten: 'X', vai_tro: 'QL' }), 403, 'vuot_quyen');
    loi(
      await w.call('TN2', 'PATCH', `/v1/user-accounts/${nv.body.user.id}`, {
        body: { vai_tro: 'QL' },
        version: nv.body.user.version,
      }),
      403,
      'vuot_quyen',
    );
    // Không chiếm được tài khoản quyền cao hơn bằng cách đặt lại mật khẩu, cũng không khóa được.
    loi(
      await w.call('TN2', 'POST', `/v1/user-accounts/${w.id.QL}:reset-password`),
      403,
      'vuot_quyen',
    );
    loi(await w.call('TN2', 'POST', `/v1/user-accounts/${w.id.QL}:lock`), 403, 'vuot_quyen');
    const ql = await w.call('AD', 'GET', `/v1/user-accounts/${w.id.QL}`);
    loi(
      await w.call('TN2', 'PATCH', `/v1/user-accounts/${w.id.QL}`, {
        body: { ho_ten: 'X' },
        version: ql.body.version,
      }),
      403,
      'vuot_quyen',
    );
    expect(
      (await w.call('TN2', 'POST', `/v1/user-accounts/${nv.body.user.id}:reset-password`)).status,
    ).toBe(200);
  });

  it('mất ND_QL giữa chừng thì lệnh ghi bị chặn ngay', async () => {
    await w.tdb.db
      .delete(rolePermissions)
      .where(
        and(
          eq(rolePermissions.roleId, await roleIdByCode(w.tdb.db, 'TN')),
          eq(rolePermissions.permissionCode, 'ND_QL'),
        ),
      );
    expect((await tao('TN2', { username: 'tn.muon', ho_ten: 'X', vai_tro: 'NV' })).status).toBe(
      403,
    );
  });
});

describe('người chỉ có một mảng không mở rộng mảng (ma trận cấp ND_QL cho Nhân viên)', () => {
  beforeAll(async () => {
    await w.tdb.db
      .insert(rolePermissions)
      .values({ roleId: await roleIdByCode(w.tdb.db, 'NV'), permissionCode: 'ND_QL' });
  });

  afterAll(async () => {
    await w.tdb.db
      .delete(rolePermissions)
      .where(
        and(
          eq(rolePermissions.roleId, await roleIdByCode(w.tdb.db, 'NV')),
          eq(rolePermissions.permissionCode, 'ND_QL'),
        ),
      );
  });

  const xem = async (id: string) => (await w.call('AD', 'GET', `/v1/user-accounts/${id}`)).body;

  it('không tự đổi mảng của mình sang tat_ca hay mảng khác', async () => {
    const ke = await xem(w.id.KE!);
    for (const mang of ['tat_ca', 'phap_ly']) {
      loi(
        await w.call('KE', 'PATCH', `/v1/user-accounts/${w.id.KE}`, {
          body: { mang },
          version: ke.version,
        }),
        403,
        'ngoai_mang',
      );
    }
    expect((await xem(w.id.KE!)).mang).toBe('ke_toan');
    // Sửa cái khác trên chính mình (cùng mảng) vẫn được.
    const ok = await w.call('KE', 'PATCH', `/v1/user-accounts/${w.id.KE}`, {
      body: { ho_ten: 'KE sửa mình', mang: 'ke_toan' },
      version: ke.version,
    });
    expect(ok.status, JSON.stringify(ok.body)).toBe(200);
  });

  it('tạo tài khoản chỉ trong mảng của mình', async () => {
    const nv = { username: 'ke.moi', ho_ten: 'Kế toán mới', vai_tro: 'NV' };
    // Không nêu mảng thì mặc định tat_ca: chặn.
    loi(await tao('KE', nv), 403, 'ngoai_mang');
    loi(await tao('KE', { ...nv, mang: 'tat_ca' }), 403, 'ngoai_mang');
    loi(await tao('KE', { ...nv, mang: 'phap_ly' }), 403, 'ngoai_mang');
    const ok = await tao('KE', { ...nv, mang: 'ke_toan' });
    expect(ok.status, JSON.stringify(ok.body)).toBe(201);
    expect(ok.body.user.mang).toBe('ke_toan');
  });

  it('không đụng tới tài khoản mảng khác hoặc tat_ca', async () => {
    for (const id of [w.id.PL!, w.id.NV3!]) {
      loi(await w.call('KE', 'POST', `/v1/user-accounts/${id}:lock`), 403, 'ngoai_mang');
      loi(await w.call('KE', 'POST', `/v1/user-accounts/${id}:unlock`), 403, 'ngoai_mang');
      loi(await w.call('KE', 'POST', `/v1/user-accounts/${id}:reset-password`), 403, 'ngoai_mang');
      loi(
        await w.call('KE', 'PATCH', `/v1/user-accounts/${id}`, {
          body: { ho_ten: 'X' },
          version: (await xem(id)).version,
        }),
        403,
        'ngoai_mang',
      );
    }
    const u = await tao('KE', {
      username: 'ke.cungmang',
      ho_ten: 'Cùng mảng',
      vai_tro: 'NV',
      mang: 'ke_toan',
    });
    expect(u.status).toBe(201);
    const id = u.body.user.id as string;
    expect((await w.call('KE', 'POST', `/v1/user-accounts/${id}:lock`)).status).toBe(200);
    expect((await w.call('KE', 'POST', `/v1/user-accounts/${id}:unlock`)).status).toBe(200);
    // Không kéo tài khoản cùng mảng sang mảng khác.
    loi(
      await w.call('KE', 'PATCH', `/v1/user-accounts/${id}`, {
        body: { mang: 'phap_ly' },
        version: (await xem(id)).version,
      }),
      403,
      'ngoai_mang',
    );
  });

  it('Admin vẫn đổi được mảng của bất kỳ ai', async () => {
    const pl = await xem(w.id.PL!);
    const res = await w.call('AD', 'PATCH', `/v1/user-accounts/${w.id.PL}`, {
      body: { mang: 'tat_ca' },
      version: pl.version,
    });
    expect(res.status, JSON.stringify(res.body)).toBe(200);
  });
});

describe('response có mật khẩu tạm', () => {
  it('không cho lưu đệm', async () => {
    const res = await tao('AD', { username: 'no.store', ho_ten: 'X', vai_tro: 'NV' });
    expect(res.headers['cache-control']).toBe('no-store');
    const dl = await w.call('AD', 'POST', `/v1/user-accounts/${res.body.user.id}:reset-password`);
    expect(dl.headers['cache-control']).toBe('no-store');
  });
});

describe('luôn còn một Admin', () => {
  it('hai Admin khóa nhau cùng lúc: chỉ một lệnh thành công', async () => {
    const a = await taiKhoanMoi('ad.a', 'AD');
    const b = await taiKhoanMoi('ad.b', 'AD');
    // Chỉ còn hai Admin này hoạt động.
    for (const ten of ['ad', 'ad.moi']) {
      await w.tdb.db.update(users).set({ status: 'khoa' }).where(eq(users.username, ten));
    }
    const res = await Promise.all([
      goi(a.access, 'POST', `/v1/user-accounts/${b.id}:lock`),
      goi(b.access, 'POST', `/v1/user-accounts/${a.id}:lock`),
    ]);
    // Bên thua bị từ chối có chủ đích (đã bị khóa), không phải lỗi 500 do deadlock.
    expect(res.map((r) => r.status).sort()).toEqual([200, 401]);
    const conLai = await w.tdb.db
      .select()
      .from(users)
      .where(
        and(eq(users.status, 'hoat_dong'), eq(users.roleId, await roleIdByCode(w.tdb.db, 'AD'))),
      );
    expect(conLai).toHaveLength(1);
  });
});
