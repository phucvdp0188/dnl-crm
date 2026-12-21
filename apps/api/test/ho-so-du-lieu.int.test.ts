import { and, eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ngay_viet_nam } from '@dnl/domain';
import {
  caiDat,
  congViec,
  dichVu,
  hoaDonThang,
  khachHang,
  khDichVu,
  noBaoHiem,
} from '../src/db/schema/index.js';
import { chayHangNgay } from '../src/jobs/daily.js';
import { createCrmWorld, type CrmWorld, type Res } from './support/crm.js';
import { TEST_S3_ENV } from './support/test-env.js';

let w: CrmWorld;

const HOM_NAY = ngay_viet_nam();
const ok = (r: Res, status = 200) => {
  expect(r.status, JSON.stringify(r.body)).toBe(status);
  return r.body;
};
const loi = (r: Res, status: number, code?: string) => {
  expect(r.status, JSON.stringify(r.body)).toBe(status);
  if (code) expect(r.body.code).toBe(code);
  return r.body;
};

beforeAll(async () => {
  w = await createCrmWorld(TEST_S3_ENV);
}, 120_000);
afterAll(async () => {
  await w.close();
});

const noThueMoi = (who: string, kh: string, body: object = {}) =>
  w.call(who, 'POST', '/v1/tax-debts', {
    body: { khach_hang_id: kh, loai_thue: 'gtgt', ky: '2026-Q3', so_phai_nop: 5_000_000, ...body },
  });
const noBhMoi = (who: string, kh: string, body: object = {}) =>
  w.call(who, 'POST', '/v1/insurance-debts', {
    body: { khach_hang_id: kh, ky: '2026-09', so_phai_nop: 1_000_000, ...body },
  });

describe('nợ thuế', () => {
  it('một khách nhiều nghĩa vụ; còn nợ = phải nộp + phạt − đã nộp; trùng 409', async () => {
    const a = ok(
      await noThueMoi('NV1', w.kh.K1!, { so_da_nop: 1_000_000, tien_phat: 200_000 }),
      201,
    );
    expect(a.code).toMatch(/^NT\d{6}$/);
    expect(a.con_no).toBe(4_200_000);
    expect(a.trang_thai).toBe('con_no');
    ok(await noThueMoi('NV1', w.kh.K1!, { loai_thue: 'tndn' }), 201);
    ok(await noThueMoi('NV1', w.kh.K1!, { ky: '2026-Q2' }), 201);
    loi(await noThueMoi('NV1', w.kh.K1!), 409, 'ho_so_da_co');

    const sua = ok(
      await w.call('NV1', 'PATCH', `/v1/tax-debts/${a.id}`, {
        body: { so_da_nop: 5_200_000 },
        version: a.version,
      }),
    );
    expect([sua.con_no, sua.trang_thai]).toEqual([0, 'da_nop_du']);
    loi(
      await w.call('NV1', 'PATCH', `/v1/tax-debts/${a.id}`, {
        body: { ghi_chu: 'x' },
        version: a.version,
      }),
      409,
    );
    const ds = ok(await w.call('NV1', 'GET', `/v1/tax-debts?khach_hang_id=${w.kh.K1}`));
    expect(ds.rows).toHaveLength(3);
    expect(ds.tong_con_no).toBe(10_000_000);

    // Cột ở danh sách khách; mảng Pháp lý và người ngoài không thấy số.
    const kh = ok(await w.call('NV1', 'GET', '/v1/customers'));
    expect(kh.rows.find((r: { id: string }) => r.id === w.kh.K1).no_thue).toBe(10_000_000);
  });

  it('phạm vi, mảng Pháp lý, khách hàng, xóa mềm', async () => {
    const a = ok(await noThueMoi('NV3', w.kh.K3!), 201);
    loi(await w.call('NV2', 'GET', `/v1/tax-debts/${a.id}`), 404);
    loi(await w.call('NV2', 'DELETE', `/v1/tax-debts/${a.id}`, { version: a.version }), 404);
    loi(await noThueMoi('NV2', w.kh.K3!, { ky: '2026-01' }), 403, 'out_of_scope');
    loi(await w.call('PL', 'GET', '/v1/tax-debts'), 403);
    loi(await noThueMoi('PL', w.kh.K3!, { ky: '2026-02' }), 403);
    loi(await w.call('KHA', 'GET', '/v1/tax-debts'), 403);
    ok(await w.call('KE', 'GET', '/v1/tax-debts'));
    ok(await w.call('NV3', 'DELETE', `/v1/tax-debts/${a.id}`, { version: a.version }), 204);
    loi(await w.call('NV3', 'GET', `/v1/tax-debts/${a.id}`), 404);
  });
});

describe('nợ BHXH, KPCĐ', () => {
  it('hạn mặc định, trùng khoản, chuyển kỳ chạy hai lần không đổi thêm', async () => {
    await w.tdb.db.update(khachHang).set({ hanNopBh: 'ngay_20' }).where(eq(khachHang.id, w.kh.K2!));
    const t7 = ok(await noBhMoi('NV2', w.kh.K2!, { ky: '2026-07' }), 201);
    expect(t7.code).toMatch(/^NB\d{6}$/);
    expect(t7.han_nop).toBe('2026-08-20');
    const t8 = ok(await noBhMoi('NV2', w.kh.K2!, { ky: '2026-08' }), 201);
    const cd = ok(
      await noBhMoi('NV2', w.kh.K2!, { ky: '2026-08', khoan: 'kinh_phi_cong_doan' }),
      201,
    );
    const t9 = ok(await noBhMoi('NV2', w.kh.K2!, { ky_truoc_no: 2_000_000 }), 201);
    loi(await noBhMoi('NV2', w.kh.K2!), 409, 'ho_so_da_co');
    loi(await w.call('NV1', 'POST', `/v1/insurance-debts/${t9.id}:carry-forward`), 404);
    loi(await w.call('NV2', 'POST', `/v1/insurance-debts/${cd.id}:carry-forward`), 400);

    const lan1 = ok(await w.call('NV2', 'POST', `/v1/insurance-debts/${t9.id}:carry-forward`));
    expect(lan1.so_dong_chuyen).toBe(2);
    const lan2 = ok(await w.call('NV2', 'POST', `/v1/insurance-debts/${t9.id}:carry-forward`));
    expect(lan2.so_dong_chuyen).toBe(0);

    const rows = await w.tdb.db.select().from(noBaoHiem).where(eq(noBaoHiem.khachHangId, w.kh.K2!));
    const theoId = new Map(rows.map((r) => [r.id, r]));
    expect(rows).toHaveLength(4);
    for (const id of [t7.id, t8.id]) {
      expect(theoId.get(id)).toMatchObject({ trangThai: 'da_chuyen_ky_sau', conNo: '0' });
      expect(theoId.get(id)!.version).toBe(2);
    }
    expect(theoId.get(t9.id)).toMatchObject({ trangThai: 'con_no', conNo: '1000000' });
    expect(theoId.get(cd.id)!.trangThai).toBe('con_no');

    // Sửa ghi chú dòng đã chuyển không làm nó "còn nợ" lại.
    const sua = ok(
      await w.call('NV2', 'PATCH', `/v1/insurance-debts/${t7.id}`, {
        body: { ghi_chu: 'đã đối chiếu' },
        version: 2,
      }),
    );
    expect([sua.trang_thai, sua.con_no]).toEqual(['da_chuyen_ky_sau', 0]);
  });
});

describe('gói hóa đơn điện tử', () => {
  const goiMoi = (who: string, kh: string, body: object = {}) =>
    w.call(who, 'POST', '/v1/einvoice-packages', {
      body: {
        khach_hang_id: kh,
        nha_cung_cap: 'NCC thử',
        ky_hieu: '1C26TAA',
        goi_so_luong: 100,
        ngay_mua: '2026-01-05',
        ...body,
      },
    });
  const nhacViec = () =>
    w.tdb.db
      .select()
      .from(congViec)
      .where(and(eq(congViec.mauCongViecCode, 'HDDT'), eq(congViec.khachHangId, w.kh.K1!)));

  it('số dùng tính từ hóa đơn tháng; trùng 409; ngoài phạm vi 404; nhắc một lần', async () => {
    const g = ok(await goiMoi('NV1', w.kh.K1!), 201);
    expect(g.code).toMatch(/^HDDT\d{5}$/);
    expect([g.da_dung, g.con_lai, g.muc]).toEqual([0, 100, 'con_du']);
    loi(await goiMoi('NV1', w.kh.K1!), 409, 'ho_so_da_co');
    ok(await goiMoi('NV1', w.kh.K1!, { ky_hieu: '1C26TBB', ngay_mua: '2026-03-01' }), 201);
    loi(await w.call('NV2', 'GET', `/v1/einvoice-packages/${g.id}`), 404);
    loi(await w.call('KHA', 'GET', '/v1/einvoice-packages'), 403);
    // Mảng Pháp lý vẫn xem được (sản phẩm số dùng chung).
    ok(await w.call('PL', 'GET', '/v1/einvoice-packages'));

    await w.tdb.db.insert(hoaDonThang).values({
      code: 'HD990001',
      khachHangId: w.kh.K1!,
      ky: '2026-03',
      soHdDauRa: 170,
    });
    const sau = ok(await w.call('NV1', 'GET', '/v1/einvoice-packages?muc=canh_bao'));
    expect(sau.rows).toHaveLength(2);
    expect(sau.rows[0]).toMatchObject({ da_dung: 100, con_lai: 0, tong_con_lai_khach: 30 });
    expect(sau.rows[0].muc_khach).toBe('duoi_50');

    const tat = await chayHangNgay(w.tdb.db, HOM_NAY);
    expect(tat.nhac_hddt_bat).toBe(false);
    expect(await nhacViec()).toHaveLength(0);
    await w.tdb.db.insert(caiDat).values({ code: 'CD9902', ten: 'NhacHddtTuDong', giaTri: 'true' });
    const bat = await chayHangNgay(w.tdb.db, HOM_NAY);
    expect([bat.nhac_hddt_bat, bat.nhac_hddt_loi, bat.nhac_hddt_viec]).toEqual([true, false, 1]);
    const lan2 = await chayHangNgay(w.tdb.db, HOM_NAY);
    expect([lan2.nhac_hddt_viec, lan2.nhac_hddt_thong_bao]).toEqual([0, 0]);
    const viec = await nhacViec();
    expect(viec).toHaveLength(1);
    expect(viec[0]).toMatchObject({ nguoiThucHien: w.id.NV1, trangThai: 'chua_bat_dau' });
  });

  it('tệp hợp đồng theo phạm vi của gói', async () => {
    const g = ok(await goiMoi('NV2', w.kh.K2!), 201);
    const body = { loai: 'goi_hddt', doi_tuong_id: g.id, ten_file: 'hd.pdf', kich_thuoc: 5 };
    loi(await w.call('NV1', 'POST', '/v1/files', { body }), 404);
    const t = await w.call('NV2', 'POST', '/v1/files', { body });
    ok(t, 201);
  });
});

describe('cơ quan quản lý', () => {
  it('nhiều tài khoản, cú pháp thay biến, phạm vi', async () => {
    const url = `/v1/customers/${w.kh.K1}/agencies`;
    loi(await w.call('NV1', 'POST', url, { body: { ghi_chu: 'trống' } }), 400);
    const c = ok(
      await w.call('NV1', 'POST', url, {
        body: {
          loai: 'Bảo hiểm xã hội',
          ma_don_vi: 'ta 1234a',
          cu_phap_nop: '{MaDonVi} {TenKH}',
          tai_khoan: [{ so: '123 456 789', nh: 'Kho bạc' }, { so: '999888' }],
        },
      }),
      201,
    );
    expect(c.code).toMatch(/^CQ\d{6}$/);
    expect(c.ma_don_vi).toBe('TA1234A');
    expect(c.tai_khoan).toHaveLength(2);
    expect(c.cu_phap_xem).toBe('TA1234A KHACH THU');
    loi(await w.call('NV2', 'GET', url), 404);
    loi(await w.call('KHA', 'GET', url), 403);
    loi(
      await w.call('NV2', 'PATCH', `/v1/customer-agencies/${c.id}`, {
        body: { can_bo: 'x' },
        version: c.version,
      }),
      404,
    );
    const sua = ok(
      await w.call('NV1', 'PATCH', `/v1/customer-agencies/${c.id}`, {
        body: { can_bo: 'Cán bộ thử' },
        version: c.version,
      }),
    );
    expect(sua.can_bo).toBe('Cán bộ thử');
    ok(
      await w.call('NV1', 'DELETE', `/v1/customer-agencies/${c.id}`, { version: sua.version }),
      204,
    );
    expect(ok(await w.call('NV1', 'GET', url)).rows).toEqual([]);
  });
});

describe('khách chưa nhập hóa đơn tháng', () => {
  it('chỉ khách đang hợp tác có phí bậc thang; đánh dấu không phát sinh chạy lại không đổi', async () => {
    await w.tdb.db.insert(dichVu).values({
      code: 'G9901',
      maDv: 'KT99',
      tenDv: 'Kế toán theo số hóa đơn',
      nhomDv: 'ke_toan',
      cachTinhPhi: 'bac_thang',
      chuKyThu: 'thang',
    });
    await w.tdb.db
      .update(khachHang)
      .set({ trangThai: 'dang_hop_tac' })
      .where(eq(khachHang.id, w.kh.K3!));
    await w.tdb.db.insert(khDichVu).values({
      code: 'DVK9901',
      khachHangId: w.kh.K3!,
      maDv: 'KT99',
      trangThai: 'dang_dung',
      tuNgay: '2026-01-01',
    });
    const url = '/v1/monthly-invoices/missing?ky=2026-11';
    const ids = async (who: string) =>
      ok(await w.call(who, 'GET', url)).rows.map((r: { khach_hang_id: string }) => r.khach_hang_id);
    expect(await ids('NV3')).toEqual([w.kh.K3]);
    expect(await ids('NV1')).toEqual([]);

    const body = { ky: '2026-11', khach_hang_ids: [w.kh.K3] };
    loi(await w.call('NV1', 'POST', '/v1/monthly-invoices:mark-none', { body }), 403);
    const lan1 = ok(await w.call('NV3', 'POST', '/v1/monthly-invoices:mark-none', { body }));
    expect(lan1.so_khach).toBe(1);
    const lan2 = ok(await w.call('NV3', 'POST', '/v1/monthly-invoices:mark-none', { body }));
    expect(lan2.so_khach).toBe(0);
    expect(await ids('NV3')).toEqual([]);
    const rows = await w.tdb.db
      .select()
      .from(hoaDonThang)
      .where(eq(hoaDonThang.khachHangId, w.kh.K3!));
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ khongPhatSinh: true, soHdDauRa: 0 });
  });
});

describe('hóa đơn tháng chỉ mảng Kế toán (`Auth.js:433`)', () => {
  const KY = '2025-03';
  const dem = async () =>
    (await w.tdb.db.select().from(hoaDonThang).where(eq(hoaDonThang.ky, KY))).length;

  it('mảng Pháp lý nhận 403 ở mọi route và không ghi gì; Kế toán và Admin vẫn qua', async () => {
    const body = { khach_hang_id: w.kh.K1, ky: KY, so_hd_dau_vao: 3 };
    const hd = ok(await w.call('NV1', 'POST', '/v1/monthly-invoices', { body }), 201).hoa_don_thang;
    const truoc = await dem();

    const cacLenh: Array<['GET' | 'POST' | 'PATCH' | 'DELETE', string, object?]> = [
      ['GET', `/v1/monthly-invoices?ky=${KY}`],
      ['GET', `/v1/monthly-invoices/missing?ky=${KY}`],
      ['POST', '/v1/monthly-invoices', { body: { ...body, ky: '2025-04' } }],
      ['POST', '/v1/monthly-invoices:mark-none', { body: { ky: KY, khach_hang_ids: [w.kh.K1] } }],
      [
        'PATCH',
        `/v1/monthly-invoices/${hd.id}`,
        { body: { so_hd_dau_vao: 9 }, version: hd.version },
      ],
      ['DELETE', `/v1/monthly-invoices/${hd.id}`, { version: hd.version }],
    ];
    for (const [m, url, opt] of cacLenh) {
      const r = await w.call('PL', m, url, opt);
      expect(r.status, `${m} ${url}: ${JSON.stringify(r.body)}`).toBe(403);
      expect(r.body.code).toBe('forbidden');
    }
    expect(await dem()).toBe(truoc);
    const [dong] = await w.tdb.db.select().from(hoaDonThang).where(eq(hoaDonThang.id, hd.id));
    expect(dong).toMatchObject({ soHdDauVao: 3, version: hd.version, deletedAt: null });

    ok(await w.call('KE', 'GET', `/v1/monthly-invoices?ky=${KY}`));
    ok(await w.call('AD', 'GET', `/v1/monthly-invoices?ky=${KY}`));
    ok(await w.call('AD', 'GET', `/v1/monthly-invoices/missing?ky=${KY}`));
  });
});
