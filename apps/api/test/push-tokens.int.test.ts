import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { pushToken } from '../src/db/schema/index.js';
import { PushTokenBody } from '../src/notifications/push-tokens.js';
import { createCrmWorld, type CrmWorld } from './support/crm.js';

let w: CrmWorld;
beforeAll(async () => {
  w = await createCrmWorld();
});
afterAll(() => w?.close());

const tk = (n: number | string) => `ExponentPushToken[abc_${n}-XYZ]`;
const dang = (who: string | null, token: string, extra: object = {}) =>
  w.call(who, 'POST', '/v1/me/push-tokens', {
    body: { token, platform: 'android', ...extra },
  });
const xoa = (who: string | null, token: string) =>
  w.call(who, 'DELETE', `/v1/me/push-tokens?token=${encodeURIComponent(token)}`);
const dem = async (userId: string) =>
  (await w.tdb.db.select().from(pushToken).where(eq(pushToken.userId, userId))).length;

describe('định dạng token', () => {
  it('chỉ nhận token Expo', () => {
    const ok = (token: string) => PushTokenBody.safeParse({ token, platform: 'ios' }).success;
    expect(ok('ExponentPushToken[abc-123_X]')).toBe(true);
    expect(ok('ExpoPushToken[abc]')).toBe(true);
    expect(ok('fcm:abc')).toBe(false);
    expect(ok('ExponentPushToken[]')).toBe(false);
    expect(ok('ExponentPushToken[a b]')).toBe(false);
  });
});

describe('/v1/me/push-tokens', () => {
  it('thiếu đăng nhập → 401; khách hàng, nhà cung cấp → 403', async () => {
    expect((await dang(null, tk('a'))).status).toBe(401);
    expect((await xoa(null, tk('a'))).status).toBe(401);
    expect((await dang('KHA', tk('a'))).status).toBe(403);
    expect((await dang('NCC', tk('a'))).status).toBe(403);
  });

  it('đăng ký, đăng ký lại không nhân đôi và cập nhật thiết bị', async () => {
    const r1 = await dang('NV1', tk('1'), { device_name: 'Pixel', app_version: '1.0.0' });
    expect(r1.status, JSON.stringify(r1.body)).toBe(200);
    expect(r1.body).toMatchObject({
      platform: 'android',
      device_name: 'Pixel',
      app_version: '1.0.0',
    });
    expect(r1.body).not.toHaveProperty('token');
    const r2 = await dang('NV1', tk('1'), { platform: 'ios', device_name: 'iPhone' });
    expect(r2.status).toBe(200);
    expect(r2.body.id).toBe(r1.body.id);
    expect(r2.body).toMatchObject({ platform: 'ios', device_name: 'iPhone', app_version: null });
    expect(await dem(w.id.NV1!)).toBe(1);
  });

  it('token sai định dạng hoặc thừa trường → 400', async () => {
    expect((await dang('NV1', 'khong-phai-expo')).status).toBe(400);
    expect((await dang('NV1', tk('x'), { thua: 1 })).status).toBe(400);
    expect((await dang('NV1', tk('x'), { platform: 'web' })).status).toBe(400);
  });

  it('đổi tài khoản trên cùng máy: token chuyển sang người mới', async () => {
    await dang('NV2', tk('chung'));
    expect(await dem(w.id.NV2!)).toBe(1);
    const r = await dang('NV3', tk('chung'));
    expect(r.status).toBe(200);
    expect(await dem(w.id.NV2!)).toBe(0);
    expect(await dem(w.id.NV3!)).toBe(1);
  });

  it('xóa: chỉ của mình, không có vẫn 204', async () => {
    await dang('PL', tk('pl'));
    expect((await xoa('KE', tk('pl'))).status).toBe(204);
    expect(await dem(w.id.PL!)).toBe(1);
    expect((await xoa('PL', tk('pl'))).status).toBe(204);
    expect(await dem(w.id.PL!)).toBe(0);
    expect((await xoa('PL', tk('pl'))).status).toBe(204);
    expect((await w.call('PL', 'DELETE', '/v1/me/push-tokens')).status).toBe(400);
  });

  it('tối đa 20 token mỗi người, giữ cái mới dùng gần nhất', async () => {
    for (let i = 0; i < 21; i++) {
      expect((await dang('TN1', tk(`n${i}`))).status).toBe(200);
    }
    expect(await dem(w.id.TN1!)).toBe(20);
    const con = (
      await w.tdb.db.select().from(pushToken).where(eq(pushToken.userId, w.id.TN1!))
    ).map((r) => r.token);
    expect(con).toContain(tk('n20'));
    expect(con).not.toContain(tk('n0'));
  });
});
