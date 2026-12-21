/**
 * S7-CN lát c: công nợ, hóa đơn tháng, bậc thang, job lập phí (điều kiện nghiệm thu
 * `docs/s07-cn-ke-hoach.md` mục 3: lập phí chạy hai lần không đổi gì, thu đồng thời không vượt,
 * phạm vi 404/403 như S4a, tính lại sau sửa hóa đơn tháng). Dữ liệu giả.
 */
import { randomUUID } from 'node:crypto';
import { and, eq, isNull, sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  bacThang,
  caiDat,
  congNo,
  dichVu,
  khachHang,
  khDichVu,
  phanBoThanhToan,
  rolePermissions,
  roles,
  thanhToan,
} from '../src/db/schema/index.js';
import { AuditService } from '../src/audit/audit.service.js';
import { defineSystemActor } from '../src/auth/system-actor.js';
import { lapPhiThang } from '../src/cong-no/lap-phi.js';
import { chayHangNgay } from '../src/jobs/daily.js';
import { napDanhMuc } from './support/ban-hang.js';
import { createCrmWorld, type CrmWorld, type Res } from './support/crm.js';
import { expectSchema } from './support/openapi.js';

let w: CrmWorld;
const KY = '2026-10';
const dv: Record<string, string> = {};

const ok = (r: Res, status = 200) => {
  expect(r.status, JSON.stringify(r.body)).toBe(status);
  return r.body;
};

beforeAll(async () => {
  w = await createCrmWorld();
  await napDanhMuc(w);
  const db = w.tdb.db;
  await db.insert(dichVu).values([
    {
      code: 'G0010',
      maDv: 'KT02',
      tenDv: 'Kế toán theo số hóa đơn',
      nhomDv: 'ke_toan',
      cachTinhPhi: 'bac_thang',
      chuKyThu: 'thang',
    },
    {
      code: 'G0011',
      maDv: 'KT03',
      tenDv: 'Báo cáo năm',
      nhomDv: 'ke_toan',
      cachTinhPhi: 'co_dinh',
      donGia: '3000000',
      chuKyThu: 'nam',
    },
  ]);
  // KT02: bậc "không có hóa đơn" 300k; 1–50: 800k; từ 51: 1.000.000 + 100k mỗi 50 hóa đơn.
  await db.insert(bacThang).values([
    { code: 'BT9001', maDv: 'KT02', tuSoHd: 0, denSoHd: 0, chiKhiKhongHd: true, mucPhi: '300000' },
    { code: 'BT9002', maDv: 'KT02', tuSoHd: 1, denSoHd: 50, mucPhi: '800000' },
    {
      code: 'BT9003',
      maDv: 'KT02',
      tuSoHd: 51,
      denSoHd: null,
      mucPhi: '1000000',
      moiThemHd: 50,
      phiThem: '100000',
    },
  ]);
  // K1: VAT 8%, NV pháp lý là PL (để kiểm lọc mảng nghiệp vụ).
  await db
    .update(khachHang)
    .set({ thueVat: 'vat_8', nvPhapLy: w.id.PL })
    .where(eq(khachHang.id, w.kh.K1!));
  const them = async (ten: string, khachHangId: string, maDv: string, tuNgay = '2026-01-01') => {
    const [r] = await db
      .insert(khDichVu)
      .values({
        code: `DVK9${Object.keys(dv).length}`,
        khachHangId,
        maDv,
        trangThai: 'dang_dung',
        tuNgay,
      }) // prettier-ignore
      .returning({ id: khDichVu.id });
    dv[ten] = r!.id;
  };
  await them('K1_KT01', w.kh.K1!, 'KT01');
  await them('K1_KT02', w.kh.K1!, 'KT02');
  await them('K1_PL01', w.kh.K1!, 'PL01', '2026-10-05');
  await them('K2_KT01', w.kh.K2!, 'KT01');
  await them('K3_KT01', w.kh.K3!, 'KT01');
});
afterAll(async () => {
  await w.close();
});

const dongCua = async (khDichVuId: string, ky = KY) => {
  const [r] = await w.tdb.db
    .select()
    .from(congNo)
    .where(and(eq(congNo.khDichVuId, khDichVuId), eq(congNo.ky, ky), isNull(congNo.deletedAt)));
  return r!;
};
const demCongNo = async () => (await w.tdb.db.select().from(congNo)).length;

describe('lập phí tháng', () => {
  it('xem trước chỉ tính, không ghi', async () => {
    const res = await w.call('QL', 'POST', '/v1/receivables:generate', {
      body: { ky: KY, xem_truoc: true },
      key: null,
    });
    expectSchema('ReceivableGenerateResult', res, 200);
    const r = res.body;
    expect(r.xem_truoc).toBe(true);
    expect(r.so_dong).toBe(5);
    expect(r.dong.every((d: { id: string | null }) => d.id === null)).toBe(true);
    expect(await demCongNo()).toBe(0);
  });

  it('NV không có CN_LAP: 403; TN lập cho khách ngoài phạm vi: 403', async () => {
    expect((await w.call('NV1', 'POST', '/v1/receivables:generate', { body: { ky: KY } })).status).toBe(403); // prettier-ignore
    const r = await w.call('TN1', 'POST', '/v1/receivables:generate', {
      body: { ky: KY, khach_hang_id: w.kh.K3 },
    });
    expect(r.status).toBe(403);
    expect(r.body.code).toBe('out_of_scope');
  });

  it('lập thật: đúng số tiền, đóng dịch vụ 1 lần; chạy lần hai không đổi gì', async () => {
    const r1 = await w.call('QL', 'POST', '/v1/receivables:generate', { body: { ky: KY } });
    expectSchema('ReceivableGenerateResult', r1, 200);
    expect(r1.body.so_dong).toBe(5);

    const k1 = await dongCua(dv.K1_KT01!);
    // Giá riêng K1 1.500.000, VAT 8%.
    expect(k1).toMatchObject({ nguon: 'phi_dinh_ky', soTien: '1500000', tongTien: '1620000', trangThai: 'chua_thu' }); // prettier-ignore
    expect((await dongCua(dv.K1_KT02!)).trangThai).toBe('cho_so_lieu');
    const [pl] = await w.tdb.db.select().from(khDichVu).where(eq(khDichVu.id, dv.K1_PL01!));
    expect(pl).toMatchObject({ trangThai: 'ket_thuc', denNgay: '2026-10-31' });

    const truoc = await demCongNo();
    const r2 = ok(await w.call('QL', 'POST', '/v1/receivables:generate', { body: { ky: KY } }));
    expect(r2.so_dong).toBe(0);
    expect(await demCongNo()).toBe(truoc);
    // Tháng sau: dịch vụ 1 lần không lập lại.
    const r3 = ok(
      await w.call('QL', 'POST', '/v1/receivables:generate', {
        body: { ky: '2026-11', xem_truoc: true },
        key: null,
      }),
    );
    expect(r3.dong.map((d: { ma_dv: string }) => d.ma_dv).sort()).toEqual(['KT01', 'KT01', 'KT01', 'KT02']); // prettier-ignore
  });
});

describe('đọc và phạm vi', () => {
  it('danh sách: đúng hợp đồng, NV chỉ thấy khách của mình, có tổng', async () => {
    const r = await w.call('NV1', 'GET', '/v1/receivables');
    expectSchema('ReceivablePage', r, 200);
    expect(new Set(r.body.rows.map((x: { khach_hang_id: string }) => x.khach_hang_id))).toEqual(
      new Set([w.kh.K1]),
    );
    expect(r.body.tong.so_dong).toBe(3);
    const ql = ok(await w.call('QL', 'GET', `/v1/receivables?ky=${KY}`));
    expect(ql.tong.so_dong).toBe(5);
  });

  it('lọc trạng thái, tuổi nợ, còn nợ', async () => {
    const r = ok(await w.call('QL', 'GET', '/v1/receivables?trang_thai=cho_so_lieu'));
    expect(r.rows.map((x: { ma_dv: string }) => x.ma_dv)).toEqual(['KT02']);
    const tat = ok(await w.call('QL', 'GET', '/v1/receivables'));
    for (const row of tat.rows as { id: string; tuoi_no: string }[]) {
      const loc = ok(await w.call('QL', 'GET', `/v1/receivables?tuoi_no=${row.tuoi_no}`));
      expect(loc.rows.map((x: { id: string }) => x.id)).toContain(row.id);
    }
    expect((await w.call('QL', 'GET', '/v1/receivables?tuoi_no=x')).status).toBe(400);
  });

  it('chi tiết ngoài phạm vi: 404; khách hàng (cổng khách chưa mở): 403', async () => {
    const k3 = await dongCua(dv.K3_KT01!);
    expect((await w.call('NV1', 'GET', `/v1/receivables/${k3.id}`)).status).toBe(404);
    const r = await w.call('TN2', 'GET', `/v1/receivables/${k3.id}`);
    expectSchema('ReceivableDetail', r, 200);
    expect(r.headers.etag).toBe(`"${k3.version}"`);
    expect((await w.call('KHA', 'GET', '/v1/receivables')).status).toBe(403);
  });

  it('mảng nghiệp vụ: NV pháp lý của K1 chỉ thấy dòng dịch vụ pháp lý', async () => {
    const r = ok(await w.call('PL', 'GET', '/v1/receivables'));
    expect(r.rows.map((x: { ma_dv: string }) => x.ma_dv)).toEqual(['PL01']);
    const kt = await dongCua(dv.K1_KT01!);
    expect((await w.call('PL', 'GET', `/v1/receivables/${kt.id}`)).status).toBe(404);
  });
});

describe('ghi nhận thu', () => {
  it('hai phiếu đồng thời cho cùng dòng không thu vượt số còn lại', async () => {
    const row = await dongCua(dv.K1_KT01!);
    const body = { khach_hang_id: w.kh.K1, cong_no_ids: [row.id] };
    const [a, b] = await Promise.all([
      w.call('NV1', 'POST', '/v1/receivable-payments', { body }),
      w.call('TN1', 'POST', '/v1/receivable-payments', { body }),
    ]);
    const statuses = [a.status, b.status].sort();
    expect(statuses).toEqual([201, 400]);
    const thanhCong = a.status === 201 ? a : b;
    expectSchema('ReceivablePaymentResult', thanhCong, 201);
    expect((a.status === 400 ? a : b).body.code).toBe('da_thu_du');

    const sau = await dongCua(dv.K1_KT01!);
    expect(sau).toMatchObject({ daThu: '1620000', conLai: '0', trangThai: 'da_thu' });
    const pb = await w.tdb.db
      .select()
      .from(phanBoThanhToan)
      .where(eq(phanBoThanhToan.congNoId, row.id));
    expect(pb.reduce((s, p) => s + Number(p.soTien), 0)).toBe(1_620_000);

    const ct = ok(await w.call('NV1', 'GET', `/v1/receivables/${row.id}`));
    expect(ct.phan_bo).toHaveLength(1);
    expect(ct.phan_bo[0]).toMatchObject({ so_tien: 1_620_000, code: thanhCong.body.phieu.code });
  });

  it('thu một phần, vượt số còn lại bị từ chối, gửi lại cùng key không tạo phiếu thứ hai', async () => {
    const row = await dongCua(dv.K2_KT01!);
    const key = randomUUID();
    const body = { khach_hang_id: w.kh.K2, cong_no_ids: [row.id], so_tien: 500_000 };
    const r1 = ok(await w.call('NV2', 'POST', '/v1/receivable-payments', { body, key }), 201);
    const r2 = await w.call('NV2', 'POST', '/v1/receivable-payments', { body, key });
    expect(r2.status).toBe(201);
    expect(r2.headers['idempotency-replayed']).toBe('true');
    expect(r2.body.phieu.id).toBe(r1.phieu.id);
    expect(r1.cong_no[0]).toMatchObject({ da_thu: 500_000, con_lai: 1_500_000, trang_thai: 'thu_mot_phan' }); // prettier-ignore
    const phieu = await w.tdb.db.select().from(thanhToan).where(eq(thanhToan.khachHangId, w.kh.K2!)); // prettier-ignore
    expect(phieu).toHaveLength(1);

    const vuot = await w.call('NV2', 'POST', '/v1/receivable-payments', {
      body: { ...body, so_tien: 2_000_000 },
    });
    expect(vuot.status).toBe(400);
    expect(vuot.body.code).toBe('vuot_so_con_lai');
  });

  it('dòng lưu trữ: 409', async () => {
    const k3 = await dongCua(dv.K3_KT01!);
    const luu = (v: boolean) =>
      w.tdb.db.update(congNo).set({ luuTru: v }).where(eq(congNo.id, k3.id));
    await luu(true);
    const r = await w.call('QL', 'POST', '/v1/receivable-payments', {
      body: { khach_hang_id: w.kh.K3, cong_no_ids: [k3.id] },
    });
    await luu(false);
    expect(r.status).toBe(409);
    expect(r.body.code).toBe('cong_no_luu_tru');
  });

  it('dòng chờ số liệu, khách ngoài phạm vi, dòng của khách khác', async () => {
    const cho = await dongCua(dv.K1_KT02!);
    const r = await w.call('NV1', 'POST', '/v1/receivable-payments', {
      body: { khach_hang_id: w.kh.K1, cong_no_ids: [cho.id] },
    });
    expect(r.body.code).toBe('cho_so_lieu');
    const k3 = await dongCua(dv.K3_KT01!);
    const ngoai = await w.call('NV1', 'POST', '/v1/receivable-payments', {
      body: { khach_hang_id: w.kh.K3, cong_no_ids: [k3.id] },
    });
    expect(ngoai.status).toBe(403);
    const anDong = await w.call('NV1', 'POST', '/v1/receivable-payments', {
      body: { khach_hang_id: w.kh.K1, cong_no_ids: [k3.id] },
    });
    expect(anDong.status).toBe(404);
    const khac = await w.call('QL', 'POST', '/v1/receivable-payments', {
      body: { khach_hang_id: w.kh.K1, cong_no_ids: [k3.id] },
    });
    expect(khac.status).toBe(400);
    expect(khac.body.code).toBe('khac_khach_hang');
  });
});

describe('giảm trừ (CN_GIAMTRU)', () => {
  it('Quản lý không có quyền; Admin giảm trừ có If-Match', async () => {
    const row = await dongCua(dv.K2_KT01!);
    const url = `/v1/receivables/${row.id}:adjust`;
    const body = { loai: 'xoa_no', so_tien: 300_000, ly_do: 'Khách khó khăn, đồng ý giảm' };
    expect((await w.call('QL', 'POST', url, { body, version: row.version })).status).toBe(403);
    expect((await w.call('AD', 'POST', url, { body })).status).toBe(428);
    expect((await w.call('AD', 'POST', url, { body, version: row.version + 9 })).status).toBe(409); // prettier-ignore
    const ngan = await w.call('AD', 'POST', url, { body: { ...body, ly_do: 'abc' }, version: row.version }); // prettier-ignore
    expect(ngan.body.code).toBe('thieu_ly_do_giam_tru');
    const r = await w.call('AD', 'POST', url, { body, version: row.version });
    expectSchema('ReceivableDetail', r, 200);
    expect(r.body).toMatchObject({ giam_tru: 300_000, loai_giam_tru: 'xoa_no', con_lai: 1_200_000, giam_tru_boi: w.id.AD }); // prettier-ignore
    const qua = await w.call('AD', 'POST', url, { body: { ...body, so_tien: 1_600_000 }, version: r.body.version }); // prettier-ignore
    expect(qua.body.code).toBe('giam_tru_ngoai_khoang');
  });
});

describe('hóa đơn tháng → tính lại', () => {
  let hdt: { id: string; version: number };

  it('nhập số hóa đơn: dòng bậc thang chờ số liệu được tính ngay', async () => {
    const r = await w.call('NV1', 'POST', '/v1/monthly-invoices', {
      body: { khach_hang_id: w.kh.K1, ky: KY, so_hd_dau_vao: 10, so_hd_dau_ra: 5 },
    });
    expectSchema('MonthlyInvoiceResult', r, 201);
    hdt = r.body.hoa_don_thang;
    const doi = r.body.tinh_lai.dong.find((d: { thay_doi: boolean }) => d.thay_doi);
    expect(doi.cu.trang_thai).toBe('cho_so_lieu');
    expect(doi.moi).toMatchObject({ so_luong_hd: 15, so_tien: 800_000, tong_tien: 864_000, trang_thai: 'chua_thu' }); // prettier-ignore
    expect(await dongCua(dv.K1_KT02!)).toMatchObject({ soTien: '800000', trangThai: 'chua_thu' });
    // Dòng đã thu đủ không bị tính lại.
    expect((await dongCua(dv.K1_KT01!)).trangThai).toBe('da_thu');
  });

  it('trùng khách + tháng: 409; ngoài phạm vi: 403', async () => {
    const r = await w.call('NV1', 'POST', '/v1/monthly-invoices', {
      body: { khach_hang_id: w.kh.K1, ky: KY, so_hd_dau_vao: 1 },
    });
    expect(r.status).toBe(409);
    const ngoai = await w.call('NV1', 'POST', '/v1/monthly-invoices', {
      body: { khach_hang_id: w.kh.K3, ky: KY, so_hd_dau_vao: 1 },
    });
    expect(ngoai.status).toBe(403);
  });

  it('sửa số hóa đơn sang bậc vượt mức rồi xóa: công nợ theo kịp', async () => {
    const r = await w.call('NV1', 'PATCH', `/v1/monthly-invoices/${hdt.id}`, {
      body: { so_hd_dau_vao: 40, so_hd_dau_ra: 20 },
      version: hdt.version,
    });
    expectSchema('MonthlyInvoiceResult', r, 200);
    expect(await dongCua(dv.K1_KT02!)).toMatchObject({ soLuongHd: 60, soTien: '1100000', tongTien: '1188000' }); // prettier-ignore
    const ds = ok(await w.call('NV1', 'GET', `/v1/monthly-invoices?khach_hang_id=${w.kh.K1}`));
    expect(ds.rows).toHaveLength(1);
    const xoa = await w.call('NV1', 'DELETE', `/v1/monthly-invoices/${hdt.id}`, {
      version: r.body.hoa_don_thang.version,
    });
    expectSchema('MonthlyInvoiceResult', xoa, 200);
    expect((await dongCua(dv.K1_KT02!)).trangThai).toBe('cho_so_lieu');
  });

  it('"không phát sinh": bậc không có hóa đơn', async () => {
    const r = ok(
      await w.call('NV1', 'POST', '/v1/monthly-invoices', {
        body: { khach_hang_id: w.kh.K1, ky: KY, khong_phat_sinh: true },
      }),
      201,
    );
    expect(r.hoa_don_thang).toMatchObject({ so_hd_dau_vao: 0, so_hd_dau_ra: 0, khong_phat_sinh: true }); // prettier-ignore
    expect(await dongCua(dv.K1_KT02!)).toMatchObject({ soTien: '300000', trangThai: 'chua_thu' });
  });
});

describe('tính lại theo lệnh', () => {
  it('xem trước cũ/mới không ghi; áp dụng thì ghi', async () => {
    await w.tdb.db
      .update(khDichVu)
      .set({ mucPhiRieng: '2500000' })
      .where(eq(khDichVu.id, dv.K3_KT01!));
    const body = { khach_hang_id: w.kh.K3, ky: KY };
    expect((await w.call('NV3', 'POST', '/v1/receivables:recalculate', { body })).status).toBe(403); // prettier-ignore
    const xt = await w.call('TN2', 'POST', '/v1/receivables:recalculate', {
      body: { ...body, xem_truoc: true },
      key: null,
    });
    expectSchema('RecalculateResult', xt, 200);
    expect(xt.body.so_dong_doi).toBe(1);
    expect(xt.body.dong[0].cu.so_tien).toBe(2_000_000);
    expect(xt.body.dong[0].moi.so_tien).toBe(2_500_000);
    expect((await dongCua(dv.K3_KT01!)).soTien).toBe('2000000');

    ok(await w.call('TN2', 'POST', '/v1/receivables:recalculate', { body }));
    expect(await dongCua(dv.K3_KT01!)).toMatchObject({ soTien: '2500000', conLai: '2500000' });
    expect((await w.call('TN1', 'POST', '/v1/receivables:recalculate', { body })).status).toBe(403); // prettier-ignore
  });
});

describe('bậc thang (CAIDAT)', () => {
  const url = '/v1/fee-tiers/KT02';

  it('đọc với CN_XEM; Quản lý không sửa được', async () => {
    const r = ok(await w.call('NV1', 'GET', '/v1/fee-tiers?ma_dv=KT02'));
    expect(r.rows).toHaveLength(3);
    expect((await w.call('QL', 'PUT', url, { body: { bac: [] } })).status).toBe(403);
  });

  it('lưu cấu hình lỗi: 422 (Q2 lỗ hổng, chồng lấn; Q5 thu theo năm)', async () => {
    const lo = await w.call('AD', 'PUT', url, {
      body: {
        bac: [
          { tu_so_hd: 0, den_so_hd: 10, muc_phi: 500_000 },
          { tu_so_hd: 20, den_so_hd: null, muc_phi: 900_000 },
        ],
      },
    });
    expect(lo.status).toBe(422);
    expect(lo.body.code).toBe('cau_hinh_bac_thang_loi');
    expect(lo.body.detail).toContain('khoảng trống');
    const nam = await w.call('AD', 'PUT', '/v1/fee-tiers/KT03', {
      body: { bac: [{ tu_so_hd: 0, den_so_hd: null, muc_phi: 1 }] },
    });
    expect(nam.status).toBe(422);
    expect(nam.body.detail).toContain('theo tháng, quý');
  });

  it('lưu hợp lệ thay cả nhóm', async () => {
    const r = await w.call('AD', 'PUT', url, {
      body: {
        bac: [
          { tu_so_hd: 0, den_so_hd: 20, muc_phi: 600_000 },
          { tu_so_hd: 21, den_so_hd: null, muc_phi: 900_000, moi_them_hd: 10, phi_them: 50_000 },
        ],
      },
    });
    expectSchema('FeeTierGroup', r, 200);
    const ds = ok(await w.call('AD', 'GET', '/v1/fee-tiers?ma_dv=KT02'));
    expect(ds.rows.map((x: { muc_phi: number }) => x.muc_phi)).toEqual([600_000, 900_000]);
  });
});

describe('job hằng ngày: bước lap_cong_no (Q11)', () => {
  it('tắt mặc định; bật thì lập tháng trước, chạy lại không đổi gì', async () => {
    const truoc = await demCongNo();
    const tat = await chayHangNgay(w.tdb.db);
    expect(tat).toMatchObject({ lap_cong_no_bat: false, cong_no_da_lap: 0 });
    expect(await demCongNo()).toBe(truoc);

    await w.tdb.db.insert(caiDat).values({ code: 'CD9', ten: 'LapPhiTuDong', giaTri: 'true' });
    const lan1 = await chayHangNgay(w.tdb.db, '2026-12-09');
    expect(lan1.lap_cong_no_bat).toBe(true);
    expect(lan1.cong_no_da_lap).toBeGreaterThan(0);
    const thang11 = await w.tdb.db.select().from(congNo).where(eq(congNo.ky, '2026-11'));
    expect(thang11.every((c) => c.createdBy === null)).toBe(true);
    const lan2 = await chayHangNgay(w.tdb.db, '2026-12-09');
    expect(lan2.cong_no_da_lap).toBe(0);
  });
});

describe('job: lỗi ở bước lap_cong_no không làm hỏng job', () => {
  it('bắt lỗi, không lập dòng nào, vẫn dọn push', async () => {
    // Trigger tạm chặn mọi insert vào fin.cong_no: giả lỗi Postgres khi lập phí.
    await w.tdb.db.execute(sql`create function test_chan_cn() returns trigger language plpgsql
      as $$ begin raise exception 'chan'; end $$`);
    await w.tdb.db.execute(sql`create trigger test_chan_cn before insert on fin.cong_no
      for each row execute function test_chan_cn()`);
    try {
      const kq = await chayHangNgay(w.tdb.db, '2027-01-09');
      expect(kq).toMatchObject({ lap_cong_no_bat: true, lap_cong_no_loi: true, cong_no_da_lap: 0 });
      expect(kq.push_token_het_han).toBe(0);
      expect(await w.tdb.db.select().from(congNo).where(eq(congNo.ky, '2026-12'))).toHaveLength(0);
    } finally {
      await w.tdb.db.execute(sql`drop trigger test_chan_cn on fin.cong_no`);
      await w.tdb.db.execute(sql`drop function test_chan_cn()`);
    }
  });
});

describe('mảng nghiệp vụ khi ghi (ADR-007 mục 6)', () => {
  const KY11 = '2026-11';
  let hdt: { id: string; version: number };

  it('NV pháp lý không lưu được hóa đơn tháng (403); NV kế toán lưu', async () => {
    const pl = await w.call('PL', 'POST', '/v1/monthly-invoices', {
      body: { khach_hang_id: w.kh.K1, ky: KY11, so_hd_dau_vao: 10 },
    });
    expect(pl.status, JSON.stringify(pl.body)).toBe(403);
    expect((await dongCua(dv.K1_KT02!, KY11)).trangThai).toBe('cho_so_lieu');
    const r = await w.call('NV1', 'POST', '/v1/monthly-invoices', {
      body: { khach_hang_id: w.kh.K1, ky: KY11, so_hd_dau_vao: 10 },
    });
    expectSchema('MonthlyInvoiceResult', r, 201);
    hdt = r.body.hoa_don_thang;
  });

  it('NV pháp lý lập phí, tính lại: chỉ dịch vụ thuộc mảng của mình', async () => {
    const grant = async (them: boolean) => {
      const [nv] = await w.tdb.db.select().from(roles).where(eq(roles.code, 'NV'));
      if (them)
        await w.tdb.db.insert(rolePermissions).values({ roleId: nv!.id, permissionCode: 'CN_LAP' }); // prettier-ignore
      else
        await w.tdb.db
          .delete(rolePermissions)
          .where(
            and(eq(rolePermissions.roleId, nv!.id), eq(rolePermissions.permissionCode, 'CN_LAP')),
          );
    };
    await grant(true);
    try {
      const lap = ok(
        await w.call('PL', 'POST', '/v1/receivables:generate', {
          body: { ky: '2026-12', khach_hang_id: w.kh.K1, xem_truoc: true },
          key: null,
        }),
      );
      expect(lap.dong).toEqual([]);
      const tl = ok(
        await w.call('PL', 'POST', '/v1/receivables:recalculate', {
          body: { khach_hang_id: w.kh.K1, ky: KY11 },
        }),
      );
      expect(tl.dong).toEqual([]);
      // Dòng kế toán (do NV kế toán lưu hóa đơn) không bị mảng Pháp lý đụng tới.
      expect(await dongCua(dv.K1_KT02!, KY11)).toMatchObject({ soLuongHd: 10, trangThai: 'chua_thu' }); // prettier-ignore
    } finally {
      await grant(false);
    }
  });

  it('người không có CN_XEM lưu hóa đơn: vẫn tính lại, tinh_lai = null', async () => {
    const [nv] = await w.tdb.db.select().from(roles).where(eq(roles.code, 'NV'));
    const dieuKien = and(eq(rolePermissions.roleId, nv!.id), eq(rolePermissions.permissionCode, 'CN_XEM')); // prettier-ignore
    const cu = await w.tdb.db.select().from(rolePermissions).where(dieuKien);
    await w.tdb.db.delete(rolePermissions).where(dieuKien);
    try {
      const r = await w.call('NV1', 'PATCH', `/v1/monthly-invoices/${hdt.id}`, {
        body: { so_hd_dau_vao: 12 },
        version: hdt.version,
      });
      expectSchema('MonthlyInvoiceResult', r, 200);
      expect(r.body.tinh_lai).toBeNull();
    } finally {
      await w.tdb.db.insert(rolePermissions).values(cu);
    }
    // NV1 không giới hạn mảng nên dòng kế toán đã được tính lại (bậc 0–20: 600.000 + VAT 8%).
    expect(await dongCua(dv.K1_KT02!, KY11)).toMatchObject({ soLuongHd: 12, soTien: '600000', trangThai: 'chua_thu' }); // prettier-ignore
  });
});

describe('khóa chung cong_no.lap', () => {
  it('hóa đơn tháng lưu trong lúc đang lập phí: chờ lập xong rồi tính lại dòng mới', async () => {
    const audit = new AuditService(w.tdb.db);
    const he = defineSystemActor('test-lap', ['CN_LAP']);
    let luu: Promise<Res> | undefined;
    let xong = false;
    await w.tdb.db.transaction(async (tx) => {
      const kq = await lapPhiThang(tx, audit, he, {
        thang: '2026-08',
        khachIds: [w.kh.K1!],
        xemTruoc: false,
      });
      expect(kq.dong.find((d) => d.ma_dv === 'KT02')?.trang_thai).toBe('cho_so_lieu');
      luu = w
        .call('NV1', 'POST', '/v1/monthly-invoices', {
          body: { khach_hang_id: w.kh.K1, ky: '2026-08', so_hd_dau_vao: 5 },
        })
        .finally(() => {
          xong = true;
        });
      await new Promise((r) => setTimeout(r, 500));
      // Lệnh lưu hóa đơn phải đang chờ khóa của lần lập phí.
      expect(xong).toBe(false);
    });
    const r = await luu!;
    expect(r.status, JSON.stringify(r.body)).toBe(201);
    expect(await dongCua(dv.K1_KT02!, '2026-08')).toMatchObject({ soLuongHd: 5, soTien: '600000', trangThai: 'chua_thu' }); // prettier-ignore
  });
});

// Để cuối file: thêm dịch vụ vào thế giới dùng chung.
describe('bậc thang thu theo năm (S23)', () => {
  it('không tính được thì diễn giải nói rõ, không ghi "chờ số liệu"', async () => {
    const db = w.tdb.db;
    await db.insert(dichVu).values({
      code: 'G0012',
      maDv: 'KT04',
      tenDv: 'Bậc thang năm',
      nhomDv: 'ke_toan',
      cachTinhPhi: 'bac_thang',
      chuKyThu: 'nam',
    });
    await db.insert(khDichVu).values({
      code: 'DVK999',
      khachHangId: w.kh.K1!,
      maDv: 'KT04',
      trangThai: 'dang_dung',
      tuNgay: '2026-01-01',
    });
    const r = ok(
      await w.call('AD', 'POST', '/v1/receivables:generate', {
        body: { ky: '2026-12', khach_hang_id: w.kh.K1, xem_truoc: true },
        key: null,
      }),
    );
    const d = r.dong.find((x: { ma_dv: string }) => x.ma_dv === 'KT04');
    expect(d).toMatchObject({ ky: '2026', trang_thai: 'cho_so_lieu', tong_tien: 0 });
    expect(d.dien_giai).toContain('không tính được: bậc thang chỉ tính theo tháng / quý');
    expect(d.dien_giai).not.toContain('chờ số liệu');
  });
});
