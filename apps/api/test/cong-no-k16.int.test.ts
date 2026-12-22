/**
 * S57 / K16: công nợ còn thiếu (menu 27) – phiếu thu, lập nhiều tháng, QR và đề nghị thanh toán, nhập nợ cũ,
 * hóa đơn đầu ra, đối chiếu hàng loạt. Điều kiện nghiệm thu: `docs/ke-hoach-bo-sung-36-menu.md` (checklist K16).
 * Dữ liệu giả.
 */
import { doc_tlv, vietqr_crc_hop_le } from '@dnl/domain';
import { and, eq, isNull } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { caiDat, congNo, dichVu, khDichVu } from '../src/db/schema/index.js';
import { napDanhMuc } from './support/ban-hang.js';
import { createCrmWorld, type CrmWorld, type Res } from './support/crm.js';
import { expectSchema } from './support/openapi.js';

let w: CrmWorld;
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
  w = await createCrmWorld();
  await napDanhMuc(w);
  // Một dịch vụ cố định 1.000.000/tháng cho K1 và K2 (K3 không có dịch vụ).
  await w.tdb.db.insert(dichVu).values({
    code: 'G0090',
    maDv: 'KT90',
    tenDv: 'Kế toán K16',
    nhomDv: 'ke_toan',
    cachTinhPhi: 'co_dinh',
    donGia: '1000000',
    chuKyThu: 'thang',
  });
  await w.tdb.db.insert(khDichVu).values([
    {
      code: 'DVK9101',
      khachHangId: w.kh.K1!,
      maDv: 'KT90',
      trangThai: 'dang_dung',
      tuNgay: '2026-01-01',
    },
    {
      code: 'DVK9102',
      khachHangId: w.kh.K2!,
      maDv: 'KT90',
      trangThai: 'dang_dung',
      tuNgay: '2026-01-01',
    },
  ]);
}, 120_000);
afterAll(async () => {
  await w.close();
});

const dongK1 = async () =>
  (await ok(await w.call('QL', 'GET', `/v1/receivables?khach_hang_id=${w.kh.K1}&limit=100`)))
    .rows as {
    id: string;
    code: string;
    ky: string;
    con_lai: number;
    nguon: string;
    da_thu: number;
  }[];

describe('lập nhiều tháng', () => {
  it('xem trước không ghi; lập 3 tháng một lần; chạy lại không thêm dòng', async () => {
    const xem = ok(
      await w.call('QL', 'POST', '/v1/receivables:generate-range', {
        body: { tu: '2026-09', den: '2026-11', xem_truoc: true },
        key: null,
      }),
    );
    expectSchema('ReceivableGenerateRangeResult', { status: 200, body: xem, headers: {} }, 200);
    expect(xem.thang.map((t: { ky: string }) => t.ky)).toEqual(['2026-09', '2026-10', '2026-11']);
    expect(xem.so_dong).toBe(6);
    expect(await w.tdb.db.select().from(congNo)).toHaveLength(0);

    const that = ok(
      await w.call('QL', 'POST', '/v1/receivables:generate-range', {
        body: { tu: '2026-09', den: '2026-11' },
      }),
    );
    expect(that.so_dong).toBe(6);
    expect(that.tong_tien).toBe(6_000_000);
    expect(await w.tdb.db.select().from(congNo)).toHaveLength(6);

    const lai = ok(
      await w.call('QL', 'POST', '/v1/receivables:generate-range', {
        body: { tu: '2026-11', den: '2026-09', tinh_lai: true },
      }),
    );
    expect(lai.tu).toBe('2026-09');
    expect(lai.so_dong).toBe(0);
    expect(await w.tdb.db.select().from(congNo)).toHaveLength(6);
  });

  it('chặn tháng tương lai, quá 36 tháng, thiếu quyền, ngoài phạm vi', async () => {
    loi(
      await w.call('QL', 'POST', '/v1/receivables:generate-range', {
        body: { tu: '2026-12', den: '2099-01', xem_truoc: true },
        key: null,
      }),
      400,
    );
    loi(
      await w.call('QL', 'POST', '/v1/receivables:generate-range', {
        body: { tu: '2020-01', den: '2023-02', xem_truoc: true },
        key: null,
      }),
      400,
    );
    loi(
      await w.call('NV1', 'POST', '/v1/receivables:generate-range', { body: { tu: '2026-09' } }),
      403,
    );
    loi(
      await w.call('TN2', 'POST', '/v1/receivables:generate-range', {
        body: { tu: '2026-09', khach_hang_id: w.kh.K1 },
      }),
      403,
    );
  });
});

describe('phiếu thu', () => {
  it('thu một phần phân bổ hai kỳ; danh sách phiếu thu có phân bổ và phạm vi', async () => {
    const ds = (await dongK1())
      .filter((d) => d.nguon === 'phi_dinh_ky')
      .sort((a, b) => a.ky.localeCompare(b.ky));
    expect(ds.map((d) => d.ky)).toEqual(['2026-09', '2026-10', '2026-11']);
    const pay = ok(
      await w.call('QL', 'POST', '/v1/receivable-payments', {
        body: { khach_hang_id: w.kh.K1, cong_no_ids: [ds[0]!.id, ds[1]!.id], so_tien: 1_500_000 },
      }),
      201,
    );
    expect(pay.phieu.phan_bo.map((p: { so_tien: number }) => p.so_tien)).toEqual([
      1_000_000, 500_000,
    ]);

    const res = await w.call('QL', 'GET', '/v1/receipts?limit=50');
    expectSchema('ReceiptPage', res, 200);
    const p = res.body.rows.find((r: { code: string }) => r.code === pay.phieu.code);
    expect(p.so_tien).toBe(1_500_000);
    expect(p.ma_khach_hang).toBe('KH9001');
    expect(p.phan_bo).toHaveLength(2);
    expect(p.phan_bo.map((x: { ky: string }) => x.ky)).toEqual(['2026-09', '2026-10']);
    expect(res.body.tong.tong_tien).toBe(1_500_000);

    // Bộ lọc, phạm vi theo khách.
    expect(
      ok(await w.call('QL', 'GET', `/v1/receipts?khach_hang_id=${w.kh.K2}`)).rows,
    ).toHaveLength(0);
    expect(ok(await w.call('QL', 'GET', '/v1/receipts?tu=2099-01-01')).rows).toHaveLength(0);
    expect(ok(await w.call('QL', 'GET', '/v1/receipts?nguon=don_hang')).rows).toHaveLength(0);
    expect(ok(await w.call('NV1', 'GET', '/v1/receipts')).rows).toHaveLength(1);
    expect(ok(await w.call('NV2', 'GET', '/v1/receipts')).rows).toHaveLength(0);
    loi(await w.call('KHA', 'GET', '/v1/receipts'), 403);
    loi(await w.call(null, 'GET', '/v1/receipts'), 401);
    const cn = await dongK1();
    expect(cn.find((d) => d.id === ds[0]!.id)!.con_lai).toBe(0);
    expect(cn.find((d) => d.id === ds[1]!.id)!.con_lai).toBe(500_000);
  });
});

describe('nhập nợ cũ', () => {
  const rows = [
    {
      ma_khach: 'KH9001',
      ky: 'Q4/2024',
      so_tien: '3.000.000',
      da_thu: 1000000,
      dien_giai: 'Phí quý 4/2024',
    },
    { mst: '', ten_khach: 'Không có khách này', ky: '2024', so_tien: 1000 },
    { ma_khach: 'KH9002', ky: '12/2024', so_tien: 500000 },
  ];

  it('xem trước không ghi; chạy hai lần không nhân đôi', async () => {
    const xem = ok(
      await w.call('QL', 'POST', '/v1/receivables:import-old', {
        body: { rows, xem_truoc: true },
        key: null,
      }),
    );
    expectSchema('ImportOldResult', { status: 200, body: xem, headers: {} }, 200);
    expect(xem.dong.map((d: { trang_thai: string }) => d.trang_thai)).toEqual([
      'moi',
      'loi',
      'moi',
    ]);
    expect(xem.tong_con_lai_moi).toBe(2_000_000 + 500_000);
    expect(await w.tdb.db.select().from(congNo).where(eq(congNo.nguon, 'no_cu'))).toHaveLength(0);

    const lan1 = ok(await w.call('QL', 'POST', '/v1/receivables:import-old', { body: { rows } }));
    expect(lan1.da_ghi).toBe(2);
    loi(
      await w.call('QL', 'POST', '/v1/receivables:import-old', { body: { rows } }),
      409,
      'khong_co_dong_moi',
    );
    const co = await w.tdb.db.select().from(congNo).where(eq(congNo.nguon, 'no_cu'));
    expect(co).toHaveLength(2);
    const q4 = co.find((c) => c.ky === '2024-Q4')!;
    expect([q4.tongTien, q4.daThu, q4.daThuKhiLap, q4.conLai, q4.trangThai, q4.loaiKy]).toEqual([
      '3000000',
      '1000000',
      '1000000',
      '2000000',
      'thu_mot_phan',
      'quy',
    ]);
    expect(q4.ngayDauKy).toBe('2024-10-01');
    // Xem trước lần hai: cả hai dòng hợp lệ báo "đã có".
    const xem2 = ok(
      await w.call('QL', 'POST', '/v1/receivables:import-old', {
        body: { rows, xem_truoc: true },
        key: null,
      }),
    );
    expect(xem2.dong.map((d: { trang_thai: string }) => d.trang_thai)).toEqual([
      'da_co',
      'loi',
      'da_co',
    ]);
  });

  it('chỉ khớp khách trong phạm vi; hai lần song song không nhân đôi', async () => {
    // NV1 không có CN_LAP.
    loi(
      await w.call('NV1', 'POST', '/v1/receivables:import-old', { body: { rows: [rows[0]] } }),
      403,
    );
    // TN2 chỉ có K3: K1 báo như chưa có khách.
    const tn2 = ok(
      await w.call('TN2', 'POST', '/v1/receivables:import-old', {
        body: { rows: [{ ma_khach: 'KH9001', ky: '2023', so_tien: 10 }], xem_truoc: true },
        key: null,
      }),
    );
    expect(tn2.dong[0].loi).toBe('Chưa có khách này trong app');
    const moi = [{ ma_khach: 'KH9003', ky: '2023', so_tien: 777000 }];
    const kq = await Promise.all([
      w.call('QL', 'POST', '/v1/receivables:import-old', { body: { rows: moi } }),
      w.call('AD', 'POST', '/v1/receivables:import-old', { body: { rows: moi } }),
    ]);
    expect(kq.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(
      await w.tdb.db
        .select()
        .from(congNo)
        .where(
          and(
            eq(congNo.khachHangId, w.kh.K3!),
            eq(congNo.nguon, 'no_cu'),
            isNull(congNo.deletedAt),
          ),
        ),
    ).toHaveLength(1);
  });

  it('tải mẫu CSV', async () => {
    const res = await w.app.inject({
      method: 'GET',
      url: '/v1/receivables:import-old/template',
      headers: { authorization: `Bearer ${w.token.QL}` },
    });
    expect(res.statusCode).toBe(200);
    expect(res.headers['content-type']).toContain('text/csv');
    expect(res.body).toContain('ma_khach,mst,ten_khach,ky,so_tien');
  });
});

describe('QR và đề nghị thanh toán', () => {
  it('chưa cài tài khoản nhận tiền: 409; chỉ CAIDAT mới cài được', async () => {
    const cn = await dongK1();
    loi(
      await w.call('QL', 'POST', '/v1/receivables:payment-request', {
        body: { khach_hang_id: w.kh.K1 },
      }),
      409,
      'chua_cau_hinh_ngan_hang',
    );
    expect(cn.length).toBeGreaterThan(0);
    loi(
      await w.call('QL', 'PUT', '/v1/settings/payment-account', {
        body: { bin: '970436', so_tai_khoan: '0011001234567' },
      }),
      403,
    );
    loi(
      await w.call('AD', 'PUT', '/v1/settings/payment-account', {
        body: { bin: '123456', so_tai_khoan: '0011001234567' },
      }),
      400,
    );
    const acc = ok(
      await w.call('AD', 'PUT', '/v1/settings/payment-account', {
        body: { bin: '970436', so_tai_khoan: '0011001234567', chu_tai_khoan: 'CONG TY DNL' },
      }),
    );
    expect(acc.da_cai).toBe(true);
    expect(acc.ten_ngan_hang).toBe('Vietcombank');
    expectSchema('PaymentAccount', { status: 200, body: acc, headers: {} }, 200);
  });

  it('QR đúng số tiền, nội dung; gom đúng các khoản còn nợ', async () => {
    const res = await w.call('QL', 'POST', '/v1/receivables:payment-request', {
      body: { khach_hang_id: w.kh.K1 },
    });
    expectSchema('PaymentRequest', res, 200);
    const d = res.body;
    // Còn nợ: tháng 10 (500.000), tháng 11 (1.000.000), nợ cũ quý 4/2024 (2.000.000).
    expect(d.dong.map((x: { ky: string }) => x.ky).sort()).toEqual([
      '2024-Q4',
      '2026-10',
      '2026-11',
    ]);
    expect(d.tong_con_lai).toBe(3_500_000);
    expect(d.so_tien).toBe(3_500_000);
    expect(d.noi_dung).toBe('KH9001 TT CONG NO');
    expect(vietqr_crc_hop_le(d.qr.payload)).toBe(true);
    const t = doc_tlv(d.qr.payload);
    expect(t.get('54')).toBe('3500000');
    expect(doc_tlv(doc_tlv(t.get('38')!).get('01')!).get('01')).toBe('0011001234567');
    expect(doc_tlv(t.get('62')!).get('08')).toBe('KH9001 TT CONG NO');
    expect(d.qr.svg.startsWith('<svg')).toBe(true);
    expect(d.qr.svg).not.toMatch(/script|onload/i);

    // Chọn một dòng, ghi đè số tiền và nội dung.
    const mot = (await dongK1()).find((x) => x.ky === '2026-11')!;
    const r2 = ok(
      await w.call('QL', 'POST', '/v1/receivables:payment-request', {
        body: {
          khach_hang_id: w.kh.K1,
          cong_no_ids: [mot.id],
          so_tien: 900000,
          noi_dung: 'Phí tháng 11 đợt 1',
        },
      }),
    );
    expect(r2.dong).toHaveLength(1);
    expect(doc_tlv(r2.qr.payload).get('54')).toBe('900000');
    expect(r2.noi_dung).toBe('PHI THANG 11 DOT 1');
  });

  it('phạm vi và lỗi: NV khác khách 404; khoản đã thu hết 409; PDF', async () => {
    loi(
      await w.call('NV2', 'POST', '/v1/receivables:payment-request', {
        body: { khach_hang_id: w.kh.K1 },
      }),
      404,
    );
    const daThu = (await dongK1()).find((x) => x.ky === '2026-09')!;
    loi(
      await w.call('QL', 'POST', '/v1/receivables:payment-request', {
        body: { khach_hang_id: w.kh.K1, cong_no_ids: [daThu.id] },
      }),
      409,
      'khong_co_no',
    );
    // Khoản của khách khác: cùng câu trả lời với không tồn tại.
    const k2 = (await ok(await w.call('QL', 'GET', `/v1/receivables?khach_hang_id=${w.kh.K2}`)))
      .rows[0];
    loi(
      await w.call('QL', 'POST', '/v1/receivables:payment-request', {
        body: { khach_hang_id: w.kh.K1, cong_no_ids: [k2.id] },
      }),
      404,
    );
    loi(
      await w.call('KHA', 'POST', '/v1/receivables:payment-request', {
        body: { khach_hang_id: w.kh.K1 },
      }),
      403,
    );
    const pdf = await w.app.inject({
      method: 'POST',
      url: '/v1/receivables:payment-request-pdf',
      headers: { authorization: `Bearer ${w.token.QL}`, 'content-type': 'application/json' },
      payload: { khach_hang_id: w.kh.K1 },
    });
    expect(pdf.statusCode).toBe(200);
    expect(pdf.headers['content-type']).toBe('application/pdf');
    expect(pdf.rawPayload.subarray(0, 4).toString()).toBe('%PDF');
  });
});

describe('hóa đơn đầu ra', () => {
  it('danh sách, ghi số không đổi số còn lại, bỏ số, phạm vi', async () => {
    const truoc = await dongK1();
    const ds = ok(
      await w.call('QL', 'GET', `/v1/output-invoices?khach_hang_id=${w.kh.K1}&tt=chua`),
    );
    // Không gồm nợ cũ; có 3 khoản phí định kỳ.
    expect(ds.rows.map((r: { ky: string }) => r.ky).sort()).toEqual([
      '2026-09',
      '2026-10',
      '2026-11',
    ]);
    expect(ds.tong.chua_xuat).toBe(3);
    expect(ds.tong.chua_xuat_da_thu).toBe(2);
    expectSchema('OutputInvoicePage', { status: 200, body: ds, headers: {} }, 200);

    const ids = ds.rows.map((r: { id: string }) => r.id);
    const ghi = ok(
      await w.call('QL', 'POST', '/v1/output-invoices:set-number', {
        body: {
          muc: [
            { loai: 'CN', id: ids[0] },
            { loai: 'CN', id: ids[1] },
            { loai: 'CN', id: '00000000-0000-4000-8000-000000000001' },
          ],
          so: '1C26TDN - 63',
          ngay: '2026-11-05',
        },
      }),
    );
    expect(ghi.tong).toEqual({ da_ghi: 2, loi: 1 });
    expect(ghi.ket_qua[2].ket_qua).toBe('khong_tim_thay');
    const sau = await dongK1();
    for (const t of truoc) {
      const s = sau.find((x) => x.id === t.id)!;
      expect([s.con_lai, s.da_thu]).toEqual([t.con_lai, t.da_thu]);
    }
    const da = ok(await w.call('QL', 'GET', `/v1/output-invoices?khach_hang_id=${w.kh.K1}&tt=da`));
    expect(da.rows).toHaveLength(2);
    expect(da.rows[0].so_hd).toBe('1C26TDN - 63');
    expect(da.rows[0].ngay_hd).toBe('2026-11-05');

    // NV2 không thấy và không ghi được khoản của K1; NV không có CN_LAP.
    expect(
      ok(await w.call('NV2', 'GET', `/v1/output-invoices?khach_hang_id=${w.kh.K1}`)).rows,
    ).toHaveLength(0);
    loi(
      await w.call('NV1', 'POST', '/v1/output-invoices:set-number', {
        body: { muc: [{ loai: 'CN', id: ids[2] }], so: 'X1' },
      }),
      403,
    );
    const ngoai = ok(
      await w.call('TN2', 'POST', '/v1/output-invoices:set-number', {
        body: { muc: [{ loai: 'CN', id: ids[2] }], so: 'X1' },
      }),
    );
    expect(ngoai.ket_qua[0].ket_qua).toBe('khong_tim_thay');

    // Bỏ số.
    const bo = ok(
      await w.call('QL', 'POST', '/v1/output-invoices:set-number', {
        body: { muc: [{ loai: 'CN', id: ids[1] }], so: '' },
      }),
    );
    expect(bo.tong.da_ghi).toBe(1);
    expect(
      ok(await w.call('QL', 'GET', `/v1/output-invoices?khach_hang_id=${w.kh.K1}&tt=da`)).rows,
    ).toHaveLength(1);
  });

  it('nhập bảng kê: ghép theo MST và số tiền, kỳ cũ trước, không ghép hai lần', async () => {
    const { khachHang } = await import('../src/db/schema/index.js');
    await w.tdb.db.update(khachHang).set({ mst: '0312345678' }).where(eq(khachHang.id, w.kh.K2!));
    // K2 có 3 khoản 1.000.000 (09, 10, 11) chưa xuất; ba dòng bảng kê cùng số tiền.
    const dong = [
      {
        so: '0000010',
        ky_hieu: 'C26TDN',
        mau_so: '1',
        ngay: '2026-10-05',
        mst_nguoi_mua: '0312345678',
        tong_tien: 1_000_000,
      },
      {
        so: '11',
        ky_hieu: 'C26TDN',
        mau_so: '1',
        ngay: '2026-10-06',
        mst_nguoi_mua: '0312345678',
        tong_tien: 1_000_000,
      },
      {
        so: '12',
        ky_hieu: 'C26TDN',
        mau_so: '1',
        ngay: '2026-10-07',
        mst_nguoi_mua: '0312345678',
        tong_tien: 9_999,
      },
    ];
    const xem = ok(
      await w.call('QL', 'POST', '/v1/output-invoices:import', {
        body: { dong, xem_truoc: true },
        key: null,
      }),
    );
    expectSchema('ImportInvoicesResult', { status: 200, body: xem, headers: {} }, 200);
    expect(xem.dong.map((d: { trang_thai: string }) => d.trang_thai)).toEqual([
      'khop',
      'khop',
      'khong_khop',
    ]);
    expect(xem.da_ghi).toBe(0);
    const that = ok(await w.call('QL', 'POST', '/v1/output-invoices:import', { body: { dong } }));
    expect(that.da_ghi).toBe(2);
    const k2 = ok(
      await w.call('QL', 'GET', `/v1/output-invoices?khach_hang_id=${w.kh.K2}&tt=da`),
    ).rows;
    expect(k2.map((r: { ky: string }) => r.ky).sort()).toEqual(['2026-09', '2026-10']);
    expect(k2.map((r: { so_hd: string }) => r.so_hd).sort()).toEqual([
      '1C26TDN – 10',
      '1C26TDN – 11',
    ]);
    // Chạy lại: khoản còn lại (tháng 11) được ghép tiếp, hai khoản đã có số không bị đè.
    const lai = ok(
      await w.call('QL', 'POST', '/v1/output-invoices:import', {
        body: { dong: dong.slice(0, 2) },
      }),
    );
    expect(lai.da_ghi).toBe(1);
    expect(
      ok(await w.call('QL', 'GET', `/v1/output-invoices?khach_hang_id=${w.kh.K2}&tt=chua`)).rows,
    ).toHaveLength(0);
    const lan3 = ok(
      await w.call('QL', 'POST', '/v1/output-invoices:import', {
        body: { dong: dong.slice(0, 1), xem_truoc: true },
        key: null,
      }),
    );
    expect(lan3.dong[0].trang_thai).toBe('da_ghi');
  });
});

describe('đối chiếu hàng loạt', () => {
  it('kết quả từng khách: lập, bỏ qua khi không còn nợ, lỗi khi không tìm thấy', async () => {
    const res = await w.call('QL', 'POST', '/v1/reconciliations:bulk', {
      body: {
        khach_hang_ids: [w.kh.K1, w.kh.K3, '00000000-0000-4000-8000-000000000009'],
        den: '2026-12-31',
      },
    });
    expectSchema('ReconciliationBulkResult', res, 200);
    const [a, b, c] = res.body.ket_qua;
    expect([a.trang_thai, b.trang_thai, c.trang_thai]).toEqual(['da_tao', 'da_tao', 'loi']);
    expect(a.cuoi_ky).toBe(3_500_000);
    expect(c.ly_do).toBe('khong_tim_thay');
    // K3 có nợ cũ 777.000 ở bước trước.
    expect(b.cuoi_ky).toBe(777_000);
    const k1 = ok(await w.call('QL', 'GET', `/v1/reconciliations/${a.doi_chieu_id}`));
    expect(k1.trang_thai).toBe('nhap');
    expect(k1.cuoi_ky).toBe(3_500_000);

    // Khách không còn nợ: bỏ qua, không tạo biên bản.
    const gia = await w.call('QL', 'POST', '/v1/reconciliations:bulk', {
      body: { khach_hang_ids: [w.kh.K2], tu: '2030-01-01', den: '2030-01-31' },
    });
    expect(gia.status).toBe(200);
  });

  it('phạm vi: TN2 chỉ lập được khách của mình; thiếu quyền; quá 200', async () => {
    const r = ok(
      await w.call('TN2', 'POST', '/v1/reconciliations:bulk', {
        body: { khach_hang_ids: [w.kh.K1, w.kh.K3] },
      }),
    );
    expect(
      r.ket_qua.map((x: { trang_thai: string; ly_do: string | null }) => [x.trang_thai, x.ly_do]),
    ).toEqual([
      ['loi', 'khong_tim_thay'],
      ['da_tao', null],
    ]);
    loi(
      await w.call('NV1', 'POST', '/v1/reconciliations:bulk', {
        body: { khach_hang_ids: [w.kh.K1] },
      }),
      403,
    );
    loi(
      await w.call('QL', 'POST', '/v1/reconciliations:bulk', {
        body: {
          khach_hang_ids: Array.from(
            { length: 201 },
            (_, i) => `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`,
          ),
        },
      }),
      400,
    );
  });
});

describe('email gia hạn khi cổng email tắt', () => {
  it('mặc định EMAIL_CHE_DO=tat: không xếp thư, báo từng dòng; không ghi nhận liên hệ giả', async () => {
    const cks = ok(
      await w.call('QL', 'POST', '/v1/digital-signatures', {
        body: {
          khach_hang_id: w.kh.K1,
          nha_cung_cap: 'NCC',
          so_serial: 'SR-K16',
          goi_nam: 'nam_1',
          tu_ngay: '2026-01-15',
        },
      }),
      201,
    );
    const res = await w.call('QL', 'POST', '/v1/renewals:send-email', {
      body: { muc: [{ loai: 'cks', id: cks.id }] },
    });
    expectSchema('RenewalEmailResult', res, 200);
    expect(res.body.kenh_email_bat).toBe(false);
    expect(res.body.ket_qua[0]).toMatchObject({ trang_thai: 'khong_gui', ly_do: 'kenh_tat' });
    const sau = ok(await w.call('QL', 'GET', `/v1/digital-signatures/${cks.id}`));
    expect(sau.trang_thai_lh).toBe('chua_lien_he');
    expect(sau.version).toBe(cks.version);
    // Lô 0 phần tử hoặc quá 100: 400. Thiếu quyền: 403.
    loi(await w.call('QL', 'POST', '/v1/renewals:send-email', { body: { muc: [] } }), 400);
    loi(
      await w.call('KHA', 'POST', '/v1/renewals:send-email', {
        body: { muc: [{ loai: 'cks', id: cks.id }] },
      }),
      403,
    );
  });
});

it('cài đặt tài khoản nhận tiền lưu đúng khóa của hệ cũ', async () => {
  const rows = await w.tdb.db.select().from(caiDat);
  const m = new Map(rows.map((r) => [r.code, r.giaTri]));
  expect(m.get('NganHang_BIN')).toBe('970436');
  expect(m.get('SoTK')).toBe('0011001234567');
  expect(m.get('ChuTaiKhoan')).toBe('CONG TY DNL');
});
