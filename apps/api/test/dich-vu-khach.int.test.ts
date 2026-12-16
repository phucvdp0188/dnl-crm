/** S35: thêm, sửa dịch vụ của khách; quyền `KH_PHI`; giá mới không đổi công nợ đã lập. Dữ liệu giả. */
import { and, asc, eq, isNull } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { congNo, khachHang, khDichVu, users } from '../src/db/schema/index.js';
import { napDanhMuc } from './support/ban-hang.js';
import { createCrmWorld, type CrmWorld, type Res } from './support/crm.js';
import { expectSchema } from './support/openapi.js';

let w: CrmWorld;

beforeAll(async () => {
  w = await createCrmWorld();
  await napDanhMuc(w);
});

afterAll(() => w?.close());

const loi = (res: Res, status: number, code: string) => {
  expect(res.status, JSON.stringify(res.body)).toBe(status);
  expect(res.body.code).toBe(code);
};
const url = (kh: string, sid?: string) =>
  `/v1/customers/${w.kh[kh]}/services${sid ? `/${sid}` : ''}`;
const them = (who: string, kh: string, body: object) => w.call(who, 'POST', url(kh), { body });
const sua = (who: string, kh: string, s: { id: string; version: number }, body: object) =>
  w.call(who, 'PATCH', url(kh, s.id), { body, version: s.version });
const lapPhi = async (ky: string) => {
  const r = await w.call('AD', 'POST', '/v1/receivables:generate', { body: { ky } });
  expect(r.status, JSON.stringify(r.body)).toBe(200);
};
const congNoCua = (khDichVuId: string) =>
  w.tdb.db
    .select()
    .from(congNo)
    .where(and(eq(congNo.khDichVuId, khDichVuId), isNull(congNo.deletedAt)))
    .orderBy(asc(congNo.ky));

describe('dịch vụ của khách', () => {
  let dv: { id: string; version: number };

  it('Trưởng nhóm thêm dịch vụ không kèm giá; hiện ở hồ sơ 360 kèm version', async () => {
    const r = await them('TN1', 'K1', { ma_dv: 'KT01', tu_ngay: '2026-01-01' });
    expectSchema('CustomerService', r, 201);
    expect(r.body).toMatchObject({ ma_dv: 'KT01', trang_thai: 'dang_dung', muc_phi_rieng: null });
    dv = r.body;
    const ho = await w.call('TN1', 'GET', `/v1/customers/${w.kh.K1}`);
    expect(ho.body.dich_vu).toEqual([expect.objectContaining({ id: dv.id, version: dv.version })]);
  });

  it('không có KH_PHI thì không đặt, sửa được giá', async () => {
    for (const gia of [{ muc_phi_rieng: 1000 }, { giam_gia: '5%' }, { ky_thu_phi: 'quy' }]) {
      loi(await them('TN1', 'K2', { ma_dv: 'KT01', ...gia }), 403, 'can_kh_phi');
      loi(await sua('TN1', 'K1', dv, gia), 403, 'can_kh_phi');
    }
    const r = await sua('TN1', 'K1', dv, { ghi_chu: 'Ghi chú giả', han_thu_ngay: 15 });
    expectSchema('CustomerService', r, 200);
    dv = r.body;
  });

  it('người không có KH_SUA hoặc ngoài phạm vi', async () => {
    expect((await them('NV1', 'K1', { ma_dv: 'KT01' })).status).toBe(403);
    expect((await them('KHA', 'K1', { ma_dv: 'KT01' })).status).toBe(403);
    expect((await them('TN1', 'K3', { ma_dv: 'KT01' })).status).toBe(404);
    expect((await sua('TN2', 'K1', dv, { ghi_chu: 'x' })).status).toBe(404);
    // Dịch vụ của khách khác: không sửa được qua đường dẫn khách mình.
    expect((await sua('TN1', 'K2', dv, { ghi_chu: 'x' })).status).toBe(404);
  });

  it('dữ liệu sai và phiên bản cũ', async () => {
    loi(await them('QL', 'K1', { ma_dv: 'KHONG_CO' }), 400, 'validation');
    loi(await sua('QL', 'K1', dv, { giam_gia: '150%' }), 400, 'validation');
    loi(await sua('QL', 'K1', dv, { den_ngay: '2025-12-31' }), 400, 'validation');
    expect((await sua('QL', 'K1', dv, { ma_dv: 'PL01' })).status).toBe(400);
    expect((await sua('QL', 'K1', { ...dv, version: 1 }, { ghi_chu: 'x' })).status).toBe(409);
  });

  it('đổi giá chỉ áp cho kỳ chưa lập', async () => {
    await lapPhi('2026-10');
    const truoc = await congNoCua(dv.id);
    expect(truoc.map((r) => [r.ky, r.donGia])).toEqual([['2026-10', '1500000']]); // giá riêng của K1 trong danh mục

    const r = await sua('QL', 'K1', dv, { muc_phi_rieng: 2_500_000 });
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    dv = r.body;
    expect(await congNoCua(dv.id)).toEqual(truoc);

    await lapPhi('2026-11');
    expect((await congNoCua(dv.id)).map((x) => [x.ky, x.donGia])).toEqual([
      ['2026-10', '1500000'],
      ['2026-11', '2500000'],
    ]);
  });

  it('không đi vòng được: thêm dòng mới hoặc mở lại dòng cũ có giá riêng', async () => {
    const r = await sua('TN1', 'K1', dv, { trang_thai: 'ket_thuc', den_ngay: '2026-11-30' });
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    dv = r.body;
    loi(await them('TN1', 'K1', { ma_dv: 'KT01' }), 403, 'can_kh_phi');
    loi(await sua('TN1', 'K1', dv, { trang_thai: 'dang_dung' }), 403, 'can_kh_phi');
    loi(await sua('TN1', 'K1', dv, { den_ngay: null }), 403, 'can_kh_phi');
    expect((await them('QL', 'K1', { ma_dv: 'KT01', muc_phi_rieng: 2_600_000 })).status).toBe(201);
  });

  it('không bật lại dòng cũ giá danh mục để đè dòng đang có giá riêng', async () => {
    // Sau test trên: dòng đầu đã kết thúc, dòng thứ hai có giá riêng 2,6 triệu.
    loi(await sua('TN1', 'K1', dv, { trang_thai: 'tam_dung' }), 403, 'can_kh_phi');
    const ds = await w.tdb.db.select().from(khDichVu).where(eq(khDichVu.khachHangId, w.kh.K1!));
    const moi = ds.find((x) => x.id !== dv.id)!;
    loi(await sua('TN1', 'K1', moi, { trang_thai: 'ket_thuc' }), 403, 'can_kh_phi');
    expect((await sua('TN1', 'K1', moi, { ghi_chu: 'vẫn sửa được' })).status).toBe(200);
  });

  it('nhân viên mảng Pháp lý không đụng dịch vụ kế toán', async () => {
    await w.tdb.db.update(khachHang).set({ nvPhapLy: w.id.PL }).where(eq(khachHang.id, w.kh.K3!));
    const r = await them('QL', 'K3', { ma_dv: 'KT01' });
    expect(r.status).toBe(201);
    await w.tdb.db.update(users).set({ mang: 'phap_ly' }).where(eq(users.id, w.id.TN2!));
    loi(await them('TN2', 'K3', { ma_dv: 'KT01' }), 403, 'out_of_scope');
    expect((await sua('TN2', 'K3', r.body, { ghi_chu: 'x' })).status).toBe(404);
  });

  it('thêm dịch vụ đưa khách "hoàn thành dịch vụ" về "đang hợp tác"', async () => {
    await w.tdb.db
      .update(khachHang)
      .set({ trangThai: 'hoan_thanh_dich_vu' })
      .where(eq(khachHang.id, w.kh.K2!));
    expect((await them('TN1', 'K2', { ma_dv: 'KT01' })).status).toBe(201);
    const [k] = await w.tdb.db.select().from(khachHang).where(eq(khachHang.id, w.kh.K2!));
    expect(k!.trangThai).toBe('dang_hop_tac');
    const ds = await w.tdb.db.select().from(khDichVu).where(eq(khDichVu.khachHangId, w.kh.K2!));
    expect(ds).toHaveLength(1);
  });
});

describe('trường bổ sung và cột danh sách', () => {
  const hoSo = async (who: string, kh: string) =>
    (await w.call(who, 'GET', `/v1/customers/${w.kh[kh]}`)).body.khach_hang;
  const suaKhach = async (who: string, kh: string, body: object) =>
    w.call(who, 'PATCH', `/v1/customers/${w.kh[kh]}`, {
      body,
      version: (await hoSo('AD', kh)).version,
    });

  it('ghi và đọc các trường trước đây chỉ có trong DB', async () => {
    const moi = {
      dong_kpcd: false,
      han_nop_bh: 'ngay_30',
      giay_phep_kd: 'https://example.test/gpkd',
      thu_muc_drive: 'https://example.test/thu-muc',
      la_doi_tac_gui: true,
      dau_moi_dt: 'Đầu mối giả',
    };
    const r = await suaKhach('TN1', 'K1', moi);
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    expect(await hoSo('TN1', 'K1')).toMatchObject(moi);
  });

  it('chặn link không phải http và khách gửi ngoài phạm vi', async () => {
    expect((await suaKhach('TN1', 'K1', { giay_phep_kd: 'javascript:alert(1)' })).status).toBe(400);
    expect((await suaKhach('TN1', 'K1', { kh_gui_id: w.kh.K3 })).status).toBe(404);
    expect((await suaKhach('TN1', 'K1', { kh_gui_id: w.kh.K1 })).status).toBe(400);
    expect((await suaKhach('TN1', 'K1', { kh_gui_id: w.kh.K2 })).status).toBe(200);
  });

  it('danh sách có dịch vụ đang dùng và công nợ còn lại', async () => {
    const r = await w.call('TN1', 'GET', '/v1/customers');
    expectSchema('CustomerPage', r, 200);
    const k1 = (r.body.rows as { id: string }[]).find((x) => x.id === w.kh.K1);
    expect(k1).toMatchObject({ dich_vu: ['KT01'], cong_no_con_lai: expect.any(Number) });
    expect((k1 as unknown as { cong_no_con_lai: number }).cong_no_con_lai).toBeGreaterThan(0);
  });
});

it('khách cá nhân chưa có doanh nghiệp tạo được', async () => {
  const r = await w.call('TN1', 'POST', '/v1/customers', {
    body: { ten_dn: 'Người Giả', loai_kh: 'ca_nhan', nv_phu_trach: w.id.NV1 },
  });
  expect(r.status, JSON.stringify(r.body)).toBe(201);
});
