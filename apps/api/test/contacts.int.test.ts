import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { auditLog, idempotencyKey, khLienHe } from '../src/db/schema/index.js';
import { createCrmWorld, type CrmWorld } from './support/crm.js';

let w: CrmWorld;
const lh: Record<string, string> = {};

beforeAll(async () => {
  w = await createCrmWorld();
  const tao = async (key: string, who: string, body: object) => {
    const res = await w.call(who, 'POST', '/v1/contacts', { body });
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    lh[key] = res.body.id;
  };
  await tao('A', 'NV1', { ho_ten: 'Liên hệ A', sdt: '0901 000 001' });
  await tao('B', 'NV3', { ho_ten: 'Liên hệ B', sdt: '0901000002', email: 'b@vidu.vn' });
});

afterAll(() => w?.close());

describe('POST /v1/contacts (lh_save_)', () => {
  it('tạo: cấp mã LH, người chăm sóc mặc định là mình, có ETag và audit', async () => {
    const res = await w.call('NV1', 'POST', '/v1/contacts', {
      body: { ho_ten: '  Chị Cúc  ', sdt: '+84 901.000.003' },
    });
    expect(res.status).toBe(201);
    expect(res.headers.etag).toBe('"1"');
    expect(res.body).toMatchObject({
      ho_ten: 'Chị Cúc',
      sdt: '+84 901.000.003',
      nguoi_phu_trach: w.id.NV1,
      version: 1,
    });
    expect(res.body.code).toMatch(/^LH\d{5}$/);
    const audit = await w.tdb.db.select().from(auditLog).where(eq(auditLog.entityId, res.body.id));
    expect(audit.map((a) => a.action)).toEqual(['lien_he.tao']);
  });

  it('chặn trùng SĐT theo số đã chuẩn hóa; chỉ lộ tên khi xem được', async () => {
    const mine = await w.call('NV1', 'POST', '/v1/contacts', {
      body: { ho_ten: 'Trùng', sdt: '+84 901 000 001' },
    });
    expect(mine.status).toBe(409);
    expect(mine.body.code).toBe('trung_sdt');
    expect(mine.body.detail).toContain('Liên hệ A');

    const cuaNguoiKhac = await w.call('NV1', 'POST', '/v1/contacts', {
      body: { ho_ten: 'Trùng', sdt: '0901.000.002' },
    });
    expect(cuaNguoiKhac.status).toBe(409);
    expect(cuaNguoiKhac.body.detail).not.toContain('Liên hệ B');
    expect(cuaNguoiKhac.body.detail).toContain('nhân viên khác');
  });

  it('hai request đồng thời cùng SĐT: chỉ một thành công', async () => {
    const body = { ho_ten: 'Song song', sdt: '0901000099' };
    const res = await Promise.all([
      w.call('NV1', 'POST', '/v1/contacts', { body }),
      w.call('NV2', 'POST', '/v1/contacts', { body }),
    ]);
    expect(res.map((r) => r.status).sort()).toEqual([201, 409]);
  });

  it('kiểm dữ liệu', async () => {
    for (const body of [
      {},
      { ho_ten: 'X', sdt: '123' },
      { ho_ten: 'X', email: 'sai' },
      { ho_ten: 'X', ngt_code: 'NGT1' },
    ]) {
      const res = await w.call('NV1', 'POST', '/v1/contacts', { body });
      expect(res.status, JSON.stringify(body)).toBe(400);
      expect(res.headers['content-type']).toContain('application/problem+json');
    }
  });

  it('giao cho người ngoài nhóm bị từ chối; trong nhóm thì được', async () => {
    const ngoai = await w.call('TN1', 'POST', '/v1/contacts', {
      body: { ho_ten: 'X', nguoi_phu_trach: w.id.NV3 },
    });
    expect(ngoai.status).toBe(403);
    expect(ngoai.body.code).toBe('out_of_scope');
    const trong = await w.call('TN1', 'POST', '/v1/contacts', {
      body: { ho_ten: 'Giao NV2', nguoi_phu_trach: w.id.NV2 },
    });
    expect(trong.status).toBe(201);
    const khach = await w.call('AD', 'POST', '/v1/contacts', {
      body: { ho_ten: 'X', nguoi_phu_trach: w.id.KHA },
    });
    expect(khach.status).toBe(400);
  });

  it('Idempotency-Key: bắt buộc; gửi lại trả đúng response cũ; khác nội dung thì 422', async () => {
    const thieu = await w.call('NV1', 'POST', '/v1/contacts', { key: null, body: { ho_ten: 'K' } });
    expect(thieu.status).toBe(400);
    expect(thieu.body.code).toBe('idempotency_key_required');

    const key = 'khoa-lien-he-0001';
    const body = { ho_ten: 'Gửi lại', sdt: '0901000077' };
    const lan1 = await w.call('NV1', 'POST', '/v1/contacts', { key, body });
    const lan2 = await w.call('NV1', 'POST', '/v1/contacts', { key, body });
    expect(lan1.status).toBe(201);
    expect(lan2.status).toBe(201);
    expect(lan2.body).toEqual(lan1.body);
    expect(lan2.headers['idempotency-replayed']).toBe('true');
    expect(lan1.headers['idempotency-replayed']).toBeUndefined();

    const khac = await w.call('NV1', 'POST', '/v1/contacts', { key, body: { ho_ten: 'Khác' } });
    expect(khac.status).toBe(422);
    // Key theo từng người: người khác dùng cùng key không nhận response của NV1.
    const nguoiKhac = await w.call('NV2', 'POST', '/v1/contacts', {
      key,
      body: { ho_ten: 'Của NV2' },
    });
    expect(nguoiKhac.status).toBe(201);
    expect(nguoiKhac.body.ho_ten).toBe('Của NV2');
  });

  it('Idempotency-Key: gửi song song chỉ tạo một bản ghi; lỗi không bị lưu', async () => {
    const key = 'khoa-song-song-0001';
    const body = { ho_ten: 'Một lần thôi' };
    const res = await Promise.all(
      [1, 2, 3].map(() => w.call('NV1', 'POST', '/v1/contacts', { key, body })),
    );
    expect(res.map((r) => r.status)).toEqual([201, 201, 201]);
    expect(new Set(res.map((r) => r.body.id)).size).toBe(1);

    const loiKey = 'khoa-loi-0001';
    const loi = await w.call('NV1', 'POST', '/v1/contacts', { key: loiKey, body: {} });
    expect(loi.status).toBe(400);
    const lai = await w.call('NV1', 'POST', '/v1/contacts', {
      key: loiKey,
      body: { ho_ten: 'Sau lỗi' },
    });
    expect(lai.status).toBe(201);
  });
});

describe('Idempotency-Key hết hạn', () => {
  it('dòng quá 24 giờ bị dọn ở lần ghi sau, key cũ dùng lại được', async () => {
    const key = 'khoa-het-han-0001';
    await w.call('NV1', 'POST', '/v1/contacts', { key, body: { ho_ten: 'Hôm trước' } });
    await w.tdb.db.update(idempotencyKey).set({ createdAt: new Date(Date.now() - 25 * 3_600_000) });
    const res = await w.call('NV2', 'POST', '/v1/contacts', { body: { ho_ten: 'Hôm nay' } });
    expect(res.status).toBe(201);
    expect(await w.tdb.db.select().from(idempotencyKey)).toHaveLength(1);
    const lai = await w.call('NV1', 'POST', '/v1/contacts', { key, body: { ho_ten: 'Khác' } });
    expect(lai.status).toBe(201);
  });
});

describe('GET /v1/contacts, /v1/contacts/{id} (lh_list_, lh_get_)', () => {
  const ids = async (who: string, query = '') => {
    const res = await w.call(who, 'GET', `/v1/contacts?limit=200${query}`);
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    return res.body.rows.map((r: { id: string }) => r.id);
  };

  it('phạm vi: người chăm sóc trong cây của mình', async () => {
    expect(await ids('NV1')).toContain(lh.A);
    expect(await ids('NV1')).not.toContain(lh.B);
    expect(await ids('TN1')).toContain(lh.A);
    expect(await ids('TN1')).not.toContain(lh.B);
    expect(await ids('QL')).toEqual(expect.arrayContaining([lh.A, lh.B]));
    expect(await ids('AD')).toEqual(expect.arrayContaining([lh.A, lh.B]));
  });

  it('phạm vi: thấy liên hệ của khách mình phụ trách', async () => {
    expect(await ids('NV2')).not.toContain(lh.B);
    await w.tdb.db
      .insert(khLienHe)
      .values({ code: 'KLH90001', khachHangId: w.kh.K2!, lienHeId: lh.B! });
    expect(await ids('NV2')).toContain(lh.B);
    const list = await w.call('NV2', 'GET', '/v1/contacts?q=li%C3%AAn%20h%E1%BB%87%20b');
    expect(list.body.rows).toHaveLength(1);
    expect(list.body.rows[0]).toMatchObject({ so_doanh_nghiep: 1, doanh_nghiep: 'Khách thử' });
  });

  it('tìm theo SĐT chuẩn hóa, phân trang bằng cursor', async () => {
    expect(await ids('AD', '&q=%2B84901000002')).toEqual([lh.B]);
    const trang1 = await w.call('AD', 'GET', '/v1/contacts?limit=2');
    const trang2 = await w.call(
      'AD',
      'GET',
      `/v1/contacts?limit=2&cursor=${trang1.body.next_cursor}`,
    );
    expect(trang1.body.rows).toHaveLength(2);
    expect(trang2.body.rows).toHaveLength(2);
    expect(trang2.body.rows[0].code < trang1.body.rows[1].code).toBe(true);
    expect((await w.call('AD', 'GET', '/v1/contacts?cursor=%21%21')).status).toBe(400);
  });

  it('chi tiết: doanh nghiệp liên quan, cờ có quyền; ngoài phạm vi 404', async () => {
    const res = await w.call('NV2', 'GET', `/v1/contacts/${lh.B}`);
    expect(res.status).toBe(200);
    expect(res.headers.etag).toBe('"1"');
    expect(res.body.doanh_nghiep).toEqual([
      expect.objectContaining({ id: w.kh.K2, co_quyen: true, la_chinh: false }),
    ]);
    expect(res.body.co_hoi).toEqual([]);

    for (const url of [`/v1/contacts/${lh.A}`, '/v1/contacts/khong-phai-uuid']) {
      expect((await w.call('NV3', 'GET', url)).status).toBe(404);
    }
  });

  it('sai quyền: khách hàng và nhà cung cấp 403, chưa đăng nhập 401', async () => {
    for (const who of ['KHA', 'NCC']) {
      expect((await w.call(who, 'GET', '/v1/contacts')).status).toBe(403);
      expect((await w.call(who, 'GET', `/v1/contacts/${lh.A}`)).status).toBe(403);
      expect((await w.call(who, 'POST', '/v1/contacts', { body: { ho_ten: 'x' } })).status).toBe(
        403,
      );
      expect(
        (await w.call(who, 'PATCH', `/v1/contacts/${lh.A}`, { body: {}, version: 1 })).status,
      ).toBe(403);
    }
    expect((await w.call(null, 'GET', '/v1/contacts')).status).toBe(401);
  });
});

describe('PATCH /v1/contacts/{id}', () => {
  const patch = (who: string, id: string, body: object, version?: number) =>
    w.call(who, 'PATCH', `/v1/contacts/${id}`, { body, version });

  it('If-Match: thiếu 428, cũ 409, đúng thì tăng version và chỉ đổi trường gửi', async () => {
    expect((await patch('NV1', lh.A!, { ghi_chu: 'x' })).status).toBe(428);
    const ok = await patch('NV1', lh.A!, { ghi_chu: 'Ghi chú mới' }, 1);
    expect(ok.status, JSON.stringify(ok.body)).toBe(200);
    expect(ok.headers.etag).toBe('"2"');
    expect(ok.body).toMatchObject({ ghi_chu: 'Ghi chú mới', ho_ten: 'Liên hệ A', version: 2 });
    const cu = await patch('NV1', lh.A!, { ghi_chu: 'ghi đè' }, 1);
    expect(cu.status).toBe(409);
    expect(cu.body.code).toBe('version_conflict');
  });

  it('hai người cùng sửa một version: một 200, một 409', async () => {
    const res = await Promise.all([
      patch('NV1', lh.A!, { chuc_danh: 'Giám đốc' }, 2),
      patch('TN1', lh.A!, { chuc_danh: 'Kế toán' }, 2),
    ]);
    expect(res.map((r) => r.status).sort()).toEqual([200, 409]);
  });

  it('ngoài phạm vi 404; trùng SĐT 409; xóa họ tên 400', async () => {
    expect((await patch('NV3', lh.A!, { ghi_chu: 'x' }, 3)).status).toBe(404);
    expect((await patch('NV1', lh.A!, { sdt: '0901000002' }, 3)).status).toBe(409);
    expect((await patch('NV1', lh.A!, { ho_ten: '' }, 3)).status).toBe(400);
    expect((await patch('NV1', lh.A!, { nguoi_phu_trach: null }, 3)).status).toBe(400);
    expect((await patch('NV1', lh.A!, { nguoi_phu_trach: w.id.NV3 }, 3)).status).toBe(403);
    // Giữ nguyên số của chính mình không bị coi là trùng.
    expect((await patch('NV1', lh.A!, { sdt: '0901000001' }, 3)).status).toBe(200);
  });
});
