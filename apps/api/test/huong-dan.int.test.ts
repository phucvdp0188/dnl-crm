/** K30 menu 35: hướng dẫn trong app (`/v1/help`, `/v1/help-news`). Dữ liệu giả. */
import { HUONG_DAN_MAC_DINH } from '@dnl/domain';
import { eq, like } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { auditLog } from '../src/db/schema/index.js';
import { createCrmWorld, type CrmWorld } from './support/crm.js';
import { expectSchema } from './support/openapi.js';

let w: CrmWorld;
beforeAll(async () => {
  w = await createCrmWorld();
});
afterAll(async () => {
  await w.close();
});

const danhSach = async (ai: string) => {
  const r = await w.call(ai, 'GET', '/v1/help');
  expect(r.status, JSON.stringify(r.body)).toBe(200);
  return r;
};
const cacMa = async (ai: string): Promise<string[]> =>
  (await danhSach(ai)).body.muc.map((m: { ma: string }) => m.ma);
const muc = (ai: string, ma: string) => w.call(ai, 'GET', `/v1/help/${ma}`);
const luu = (ma: string, body: object, version?: number, ai = 'AD') =>
  w.call(ai, 'PUT', `/v1/help/${ma}`, {
    body,
    ...(version === undefined ? {} : { version }),
  });
const BAI = { tieu_de: 'Công việc của nhóm', vai_tro: 'quan_ly', noi_dung: '- Dòng thử' };

describe('đọc theo vai trò', () => {
  it('mỗi vai trò thấy đúng bài; khách hàng và NCC bị chặn', async () => {
    const r = await danhSach('AD');
    expectSchema('HelpList', r, 200);
    expect(r.body.duoc_sua).toBe(true);
    expect(await cacMa('AD')).toEqual(HUONG_DAN_MAC_DINH.map((m) => m.ma));

    const nv = await cacMa('NV1');
    expect(nv).toContain('customers');
    expect(nv).not.toContain('profit-loss');
    expect(nv).not.toContain('users');
    const tn = await cacMa('TN1');
    expect(tn).toContain('profit-loss');
    expect(tn).not.toContain('users');
    expect((await danhSach('NV1')).body.duoc_sua).toBe(false);

    const mot = await muc('NV1', 'tasks');
    expect(mot.status).toBe(200);
    expectSchema('HelpTopic', mot, 200);
    expect((await muc('NV1', 'users')).status).toBe(404);
    expect((await muc('NV1', 'khong-co')).status).toBe(404);
    expect((await muc('NV1', 'Ma%20Sai')).status).toBe(400);

    for (const ai of ['KHA', 'NCC']) {
      expect((await w.call(ai, 'GET', '/v1/help')).status, ai).toBe(403);
      expect((await muc(ai, 'tasks')).status, ai).toBe(403);
    }
    expect((await w.call(null, 'GET', '/v1/help')).status).toBe(401);
  });
});

describe('Admin sửa', () => {
  it('chỉ CAIDAT được sửa, khôi phục, đăng tin', async () => {
    for (const ai of ['QL', 'NV1', 'KHA']) {
      expect((await luu('tasks', BAI, undefined, ai)).status, ai).toBe(403);
      expect((await w.call(ai, 'DELETE', '/v1/help/tasks')).status, ai).toBe(403);
      const tin = await w.call(ai, 'POST', '/v1/help-news', { body: { noi_dung: 'x' } });
      expect(tin.status, ai).toBe(403);
    }
  });

  it('sửa bài mặc định: cần If-Match từ lần hai, không đổi thì không ghi, khôi phục được', async () => {
    const moi = await luu('tasks', BAI);
    expect(moi.status, JSON.stringify(moi.body)).toBe(200);
    expectSchema('HelpTopic', moi, 200);
    expect(moi.body).toMatchObject({ ...BAI, an: false, co_mac_dinh: true, da_sua: true });
    expect(moi.headers.etag).toBe('"1"');
    expect((await muc('NV1', 'tasks')).status).toBe(404);
    expect((await muc('TN1', 'tasks')).body.noi_dung).toBe('- Dòng thử');

    expect((await luu('tasks', BAI)).status).toBe(200);
    expect((await luu('tasks', { ...BAI, tieu_de: 'Khác' })).status).toBe(428);
    expect((await luu('tasks', { ...BAI, tieu_de: 'Khác' }, 7)).status).toBe(409);
    const hai = await luu('tasks', { ...BAI, tieu_de: 'Khác' }, 1);
    expect(hai.body.version).toBe(2);

    expect((await w.call('AD', 'DELETE', '/v1/help/tasks')).status).toBe(204);
    expect((await w.call('AD', 'DELETE', '/v1/help/tasks')).status).toBe(404);
    const goc = await muc('NV1', 'tasks');
    expect(goc.body).toMatchObject({ tieu_de: 'Công việc', da_sua: false, version: null });

    const nk = await w.tdb.db.select().from(auditLog).where(like(auditLog.action, 'huong_dan.%'));
    expect(nk.map((r) => r.action).sort()).toEqual([
      'huong_dan.khoi_phuc',
      'huong_dan.sua',
      'huong_dan.sua',
    ]);
  });

  it('thêm mục mới và ẩn mục', async () => {
    const them = await luu('quy-trinh-rieng', { ...BAI, vai_tro: 'tat_ca' });
    expect(them.body).toMatchObject({ co_mac_dinh: false, da_sua: true });
    expect(await cacMa('NV1')).toContain('quy-trinh-rieng');

    const an = await luu('quy-trinh-rieng', { ...BAI, vai_tro: 'tat_ca', an: true }, 1);
    expect(an.body.an).toBe(true);
    expect(await cacMa('NV1')).not.toContain('quy-trinh-rieng');
    expect((await muc('NV1', 'quy-trinh-rieng')).status).toBe(404);
    // Admin vẫn thấy trong danh sách để bật lại.
    expect(await cacMa('AD')).toContain('quy-trinh-rieng');

    expect((await luu('x', { ...BAI, noi_dung: 'a', la: 1 })).status).toBe(400);
    expect((await luu('x', { ...BAI, vai_tro: 'khach' })).status).toBe(400);
  });

  it('đăng và gỡ tin Có gì mới', async () => {
    const r = await w.call('AD', 'POST', '/v1/help-news', {
      body: { noi_dung: 'Tin giả', phien_ban: '1.2' },
      key: 'tin-gia-0001',
    });
    expect(r.status, JSON.stringify(r.body)).toBe(201);
    expectSchema('HelpNews', r, 201);
    const lai = await w.call('AD', 'POST', '/v1/help-news', {
      body: { noi_dung: 'Tin giả', phien_ban: '1.2' },
      key: 'tin-gia-0001',
    });
    expect(lai.body.id).toBe(r.body.id);
    const tin = (await danhSach('NV1')).body.tin;
    expect(tin.filter((t: { noi_dung: string }) => t.noi_dung === 'Tin giả')).toHaveLength(1);
    expect(tin[0]).toMatchObject({ id: r.body.id, phien_ban: '1.2' });

    expect((await w.call('AD', 'DELETE', `/v1/help-news/${r.body.id}`)).status).toBe(204);
    expect((await w.call('AD', 'DELETE', `/v1/help-news/${r.body.id}`)).status).toBe(404);
    expect((await danhSach('NV1')).body.tin.some((t: { id: string }) => t.id === r.body.id)).toBe(
      false,
    );
    const nk = await w.tdb.db
      .select()
      .from(auditLog)
      .where(eq(auditLog.action, 'huong_dan.tin_go'));
    expect(nk).toHaveLength(1);
  });
});
