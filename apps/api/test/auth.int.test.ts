import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { desc, eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { auditLog, refreshTokens, users } from '../src/db/schema/index.js';
import { createUser, DEFAULT_PASSWORD } from './support/factory.js';
import { get, login, startApp } from './support/http.js';
import { createTestDatabase, type TestDatabase } from './support/test-db.js';
import { testEnv } from './support/test-env.js';

interface SessionBody {
  access_token: string;
  token_type: string;
  expires_in: number;
  refresh_token?: string;
  refresh_expires_at: string;
  user: {
    username: string;
    must_change_password: boolean;
    permissions: string[];
    actor_type: string;
  };
}

const ORIGIN = 'http://localhost:3000';
let tdb: TestDatabase;
let app: NestFastifyApplication;
let ipSeq = 0;
/** Mỗi kịch bản một IP riêng để bộ đếm khóa theo IP không ảnh hưởng nhau. */
const nextIp = () => `10.2.${Math.floor(++ipSeq / 250)}.${ipSeq % 250}`;

beforeAll(async () => {
  tdb = await createTestDatabase();
  app = await startApp(testEnv({ DATABASE_URL: tdb.url }));
});

afterAll(async () => {
  await app?.close();
  await tdb?.drop();
});

function post(
  url: string,
  payload: unknown,
  headers: Record<string, string> = {},
  ip = '10.9.9.9',
) {
  return app.inject({
    method: 'POST',
    url,
    payload: payload as object,
    headers,
    remoteAddress: ip,
  });
}

function cookieOf(res: { cookies: { name: string; value: string }[] }) {
  return res.cookies.find((c) => c.name === 'dnl_rt');
}

async function lastAudit(action: string) {
  const [row] = await tdb.db
    .select()
    .from(auditLog)
    .where(eq(auditLog.action, action))
    .orderBy(desc(auditLog.id))
    .limit(1);
  return row;
}

describe('POST /v1/auth/login', () => {
  it('mobile: trả access + refresh trong body, không lộ hash', async () => {
    await createUser(tdb.db, { username: 'an', role: 'NV' });
    const res = await login(app, '  AN ', DEFAULT_PASSWORD, { ip: nextIp() });
    expect(res.statusCode, res.body).toBe(200);
    const body = res.json<SessionBody>();
    expect(body.token_type).toBe('Bearer');
    expect(body.expires_in).toBe(900);
    expect(body.refresh_token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(body.user).toMatchObject({
      username: 'an',
      must_change_password: false,
      actor_type: 'staff',
    });
    expect(res.body).not.toMatch(/password_hash|password_salt|\$argon2|pbkdf2\$/i);
    expect(cookieOf(res)).toBeUndefined();

    const me = await get(app, '/v1/me', body.access_token);
    expect(me.statusCode).toBe(200);
    expect(me.json()).toMatchObject({ username: 'an', vai_tro: { code: 'NV', ten: 'Nhân viên' } });
    expect(await lastAudit('auth.login')).toMatchObject({ actorName: 'an', actorType: 'user' });
  });

  it('web: refresh nằm trong cookie httpOnly, SameSite=Lax, Path=/v1/auth', async () => {
    await createUser(tdb.db, { username: 'binh', role: 'TN' });
    const res = await login(app, 'binh', DEFAULT_PASSWORD, { client: 'web', ip: nextIp() });
    expect(res.statusCode).toBe(200);
    expect(res.json<SessionBody>().refresh_token).toBeUndefined();
    const c = cookieOf(res)!;
    expect(c).toMatchObject({ httpOnly: true, sameSite: 'Lax', path: '/v1/auth' });
    expect(c.value).toMatch(/^[A-Za-z0-9_-]{43}$/);
    // Chỉ lưu hash của token.
    const rows = await tdb.db.select({ h: refreshTokens.tokenHash }).from(refreshTokens);
    expect(rows.some((r) => r.h === c.value)).toBe(false);
  });

  it('sai mật khẩu, tên không tồn tại, tài khoản bị khóa: cùng một thông báo', async () => {
    await createUser(tdb.db, { username: 'cuong', role: 'NV' });
    await createUser(tdb.db, { username: 'dung', role: 'NV', status: 'khoa' });
    for (const [u, p] of [
      ['cuong', 'sai-mat-khau'],
      ['khong-ton-tai', DEFAULT_PASSWORD],
      ['dung', DEFAULT_PASSWORD],
    ] as const) {
      const res = await login(app, u, p, { ip: nextIp() });
      expect(res.statusCode).toBe(401);
      expect(res.json()).toMatchObject({
        code: 'invalid_credentials',
        detail: 'Sai tên đăng nhập hoặc mật khẩu.',
      });
      expect(res.headers['content-type']).toContain('application/problem+json');
    }
  });

  it('dữ liệu sai dạng → 400', async () => {
    const res = await post('/v1/auth/login', { username: '', password: 1 });
    expect(res.statusCode).toBe(400);
    expect(res.json()).toMatchObject({ code: 'validation' });
  });
});

describe('khóa tạm (Auth.js:auth_lockWait_)', () => {
  it('lần sai thứ 5 khóa 1 phút; đang khóa thì mật khẩu đúng cũng bị từ chối', async () => {
    await createUser(tdb.db, { username: 'em', role: 'NV' });
    for (let i = 1; i <= 4; i++) {
      const r = await login(app, 'em', 'sai', { ip: nextIp() });
      expect(r.json()).toMatchObject({ code: 'invalid_credentials' });
    }
    const fifth = await login(app, 'em', 'sai', { ip: nextIp() });
    expect(fifth.statusCode).toBe(401);
    expect(fifth.json()).toMatchObject({
      code: 'login_locked',
      detail: 'Sai mật khẩu 5 lần. Tạm khóa 1 phút.',
    });
    expect(fifth.headers['retry-after']).toBe('60');
    expect(await lastAudit('auth.login_locked')).toBeTruthy();

    const locked = await login(app, 'em', DEFAULT_PASSWORD, { ip: nextIp() });
    expect(locked.statusCode).toBe(429);
    expect(locked.json()).toMatchObject({ code: 'login_locked' });
    expect(Number(locked.headers['retry-after'])).toBeGreaterThan(0);
  });

  it('gửi song song không vượt được giới hạn 5 lần thử mật khẩu', async () => {
    await createUser(tdb.db, { username: 'song_song', role: 'NV' });
    const results = await Promise.all(
      Array.from({ length: 30 }, () => login(app, 'song_song', 'sai', { ip: nextIp() })),
    );
    // Mỗi phản hồi 401 là một lần mật khẩu thật sự được kiểm; còn lại là 429 (đang xử lý hoặc đang khóa).
    const verified = results.filter((r) => r.statusCode === 401).length;
    expect(verified).toBeGreaterThan(0);
    expect(verified).toBeLessThanOrEqual(5);
    expect(results.every((r) => r.statusCode === 401 || r.statusCode === 429)).toBe(true);
  });

  it('đếm cả theo IP: 20 lần sai từ một IP thì khóa IP đó', async () => {
    await createUser(tdb.db, { username: 'giang', role: 'NV' });
    const ip = nextIp();
    for (let i = 0; i < 20; i++) await login(app, `ai-do-${i}`, 'sai', { ip });
    const blocked = await login(app, 'giang', DEFAULT_PASSWORD, { ip });
    expect(blocked.statusCode).toBe(429);
    const otherIp = await login(app, 'giang', DEFAULT_PASSWORD, { ip: nextIp() });
    expect(otherIp.statusCode).toBe(200);
  });
});

describe('nâng cấp hash cũ lên argon2id ở lần đăng nhập đúng đầu tiên', () => {
  it.each([
    ['legacy_sha256', undefined],
    ['legacy_pbkdf2', 600],
    ['legacy_pbkdf2', 3000],
  ] as const)('%s (%s vòng)', async (algo, iterations) => {
    const username = `cu_${algo}_${iterations ?? 0}`;
    const uid = await createUser(tdb.db, {
      username,
      role: 'NV',
      algo,
      iterations,
      password: 'Mật khẩu cũ 1',
    });
    expect((await login(app, username, 'mật khẩu cũ 1', { ip: nextIp() })).statusCode).toBe(401);
    const ok = await login(app, username, 'Mật khẩu cũ 1', { ip: nextIp() });
    expect(ok.statusCode).toBe(200);

    const [u] = await tdb.db.select().from(users).where(eq(users.id, uid));
    expect(u!.passwordAlgo).toBe('argon2id');
    expect(u!.passwordSalt).toBeNull();
    expect(u!.passwordHash).toMatch(/^\$argon2id\$/);
    expect((await lastAudit('auth.password_upgraded'))?.entityId).toBe(uid);
    expect((await login(app, username, 'Mật khẩu cũ 1', { ip: nextIp() })).statusCode).toBe(200);
  });
});

describe('POST /v1/auth/refresh', () => {
  it('mobile: xoay vòng; dùng lại token cũ → thu hồi cả family', async () => {
    await createUser(tdb.db, { username: 'hoa', role: 'NV' });
    const first = (await login(app, 'hoa', DEFAULT_PASSWORD, { ip: nextIp() })).json<SessionBody>();
    const r1 = await post('/v1/auth/refresh', { refresh_token: first.refresh_token });
    expect(r1.statusCode, r1.body).toBe(200);
    const second = r1.json<SessionBody>();
    expect(second.refresh_token).not.toBe(first.refresh_token);
    expect((await get(app, '/v1/me', second.access_token)).statusCode).toBe(200);

    const reuse = await post('/v1/auth/refresh', { refresh_token: first.refresh_token });
    expect(reuse.statusCode).toBe(401);
    expect(reuse.json()).toMatchObject({ code: 'invalid_refresh_token' });
    expect(await lastAudit('auth.refresh_reuse')).toBeTruthy();
    // Token mới cùng family cũng mất hiệu lực.
    expect(
      (await post('/v1/auth/refresh', { refresh_token: second.refresh_token })).statusCode,
    ).toBe(401);
  });

  it('web: đọc cookie, bắt buộc Origin hợp lệ', async () => {
    await createUser(tdb.db, { username: 'khanh', role: 'NV' });
    const res = await login(app, 'khanh', DEFAULT_PASSWORD, { client: 'web', ip: nextIp() });
    const cookie = `dnl_rt=${cookieOf(res)!.value}`;

    expect((await post('/v1/auth/refresh', {}, { cookie })).statusCode).toBe(403);
    expect(
      (await post('/v1/auth/refresh', {}, { cookie, origin: 'https://evil.example' })).statusCode,
    ).toBe(403);
    const ok = await post('/v1/auth/refresh', {}, { cookie, origin: ORIGIN });
    expect(ok.statusCode, ok.body).toBe(200);
    expect(cookieOf(ok)!.value).not.toBe(cookieOf(res)!.value);
  });

  it('token hết hạn hoặc không tồn tại → 401', async () => {
    const uid = await createUser(tdb.db, { username: 'lan', role: 'NV' });
    const s = (await login(app, 'lan', DEFAULT_PASSWORD, { ip: nextIp() })).json<SessionBody>();
    await tdb.db
      .update(refreshTokens)
      .set({ expiresAt: sql`now() - interval '1 second'` })
      .where(eq(refreshTokens.userId, uid));
    expect((await post('/v1/auth/refresh', { refresh_token: s.refresh_token })).statusCode).toBe(
      401,
    );
    expect((await post('/v1/auth/refresh', { refresh_token: 'khong-co' })).statusCode).toBe(401);
    expect((await post('/v1/auth/refresh', {})).statusCode).toBe(401);
  });

  it('tài khoản bị khóa thì không refresh được', async () => {
    const uid = await createUser(tdb.db, { username: 'minh', role: 'NV' });
    const s = (await login(app, 'minh', DEFAULT_PASSWORD, { ip: nextIp() })).json<SessionBody>();
    await tdb.db.update(users).set({ status: 'khoa' }).where(eq(users.id, uid));
    expect((await post('/v1/auth/refresh', { refresh_token: s.refresh_token })).statusCode).toBe(
      401,
    );
    // Access token cũng bị từ chối ngay vì actor nạp lại từ DB mỗi request.
    expect((await get(app, '/v1/me', s.access_token)).statusCode).toBe(401);
  });
});

describe('POST /v1/auth/logout', () => {
  it('thu hồi refresh token, xóa cookie', async () => {
    await createUser(tdb.db, { username: 'nam', role: 'NV' });
    const s = (await login(app, 'nam', DEFAULT_PASSWORD, { ip: nextIp() })).json<SessionBody>();
    const out = await post('/v1/auth/logout', { refresh_token: s.refresh_token });
    expect(out.statusCode).toBe(204);
    expect((await post('/v1/auth/refresh', { refresh_token: s.refresh_token })).statusCode).toBe(
      401,
    );
    expect(await lastAudit('auth.logout')).toMatchObject({ actorName: 'nam' });
  });

  it('không có token vẫn trả 204', async () => {
    expect((await post('/v1/auth/logout', {})).statusCode).toBe(204);
  });
});

describe('POST /v1/auth/change-password', () => {
  const change = (token: string, payload: object) =>
    app.inject({
      method: 'POST',
      url: '/v1/auth/change-password',
      headers: { authorization: `Bearer ${token}` },
      payload,
      remoteAddress: '10.8.0.1',
    });

  it('kiểm mật khẩu cũ, độ dài; thiết bị khác đăng xuất ngay, thiết bị hiện tại giữ phiên', async () => {
    await createUser(tdb.db, { username: 'oanh', role: 'NV' });
    const a = (await login(app, 'oanh', DEFAULT_PASSWORD, { ip: nextIp() })).json<SessionBody>();
    const b = (await login(app, 'oanh', DEFAULT_PASSWORD, { ip: nextIp() })).json<SessionBody>();

    const wrong = await change(a.access_token, {
      old_password: 'sai',
      new_password: 'MatKhauMoi9',
    });
    expect(wrong.statusCode).toBe(400);
    expect(wrong.json()).toMatchObject({
      code: 'wrong_old_password',
      detail: 'Mật khẩu cũ không đúng.',
    });
    const short = await change(a.access_token, {
      old_password: DEFAULT_PASSWORD,
      new_password: 'ngắn',
    });
    expect(short.json()).toMatchObject({
      code: 'weak_password',
      detail: 'Mật khẩu mới tối thiểu 8 ký tự.',
    });

    const ok = await change(a.access_token, {
      old_password: DEFAULT_PASSWORD,
      new_password: 'MatKhauMoi9',
      client: 'mobile',
    });
    expect(ok.statusCode, ok.body).toBe(200);
    const fresh = ok.json<SessionBody>();

    // Thiết bị B: access token và refresh token cũ đều mất hiệu lực ngay.
    expect((await get(app, '/v1/me', b.access_token)).statusCode).toBe(401);
    expect((await post('/v1/auth/refresh', { refresh_token: b.refresh_token })).statusCode).toBe(
      401,
    );
    // Token cũ của thiết bị A cũng bị thay; phiên mới dùng được.
    expect((await get(app, '/v1/me', a.access_token)).statusCode).toBe(401);
    expect((await get(app, '/v1/me', fresh.access_token)).statusCode).toBe(200);
    expect(
      (await post('/v1/auth/refresh', { refresh_token: fresh.refresh_token })).statusCode,
    ).toBe(200);

    expect((await login(app, 'oanh', DEFAULT_PASSWORD, { ip: nextIp() })).statusCode).toBe(401);
    expect((await login(app, 'oanh', 'MatKhauMoi9', { ip: nextIp() })).statusCode).toBe(200);
    expect(await lastAudit('auth.password_changed')).toMatchObject({ actorName: 'oanh' });
  });

  it('phải đổi mật khẩu: chỉ /me và đổi mật khẩu dùng được cho đến khi đổi', async () => {
    await createUser(tdb.db, { username: 'phuong', role: 'QL', mustChangePassword: true });
    const s = (await login(app, 'phuong', DEFAULT_PASSWORD, { ip: nextIp() })).json<SessionBody>();
    expect(s.user.must_change_password).toBe(true);
    expect((await get(app, '/v1/me', s.access_token)).statusCode).toBe(200);
    const blocked = await get(app, '/v1/test-probe/kh-xem', s.access_token);
    expect(blocked.statusCode).toBe(403);
    expect(blocked.json()).toMatchObject({ code: 'password_change_required' });

    const ok = await change(s.access_token, {
      old_password: DEFAULT_PASSWORD,
      new_password: 'MatKhauMoi9',
      client: 'mobile',
    });
    expect(ok.statusCode).toBe(200);
    expect(ok.json<SessionBody>().user.must_change_password).toBe(false);
    expect(
      (await get(app, '/v1/test-probe/kh-xem', ok.json<SessionBody>().access_token)).statusCode,
    ).toBe(200);
  });
});

describe('nhà cung cấp', () => {
  it('chỉ dùng được /me, logout, đổi mật khẩu (như NCC_ACTIONS)', async () => {
    await createUser(tdb.db, { username: 'ncc1', role: 'NCC' });
    const s = (await login(app, 'ncc1', DEFAULT_PASSWORD, { ip: nextIp() })).json<SessionBody>();
    const me = await get(app, '/v1/me', s.access_token);
    expect(me.statusCode).toBe(200);
    expect(me.json()).toMatchObject({ actor_type: 'supplier', permissions: [] });
    expect((await get(app, '/v1/test-probe/kh-xem', s.access_token)).statusCode).toBe(403);
  });
});

describe('audit_log chỉ ghi thêm', () => {
  it('UPDATE và DELETE bị trigger chặn', async () => {
    // Drizzle bọc lỗi Postgres; thông báo của trigger nằm ở `cause`.
    const causeOf = (p: Promise<unknown>) =>
      p.then(
        () => 'không lỗi',
        (e: unknown) => String((e as { cause?: Error }).cause?.message ?? e),
      );
    expect(await causeOf(tdb.db.execute(sql`update sys.audit_log set action = 'x'`))).toMatch(
      /chỉ được ghi thêm/,
    );
    expect(await causeOf(tdb.db.execute(sql`delete from sys.audit_log`))).toMatch(
      /chỉ được ghi thêm/,
    );
    expect(await causeOf(tdb.db.execute(sql`truncate sys.audit_log`))).toMatch(/chỉ được ghi thêm/);
  });

  it('không bao giờ ghi mật khẩu hay token vào nhật ký', async () => {
    const rows = await tdb.db.select().from(auditLog);
    const dump = JSON.stringify(rows);
    expect(dump).not.toContain(DEFAULT_PASSWORD);
    // "password_algo":"argon2id" là hợp lệ; không được có chuỗi hash thật.
    expect(dump).not.toMatch(/\$argon2id\$|pbkdf2\$\d/);
  });
});

describe('access token', () => {
  it('thiếu, sai dạng hoặc giả → 401', async () => {
    expect((await get(app, '/v1/me')).statusCode).toBe(401);
    expect((await get(app, '/v1/me', 'abc.def.ghi')).statusCode).toBe(401);
    const r = await app.inject({
      method: 'GET',
      url: '/v1/me',
      headers: { authorization: 'Basic abc' },
    });
    expect(r.statusCode).toBe(401);
  });
});
