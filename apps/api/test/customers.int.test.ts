import { ngay_viet_nam } from '@dnl/domain';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  baoGia,
  baoGiaDong,
  caiDat,
  congViec,
  dichVu,
  donHang,
  duAn,
  hopDong,
  khachHang,
  khDichVu,
  lienHe,
  rolePermissions,
  roles,
} from '../src/db/schema/index.js';
import { createCrmWorld, type CrmWorld } from './support/crm.js';

let w: CrmWorld;

beforeAll(async () => {
  w = await createCrmWorld();
  const db = w.tdb.db;
  const K1 = w.kh.K1!;
  await db
    .update(khachHang)
    .set({ ghiChu: 'nội bộ', mst: '0101234567' })
    .where(eq(khachHang.id, K1));
  await db.insert(dichVu).values([
    { code: 'G0001', maDv: 'KT01', tenDv: 'Kế toán', nhomDv: 'ke_toan' },
    { code: 'G0002', maDv: 'PL01', tenDv: 'Giấy phép', nhomDv: 'phap_ly' },
  ]);
  await db.insert(khDichVu).values([
    { code: 'DVK00001', khachHangId: K1, maDv: 'KT01', trangThai: 'dang_dung' },
    { code: 'DVK00002', khachHangId: K1, maDv: 'PL01', trangThai: 'dang_dung' },
  ]);
  await db.insert(hopDong).values([
    { code: 'HD0001', khachHangId: K1, loaiHd: 'dich_vu_ke_toan', trangThai: 'hieu_luc' },
    { code: 'HD0002', khachHangId: K1, loaiHd: 'dich_vu_phap_ly_dkkd', trangThai: 'nhap' },
  ]);
  const [bg] = await db
    .insert(baoGia)
    .values({ code: 'BG00001', khachHangId: K1, trangThai: 'nhap', tongTien: '100' })
    .returning({ id: baoGia.id });
  await db.insert(baoGiaDong).values({ baoGiaId: bg!.id, stt: 1, maDv: 'PL01' });
  await db
    .insert(donHang)
    .values({ code: 'DH000001', khachHangId: K1, tongTien: '500', loiNhuan: '200' });
  await db
    .insert(duAn)
    .values({ code: 'DA0001', khachHangId: K1, tenDa: 'DA', loaiDa: 'Hoàn thuế' });
  await db.insert(congViec).values([
    {
      code: 'CV000001',
      khachHangId: K1,
      danhMuc: 'Thuế',
      trangThai: 'dang_lam',
      hanXuLy: '2020-01-01',
    },
    { code: 'CV000002', khachHangId: K1, danhMuc: 'Pháp lý – ĐKKD', trangThai: 'chua_bat_dau' },
    { code: 'CV000003', khachHangId: K1, danhMuc: 'Thuế', trangThai: 'hoan_thanh' },
  ]);
});

afterAll(() => w?.close());

const list = async (who: string, query = '') => {
  const res = await w.call(who, 'GET', `/v1/customers${query}`);
  expect(res.status, JSON.stringify(res.body)).toBe(200);
  return res.body;
};
const ids = (b: { rows: { id: string }[] }) => b.rows.map((r) => r.id);
const k = () => w.kh as { K1: string; K2: string; K3: string };

describe('GET /v1/customers (kh_list_)', () => {
  it('phạm vi theo cây quản lý và khách hàng đăng nhập', async () => {
    expect(ids(await list('AD'))).toEqual([k().K1, k().K2, k().K3]);
    expect(ids(await list('QL'))).toEqual([k().K1, k().K2, k().K3]);
    expect(ids(await list('TN1'))).toEqual([k().K1, k().K2]);
    expect(ids(await list('NV1'))).toEqual([k().K1]);
    expect(ids(await list('NV3'))).toEqual([k().K3]);
    expect(ids(await list('KHA'))).toEqual([k().K1]);
  });

  it('số việc mở, quá hạn theo mảng; khách không thấy cột nội bộ', async () => {
    const [nv] = (await list('NV1')).rows;
    expect(nv).toMatchObject({ viec_mo: 2, viec_qua_han: 1, ghi_chu: 'nội bộ' });
    const [khach] = (await list('KHA')).rows;
    expect(khach).not.toHaveProperty('ghi_chu');
    expect(khach).not.toHaveProperty('thu_muc_drive');
  });

  it('lọc, tìm kiếm, phân trang', async () => {
    expect(ids(await list('AD', `?nv_phu_trach=${w.id.NV2}`))).toEqual([k().K2]);
    expect(ids(await list('AD', '?nv_phap_ly=_trong'))).toHaveLength(3);
    expect(ids(await list('AD', '?q=0101234567'))).toEqual([k().K1]);
    expect(ids(await list('AD', '?q=%25'))).toEqual([]);
    const t1 = await list('AD', '?limit=2');
    const t2 = await list('AD', `?limit=2&cursor=${t1.next_cursor}`);
    expect([...ids(t1), ...ids(t2)]).toEqual([k().K1, k().K2, k().K3]);
    expect(t2.next_cursor).toBeNull();
    expect((await w.call('AD', 'GET', '/v1/customers?trang_thai=xyz')).status).toBe(400);
  });

  it('sai quyền: nhà cung cấp 403; vai trò mất KH_XEM bị 403', async () => {
    expect((await w.call('NCC', 'GET', '/v1/customers')).status).toBe(403);
    expect((await w.call('NCC', 'GET', `/v1/customers/${k().K1}`)).status).toBe(403);
    const [kh] = await w.tdb.db.select().from(roles).where(eq(roles.code, 'KH'));
    const cu = await w.tdb.db
      .select()
      .from(rolePermissions)
      .where(eq(rolePermissions.roleId, kh!.id));
    await w.tdb.db.delete(rolePermissions).where(eq(rolePermissions.roleId, kh!.id));
    expect((await w.call('KHA', 'GET', '/v1/customers')).status).toBe(403);
    await w.tdb.db.insert(rolePermissions).values(cu);
  });
});

describe('GET /v1/customers/{id} (kh_360_ rút gọn)', () => {
  it('đủ các phần, ETag, ẩn lợi nhuận khi không có GIA_NHAP', async () => {
    const res = await w.call('NV1', 'GET', `/v1/customers/${k().K1}`);
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    expect(res.headers.etag).toBe('"1"');
    const b = res.body;
    expect(b.nv_phu_trach).toBe('Người dùng nv1');
    expect(b.tong_quan).toEqual({ viec_mo: 2, viec_qua_han: 1, hop_dong_hieu_luc: 1 });
    expect(b.dich_vu.map((d: { ten_dv: string }) => d.ten_dv)).toEqual(['Kế toán', 'Giấy phép']);
    expect(b.hop_dong).toHaveLength(2);
    expect(b.bao_gia).toHaveLength(1);
    expect(b.du_an).toHaveLength(1);
    expect(b.don_hang[0]).toMatchObject({ code: 'DH000001', tong_tien: 500 });
    expect(b.don_hang[0]).not.toHaveProperty('loi_nhuan');
    const ql = await w.call('QL', 'GET', `/v1/customers/${k().K1}`);
    expect(ql.body.don_hang[0].loi_nhuan).toBe(200);
  });

  it('lọc theo mảng (mang_filter_)', async () => {
    // KE (mảng Kế toán) thuộc nhóm TN1 nhưng là Nhân viên: đặt làm trưởng nhóm của K1 để xem.
    await w.tdb.db.update(khachHang).set({ truongNhom: w.id.KE }).where(eq(khachHang.id, k().K1));
    const res = await w.call('KE', 'GET', `/v1/customers/${k().K1}`);
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    expect(res.body.dich_vu.map((d: { ma_dv: string }) => d.ma_dv)).toEqual(['KT01']);
    expect(res.body.hop_dong.map((h: { code: string }) => h.code)).toEqual(['HD0001']);
    expect(res.body.bao_gia).toEqual([]);
    expect(res.body.du_an).toHaveLength(1);
    expect(res.body.tong_quan.viec_mo).toBe(1);
  });

  it('khách hàng: chỉ hồ sơ của mình, không thấy báo giá, cơ hội, đơn hàng, dự án', async () => {
    const res = await w.call('KHA', 'GET', `/v1/customers/${k().K1}`);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ bao_gia: [], co_hoi: [], don_hang: [], du_an: [] });
    expect(res.body.khach_hang).not.toHaveProperty('ghi_chu');
    expect((await w.call('KHA', 'GET', `/v1/customers/${k().K2}`)).status).toBe(404);
  });

  it('sai phạm vi: 404', async () => {
    expect((await w.call('NV3', 'GET', `/v1/customers/${k().K1}`)).status).toBe(404);
  });
});

describe('POST /v1/customers (kh_save_)', () => {
  const tao = (who: string, body: object, key?: string) =>
    w.call(who, 'POST', '/v1/customers', { body, key });

  it('giá trị mặc định và gán phụ trách', async () => {
    await w.tdb.db.insert(caiDat).values({ code: 'DM0001', ten: 'VAT_MacDinh', giaTri: '10%' });
    const res = await tao('TN1', {
      ten_dn: 'Công ty A',
      mst: '030.000 0001',
      nv_phu_trach: w.id.NV2,
      linh_vuc: 'thuong_mai_co_xnk',
    });
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    expect(res.headers.etag).toBe('"1"');
    expect(res.body).toMatchObject({
      mst: '0300000001',
      trang_thai: 'dang_hop_tac',
      tinh_trang: 'dang_hoat_dong',
      ngay_bat_dau: ngay_viet_nam(),
      thue_vat: 'vat_10',
      ky_ke_khai_thue: 'quy',
      co_xnk: true,
      nv_phu_trach: w.id.NV2,
      truong_nhom: w.id.TN1,
      nv_phap_ly: null,
    });
    expect(res.body.code).toMatch(/^KH\d{4}$/);
  });

  it('chặn trùng MST, kể cả khi gửi song song', async () => {
    const trung = await tao('TN1', { ten_dn: 'B', mst: '0101234567' });
    expect(trung.status).toBe(409);
    expect(trung.body.code).toBe('trung_mst');
    const res = await Promise.all([
      tao('TN1', { ten_dn: 'C1', mst: '0300000002' }),
      tao('TN2', { ten_dn: 'C2', mst: '0300000002' }),
    ]);
    expect(res.map((r) => r.status).sort()).toEqual([201, 409]);
  });

  it('sai mảng phụ trách, người không phải nhân viên, dữ liệu sai: 400', async () => {
    for (const body of [
      { mst: '0300000003' },
      { ten_dn: 'D', mst: '123' },
      { ten_dn: 'D', nv_phu_trach: w.id.PL },
      { ten_dn: 'D', nv_phap_ly: w.id.KE },
      { ten_dn: 'D', truong_nhom: w.id.KHA },
      { ten_dn: 'D', loai_hinh: 'abc' },
      { ten_dn: 'D', thu_muc_drive: 'x' },
    ]) {
      expect((await tao('TN1', body)).status, JSON.stringify(body)).toBe(400);
    }
  });

  it('sai quyền: Nhân viên và khách hàng không có KH_SUA', async () => {
    for (const who of ['NV1', 'KHA', 'NCC']) {
      expect((await tao(who, { ten_dn: 'E' })).status).toBe(403);
    }
  });

  it('liên hệ ngoài phạm vi: 403', async () => {
    const [l] = await w.tdb.db
      .insert(lienHe)
      .values({ code: 'LH90001', hoTen: 'Của NV3', nguoiPhuTrach: w.id.NV3 })
      .returning({ id: lienHe.id });
    expect((await tao('TN1', { ten_dn: 'F', lien_he_id: l!.id })).status).toBe(403);
    expect((await tao('TN2', { ten_dn: 'F', lien_he_id: l!.id })).status).toBe(201);
  });

  it('Idempotency-Key: gửi lại không tạo khách thứ hai', async () => {
    const key = 'khoa-khach-0001';
    const a = await tao('TN1', { ten_dn: 'G một lần' }, key);
    const b = await tao('TN1', { ten_dn: 'G một lần' }, key);
    expect(b.body.id).toBe(a.body.id);
    expect(
      await w.tdb.db.select().from(khachHang).where(eq(khachHang.tenDn, 'G một lần')),
    ).toHaveLength(1);
  });
});

describe('PATCH /v1/customers/{id}', () => {
  const patch = (who: string, id: string, body: object, version?: number) =>
    w.call(who, 'PATCH', `/v1/customers/${id}`, { body, version });

  it('If-Match: 428, 409; đúng thì tăng version', async () => {
    expect((await patch('TN1', k().K2, { dia_chi: 'x' })).status).toBe(428);
    const ok = await patch('TN1', k().K2, { dia_chi: 'Số 1', mst: '0300000009' }, 1);
    expect(ok.status, JSON.stringify(ok.body)).toBe(200);
    expect(ok.body).toMatchObject({ dia_chi: 'Số 1', version: 2, ten_dn: 'Khách thử' });
    expect(ok.headers.etag).toBe('"2"');
    expect((await patch('TN1', k().K2, { dia_chi: 'y' }, 1)).status).toBe(409);
  });

  it('chặn trùng MST khi sửa; giữ nguyên MST của mình thì được', async () => {
    expect((await patch('TN1', k().K2, { mst: '0101234567' }, 2)).status).toBe(409);
    expect((await patch('TN1', k().K2, { mst: '0300000009' }, 2)).status).toBe(200);
  });

  it('đổi phụ trách: chỉ trong nhóm; Admin được; đúng mảng', async () => {
    expect((await patch('TN1', k().K2, { nv_phu_trach: w.id.NV3 }, 3)).status).toBe(403);
    expect((await patch('TN1', k().K2, { nv_phu_trach: w.id.PL }, 3)).status).toBe(403);
    expect((await patch('AD', k().K2, { nv_phu_trach: w.id.PL }, 3)).status).toBe(400);
    // TN có CV_GIAO nên đổi được NV pháp lý ngoài nhóm (như hệ cũ).
    expect((await patch('TN1', k().K2, { nv_phap_ly: w.id.PL }, 3)).status).toBe(200);
    expect((await patch('AD', k().K2, { nv_phu_trach: w.id.NV3 }, 4)).status).toBe(200);
  });

  it('không bỏ trống được NV phụ trách', async () => {
    const res = await patch('TN1', k().K1, { nv_phu_trach: null }, 1);
    expect(res.status).toBe(400);
  });

  it('sai quyền 403, sai phạm vi 404', async () => {
    expect((await patch('NV1', k().K1, { dia_chi: 'x' }, 1)).status).toBe(403);
    expect((await patch('KHA', k().K1, { dia_chi: 'x' }, 1)).status).toBe(403);
    expect((await patch('TN2', k().K1, { dia_chi: 'x' }, 1)).status).toBe(404);
  });
});
