import { ngay_viet_nam } from '@dnl/domain';
import { and, eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  auditLog,
  coHoi,
  coHoiHoatDong,
  dichVu,
  khachHang,
  lienHe,
  rolePermissions,
  roles,
} from '../src/db/schema/index.js';
import { createCrmWorld, type CrmWorld } from './support/crm.js';
import { createKhachHang } from './support/factory.js';

let w: CrmWorld;

beforeAll(async () => {
  w = await createCrmWorld();
  await w.tdb.db.insert(dichVu).values([
    {
      code: 'G0001',
      maDv: 'KT01',
      tenDv: 'Kế toán trọn gói',
      nhomDv: 'ke_toan',
      donGia: '1500000',
    },
    { code: 'G0002', maDv: 'PL01', tenDv: 'Thành lập DN', nhomDv: 'phap_ly', donGia: '2000000' },
    // Giá riêng cho một khách: không dùng làm giá mặc định (dv_catalog_).
    {
      code: 'G0000',
      maDv: 'KT01',
      tenDv: 'Kế toán (giá riêng)',
      nhomDv: 'ke_toan',
      donGia: '1',
      khachHangId: w.kh.K1,
    },
  ]);
});

afterAll(() => w?.close());

let seq = 0;
async function taoCoHoi(who: string, body: object = {}) {
  const res = await w.call(who, 'POST', '/v1/leads', {
    body: {
      lien_he: { ho_ten: `Người hỏi ${++seq}`, sdt: `09120000${String(seq).padStart(2, '0')}` },
      ...body,
    },
  });
  expect(res.status, JSON.stringify(res.body)).toBe(201);
  return res.body;
}

const chiTiet = async (who: string, id: string) =>
  (await w.call(who, 'GET', `/v1/leads/${id}`)).body;

const move = (who: string, id: string, body: object, key?: string) =>
  w.call(who, 'POST', `/v1/leads/${id}:move-stage`, { body, key });

const hoatDong = (who: string, id: string, body: object) =>
  w.call(who, 'POST', `/v1/leads/${id}/activities`, { body });

const convert = (who: string, id: string, body: object = {}) =>
  w.call(who, 'POST', `/v1/leads/${id}:convert`, { body });

describe('POST /v1/leads (ch_save_)', () => {
  it('tạo: liên hệ mới, tên và giá trị mặc định, hoạt động "Tạo cơ hội"', async () => {
    const ch = await taoCoHoi('NV1', {
      lien_he: { ho_ten: 'Anh Dũng', sdt: '0912 345 678' },
      ten_dn_moi: 'Công ty Dũng',
      dich_vu: ['KT01', 'PL01', 'LA'],
      ghi_chu: 'Gọi buổi sáng',
      ngay_hen_tiep: '2026-12-01',
    });
    expect(ch).toMatchObject({
      giai_doan: 'moi',
      ten_ch: 'Kế toán trọn gói + Thành lập DN + LA – Công ty Dũng',
      gia_tri_du_kien: 3500000,
      ten_lien_he: 'Anh Dũng',
      nguoi_phu_trach: w.id.NV1,
      nguon_khach: null,
    });
    expect(ch.code).toMatch(/^CH\d{5}$/);
    const ct = await chiTiet('NV1', ch.id);
    expect(ct.hoat_dong).toHaveLength(1);
    expect(ct.hoat_dong[0]).toMatchObject({
      loai: 'ghi_chu',
      noi_dung: 'Tạo cơ hội: Gọi buổi sáng',
      ngay_hen_tiep: '2026-12-01',
    });
  });

  it('SĐT đã có: gắn vào liên hệ cũ, chỉ bổ sung trường trống', async () => {
    const a = await taoCoHoi('NV1', { lien_he: { ho_ten: 'Chị Em', sdt: '0912000500' } });
    const b = await taoCoHoi('NV2', {
      lien_he: { ho_ten: 'Tên khác', sdt: '+84 912 000 500', email: 'em@vidu.vn' },
    });
    expect(b.lien_he_id).toBe(a.lien_he_id);
    const [l] = await w.tdb.db.select().from(lienHe).where(eq(lienHe.id, a.lien_he_id));
    expect(l).toMatchObject({ hoTen: 'Chị Em', email: 'em@vidu.vn' });
    const audit = await w.tdb.db.select().from(auditLog).where(eq(auditLog.entityId, a.lien_he_id));
    expect(audit.map((x) => x.action)).toContain('lien_he.bo_sung');
  });

  it('chọn doanh nghiệp đã có: nguồn khách cũ; không tạo thẳng Thắng', async () => {
    const ch = await taoCoHoi('NV1', {
      lien_he: undefined,
      khach_hang_id: w.kh.K1,
      giai_doan: 'thang',
    });
    expect(ch).toMatchObject({ nguon_khach: 'khach_cu', giai_doan: 'moi', ten_dn: 'Khách thử' });
  });

  it('thiếu cả liên hệ và doanh nghiệp: 400', async () => {
    const res = await w.call('NV1', 'POST', '/v1/leads', { body: { ten_ch: 'Trống' } });
    expect(res.status).toBe(400);
  });

  it('sai phạm vi: khách, liên hệ hoặc người phụ trách ngoài nhóm → 403, không ghi gì', async () => {
    const khac = await taoCoHoi('NV3');
    const truoc = await w.tdb.db.select().from(coHoi);
    for (const body of [
      { khach_hang_id: w.kh.K3 },
      { lien_he_id: khac.lien_he_id },
      { lien_he: { ho_ten: 'X' }, nguoi_phu_trach: w.id.NV3 },
    ]) {
      const res = await w.call('NV1', 'POST', '/v1/leads', { body });
      expect(res.status, JSON.stringify(body)).toBe(403);
      expect(res.body.code).toBe('out_of_scope');
    }
    expect(await w.tdb.db.select().from(coHoi)).toHaveLength(truoc.length);
    // Rollback cả liên hệ nhập trực tiếp.
    expect(await w.tdb.db.select().from(lienHe).where(eq(lienHe.hoTen, 'X'))).toHaveLength(0);
  });

  it('khách đã xóa mềm: không gắn được, kể cả Admin', async () => {
    const id = await createKhachHang(w.tdb.db, { code: 'KH9100', nvPhuTrach: w.id.NV1 });
    await w.tdb.db.update(khachHang).set({ deletedAt: new Date() }).where(eq(khachHang.id, id));
    for (const who of ['NV1', 'AD']) {
      const res = await w.call(who, 'POST', '/v1/leads', { body: { khach_hang_id: id } });
      expect(res.status, who).toBe(403);
    }
  });

  it('Idempotency-Key: gửi lại không tạo thêm cơ hội', async () => {
    const key = 'khoa-co-hoi-0001';
    const body = { lien_he: { ho_ten: 'Một cơ hội', sdt: '0912000600' } };
    const a = await w.call('NV1', 'POST', '/v1/leads', { key, body });
    const b = await w.call('NV1', 'POST', '/v1/leads', { key, body });
    expect(b.body.id).toBe(a.body.id);
    expect(
      await w.tdb.db.select().from(coHoi).where(eq(coHoi.lienHeId, a.body.lien_he_id)),
    ).toHaveLength(1);
  });
});

describe('GET /v1/leads, /v1/leads/{id} (ch_list_, ch_get_)', () => {
  const list = async (who: string, query = '') => {
    const res = await w.call(who, 'GET', `/v1/leads${query}`);
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    return res.body;
  };
  const ids = (b: { rows: { id: string }[] }) => b.rows.map((r) => r.id);

  it('phạm vi theo người phụ trách hoặc người tạo', async () => {
    const cua1 = await taoCoHoi('NV1');
    const cua3 = await taoCoHoi('NV3');
    const tn1TaoChoNv2 = await taoCoHoi('TN1', { nguoi_phu_trach: w.id.NV2 });
    expect(ids(await list('NV1'))).toContain(cua1.id);
    expect(ids(await list('NV1'))).not.toContain(cua3.id);
    expect(ids(await list('NV2'))).toContain(tn1TaoChoNv2.id);
    expect(ids(await list('TN1'))).toEqual(expect.arrayContaining([cua1.id, tn1TaoChoNv2.id]));
    expect(ids(await list('TN1'))).not.toContain(cua3.id);
    expect(ids(await list('AD'))).toEqual(expect.arrayContaining([cua1.id, cua3.id]));
    expect(ids(await list('TN1', '?cua_toi=true'))).not.toContain(tn1TaoChoNv2.id);
    expect((await w.call('NV1', 'GET', `/v1/leads/${cua3.id}`)).status).toBe(404);
  });

  it('tổng theo giai đoạn, ẩn cơ hội đã đóng quá 30 ngày, tìm kiếm', async () => {
    const cu = await taoCoHoi('PL', { gia_tri_du_kien: 700 });
    await w.tdb.db
      .update(coHoi)
      .set({ giaiDoan: 'thang', ngayChot: '2020-01-01' })
      .where(eq(coHoi.id, cu.id));
    const moi = await taoCoHoi('PL', { gia_tri_du_kien: 300, ghi_chu: 'từ khóa riêng' });

    const kanban = await list('PL');
    expect(ids(kanban)).toEqual([moi.id]);
    expect(kanban.tong.moi).toEqual({ so: 1, gia_tri: 300 });
    expect(kanban.giai_doan).toEqual(['moi', 'tu_van', 'bao_gia', 'dam_phan', 'thang', 'thua']);
    expect(ids(await list('PL', '?dong_trong_ngay=-1'))).toContain(cu.id);
    expect(ids(await list('PL', '?q=T%E1%BB%AA%20KH%C3%93A'))).toEqual([moi.id]);
    expect(ids(await list('PL', `?q=${moi.sdt_lien_he}`))).toEqual([moi.id]);
    expect(ids(await list('PL', '?q=khongco'))).toEqual([]);
  });

  it('phân trang: limit + cursor duyệt hết, không trùng không sót; không limit thì như cũ', async () => {
    const tao = [];
    for (let i = 0; i < 5; i++) tao.push((await taoCoHoi('KE', { gia_tri_du_kien: 10 })).id);
    const tatCa = await list('KE');
    expect(tatCa.next_cursor).toBeNull();
    expect(tatCa.total).toBe(tatCa.rows.length);

    const gom: string[] = [];
    let cursor: string | null = null;
    let soTrang = 0;
    do {
      const q: string = `?limit=2${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`;
      const trang = await list('KE', q);
      expect(trang.rows.length).toBeLessThanOrEqual(2);
      expect(trang.total).toBe(tatCa.total);
      expect(trang.tong).toEqual(tatCa.tong);
      gom.push(...ids(trang));
      cursor = trang.next_cursor;
      soTrang++;
    } while (cursor);
    expect(gom).toEqual(ids(tatCa));
    expect(new Set(gom).size).toBe(gom.length);
    expect(gom).toEqual(expect.arrayContaining(tao));
    expect(soTrang).toBe(Math.ceil(tatCa.total / 2));
  });

  it('lọc giai_doan: rows và total theo giai đoạn, tong vẫn đủ các giai đoạn', async () => {
    const a = await taoCoHoi('KE', { gia_tri_du_kien: 5 });
    const b = await taoCoHoi('KE', { gia_tri_du_kien: 7 });
    await w.tdb.db.update(coHoi).set({ giaiDoan: 'tu_van' }).where(eq(coHoi.id, b.id));
    const tuVan = await list('KE', '?giai_doan=tu_van');
    expect(ids(tuVan)).toEqual([b.id]);
    expect(tuVan.total).toBe(1);
    expect(tuVan.tong.moi.so).toBeGreaterThanOrEqual(1);
    expect(ids(await list('KE', '?giai_doan=moi'))).toContain(a.id);
    expect((await w.call('KE', 'GET', '/v1/leads?giai_doan=khong_co')).status).toBe(400);
  });

  it('phân trang giữ phạm vi; cursor hoặc limit sai → 400', async () => {
    const cua3 = await taoCoHoi('NV3');
    const trang = await list('NV1', '?limit=200');
    expect(ids(trang)).not.toContain(cua3.id);
    for (const q of ['?cursor=@@@', '?limit=0', '?limit=201']) {
      expect((await w.call('NV1', 'GET', `/v1/leads${q}`)).status, q).toBe(400);
    }
  });

  it('sai quyền: khách hàng, nhà cung cấp 403 ở mọi endpoint', async () => {
    const ch = await taoCoHoi('NV1');
    for (const who of ['KHA', 'NCC']) {
      expect((await w.call(who, 'GET', '/v1/leads')).status).toBe(403);
      expect((await w.call(who, 'GET', `/v1/leads/${ch.id}`)).status).toBe(403);
      expect((await w.call(who, 'POST', '/v1/leads', { body: {} })).status).toBe(403);
      expect(
        (await w.call(who, 'PATCH', `/v1/leads/${ch.id}`, { body: {}, version: 1 })).status,
      ).toBe(403);
      expect((await move(who, ch.id, { giai_doan: 'tu_van' })).status).toBe(403);
      expect((await hoatDong(who, ch.id, { loai: 'zalo', noi_dung: 'x' })).status).toBe(403);
      expect((await convert(who, ch.id)).status).toBe(403);
    }
  });
});

describe('PATCH /v1/leads/{id}', () => {
  it('If-Match, không đổi được giai đoạn, ngoài phạm vi 404', async () => {
    const ch = await taoCoHoi('NV1');
    const patch = (who: string, body: object, version?: number) =>
      w.call(who, 'PATCH', `/v1/leads/${ch.id}`, { body, version });
    expect((await patch('NV1', { ghi_chu: 'x' })).status).toBe(428);
    expect((await patch('NV1', { giai_doan: 'thang' }, 1)).status).toBe(400);
    const ok = await patch('NV1', { gia_tri_du_kien: 5000, ngay_du_kien_chot: '2026-12-31' }, 1);
    expect(ok.status, JSON.stringify(ok.body)).toBe(200);
    expect(ok.body).toMatchObject({ gia_tri_du_kien: 5000, version: 2, giai_doan: 'moi' });
    expect(ok.headers.etag).toBe('"2"');
    expect((await patch('NV1', { ghi_chu: 'y' }, 1)).status).toBe(409);
    expect((await patch('NV3', { ghi_chu: 'y' }, 2)).status).toBe(404);
    expect((await patch('NV1', { khach_hang_id: w.kh.K3 }, 2)).status).toBe(403);
    expect((await patch('NV1', { lien_he_id: null }, 2)).status).toBe(400);
    expect((await patch('NV1', { nguoi_phu_trach: w.id.NV3 }, 2)).status).toBe(403);
  });
});

describe('POST /v1/leads/{id}:move-stage (ch_stage_)', () => {
  it('Thua bắt buộc lý do; ghi ngày chốt, xóa hẹn, nhật ký; mở lại xóa lý do', async () => {
    const ch = await taoCoHoi('NV1', { ngay_hen_tiep: '2026-12-01' });
    const thieu = await move('NV1', ch.id, { giai_doan: 'thua', ly_do: '  ' });
    expect(thieu.status).toBe(400);
    expect(thieu.body.code).toBe('ly_do_thua_bat_buoc');

    const thua = await move('NV1', ch.id, { giai_doan: 'thua', ly_do: 'Giá cao' });
    expect(thua.status, JSON.stringify(thua.body)).toBe(200);
    expect(thua.body).toMatchObject({
      giai_doan: 'thua',
      ly_do_thua: 'Giá cao',
      ngay_chot: ngay_viet_nam(),
      ngay_hen_tiep: null,
      version: 2,
    });

    const moLai = await move('NV1', ch.id, { giai_doan: 'dam_phan' });
    expect(moLai.body).toMatchObject({
      giai_doan: 'dam_phan',
      ly_do_thua: null,
      ngay_chot: null,
      version: 3,
    });
    const nk = (await chiTiet('NV1', ch.id)).hoat_dong
      .filter((h: { loai: string }) => h.loai === 'doi_giai_doan')
      .map((h: { noi_dung: string }) => h.noi_dung);
    expect(nk).toEqual(['Thua → Đàm phán', 'Mới → Thua. Lý do: Giá cao']);
  });

  it('cùng giai đoạn: không đổi version; gửi lại cùng key không ghi hai lần', async () => {
    const ch = await taoCoHoi('NV1');
    expect((await move('NV1', ch.id, { giai_doan: 'moi' })).body.version).toBe(1);
    const key = 'khoa-giai-doan-0001';
    await move('NV1', ch.id, { giai_doan: 'tu_van' }, key);
    const lai = await move('NV1', ch.id, { giai_doan: 'tu_van' }, key);
    expect(lai.headers['idempotency-replayed']).toBe('true');
    const rows = await w.tdb.db
      .select()
      .from(coHoiHoatDong)
      .where(eq(coHoiHoatDong.coHoiId, ch.id));
    expect(rows.filter((r) => r.loai === 'doi_giai_doan')).toHaveLength(1);
    // Cùng key nhưng cơ hội khác: bị từ chối.
    const khac = await taoCoHoi('NV1');
    expect((await move('NV1', khac.id, { giai_doan: 'tu_van' }, key)).status).toBe(422);
  });

  it('ngoài phạm vi 404; giai đoạn lạ 400', async () => {
    const ch = await taoCoHoi('NV1');
    expect((await move('NV3', ch.id, { giai_doan: 'tu_van' })).status).toBe(404);
    expect((await move('NV1', ch.id, { giai_doan: 'xong' })).status).toBe(400);
  });
});

describe('POST /v1/leads/{id}/activities (ch_activity_)', () => {
  it('liên hệ đầu tiên: Mới → Tư vấn; ghi chú thì không', async () => {
    const ch = await taoCoHoi('NV1');
    const note = await hoatDong('NV1', ch.id, { loai: 'ghi_chu', noi_dung: 'nhớ gọi' });
    expect(note.status, JSON.stringify(note.body)).toBe(201);
    expect(note.body.co_hoi.giai_doan).toBe('moi');
    // Ghi chú không đổi cơ hội vẫn có nhật ký.
    const audit = await w.tdb.db
      .select()
      .from(auditLog)
      .where(eq(auditLog.action, 'co_hoi_hoat_dong.tao'));
    expect(audit).not.toHaveLength(0);

    const goi = await hoatDong('NV1', ch.id, {
      loai: 'goi_dien',
      noi_dung: 'x'.repeat(2500),
      ngay_hen_tiep: '2026-12-05',
    });
    expect(goi.body.co_hoi).toMatchObject({ giai_doan: 'tu_van', ngay_hen_tiep: '2026-12-05' });
    const hd = goi.body.hoat_dong as { loai: string; noi_dung: string }[];
    expect(hd.find((h) => h.loai === 'goi_dien')!.noi_dung).toHaveLength(2000);
    expect(hd.find((h) => h.loai === 'doi_giai_doan')!.noi_dung).toBe(
      'Mới → Tư vấn (đã liên hệ khách)',
    );

    // Không gửi hẹn thì giữ nguyên; gửi rỗng thì xóa.
    const giu = await hoatDong('NV1', ch.id, { loai: 'zalo', noi_dung: 'ok' });
    expect(giu.body.co_hoi.ngay_hen_tiep).toBe('2026-12-05');
    const xoa = await hoatDong('NV1', ch.id, { loai: 'zalo', noi_dung: 'ok', ngay_hen_tiep: '' });
    expect(xoa.body.co_hoi.ngay_hen_tiep).toBeNull();
  });

  it('thiếu hình thức hoặc nội dung, hình thức hệ thống: 400; ngoài phạm vi: 404', async () => {
    const ch = await taoCoHoi('NV1');
    for (const body of [
      { noi_dung: 'x' },
      { loai: 'zalo', noi_dung: '   ' },
      { loai: 'doi_giai_doan', noi_dung: 'giả lịch sử' },
    ]) {
      expect((await hoatDong('NV1', ch.id, body)).status, JSON.stringify(body)).toBe(400);
    }
    expect((await hoatDong('NV3', ch.id, { loai: 'zalo', noi_dung: 'x' })).status).toBe(404);
  });
});

describe('POST /v1/leads/{id}:convert (ch_convert_ → kh_save_)', () => {
  it('doanh nghiệp mới: tạo khách, gán phụ trách, giữ nguyên giai đoạn; lần hai trả da_co', async () => {
    const ch = await taoCoHoi('NV1', {
      lien_he: { ho_ten: 'Chủ DN', sdt: '0912000700', email: 'chu@vidu.vn' },
      ten_dn_moi: 'Công ty Mới',
      dich_vu: ['KT01'],
    });
    const res = await convert('NV1', ch.id, { mst: '0312345678' });
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    expect(res.body).toMatchObject({ ten_dn: 'Công ty Mới', da_co: false });
    const [k] = await w.tdb.db
      .select()
      .from(khachHang)
      .where(eq(khachHang.id, res.body.khach_hang_id));
    expect(k).toMatchObject({
      mst: '0312345678',
      loaiKh: 'doanh_nghiep',
      loaiHinh: null,
      nvPhuTrach: w.id.NV1,
      truongNhom: w.id.TN1,
      nvPhapLy: null,
      trangThai: 'dang_hop_tac',
      nguoiDaiDien: 'Chủ DN',
      sdt: '0912000700',
      email: 'chu@vidu.vn',
      lienHeId: ch.lien_he_id,
      ghiChu: `Tạo từ cơ hội ${ch.code}`,
    });
    const sau = await chiTiet('NV1', ch.id);
    expect(sau.co_hoi).toMatchObject({
      khach_hang_id: res.body.khach_hang_id,
      ten_dn_moi: null,
      giai_doan: 'moi',
    });

    const lan2 = await convert('NV1', ch.id);
    expect(lan2.body).toMatchObject({ khach_hang_id: res.body.khach_hang_id, da_co: true });
  });

  it('chỉ dịch vụ pháp lý: người phụ trách là NV pháp lý; khách cá nhân', async () => {
    const ch = await taoCoHoi('NV2', {
      lien_he: { ho_ten: 'Ông Phúc', sdt: '0912000701' },
      dich_vu: ['PL01'],
    });
    const res = await convert('NV2', ch.id);
    const [k] = await w.tdb.db
      .select()
      .from(khachHang)
      .where(eq(khachHang.id, res.body.khach_hang_id));
    expect(k).toMatchObject({
      tenDn: 'Ông Phúc',
      loaiKh: 'ca_nhan',
      loaiHinh: 'khac',
      nvPhuTrach: w.id.NV2,
      nvPhapLy: w.id.NV2,
    });
  });

  it('chặn trùng MST và không để lại thay đổi', async () => {
    const ch = await taoCoHoi('NV1', { ten_dn_moi: 'Trùng MST' });
    const res = await convert('NV1', ch.id, { mst: '031.234 5678' });
    expect(res.status).toBe(409);
    expect(res.body.code).toBe('trung_mst');
    const [c] = await w.tdb.db.select().from(coHoi).where(eq(coHoi.id, ch.id));
    expect(c!.khachHangId).toBeNull();
    expect((await convert('NV1', ch.id, { mst: '12' })).status).toBe(400);
  });

  it('hai lần chuyển đồng thời chỉ tạo một khách', async () => {
    const ch = await taoCoHoi('NV1', { ten_dn_moi: 'Chuyển song song' });
    const res = await Promise.all([convert('NV1', ch.id), convert('TN1', ch.id)]);
    expect(res.map((r) => r.status)).toEqual([200, 200]);
    expect(res[0]!.body.khach_hang_id).toBe(res[1]!.body.khach_hang_id);
    expect(res.map((r) => r.body.da_co).sort()).toEqual([false, true]);
  });

  it('ngoài phạm vi 404; có CO_HOI nhưng thiếu HD_SUA: 403', async () => {
    const ch = await taoCoHoi('NV1');
    expect((await convert('NV3', ch.id)).status).toBe(404);

    const [nv] = await w.tdb.db.select().from(roles).where(eq(roles.code, 'NV'));
    await w.tdb.db
      .delete(rolePermissions)
      .where(and(eq(rolePermissions.roleId, nv!.id), eq(rolePermissions.permissionCode, 'HD_SUA')));
    const res = await convert('NV1', ch.id);
    expect(res.status).toBe(403);
    expect(res.body.detail).toContain('HD_SUA');
    await w.tdb.db.insert(rolePermissions).values({ roleId: nv!.id, permissionCode: 'HD_SUA' });
  });
});
