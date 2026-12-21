import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { cong_ngay, ngay_viet_nam } from '@dnl/domain';
import {
  congNo,
  coHoi,
  dichVu,
  dichVuCoHan,
  donHang,
  hopDong,
  khachHang,
  traoDoi,
} from '../src/db/schema/index.js';
import { createCrmWorld, type CrmWorld, type Res } from './support/crm.js';

let w: CrmWorld;
const HOM_NAY = ngay_viet_nam();
const THANG = HOM_NAY.slice(0, 7);

const ok = (r: Res, status = 200) => {
  expect(r.status, JSON.stringify(r.body)).toBe(status);
  return r.body;
};
const tongQuan = (who: string, query = '') => w.call(who, 'GET', `/v1/overview${query}`);
const soDong = async (
  who: string,
  the: { duong_dan: string | null; query: Record<string, string> | null },
) => {
  const qs = new URLSearchParams({ ...(the.query ?? {}), limit: '200' }).toString();
  return (ok(await w.call(who, 'GET', `${the.duong_dan}?${qs}`)).rows as unknown[]).length;
};

beforeAll(async () => {
  w = await createCrmWorld();
  const db = w.tdb.db;
  await db.update(khachHang).set({ trangThai: 'dang_hop_tac' });
  await db.insert(dichVu).values([
    { code: 'G9001', maDv: 'KT01', nhomDv: 'ke_toan' },
    { code: 'G9002', maDv: 'PL01', nhomDv: 'phap_ly' },
  ]);
  const cn = (code: string, kh: string, maDv: string, tien: number, hanTt: string) =>
    db.insert(congNo).values({
      code,
      khachHangId: kh,
      nguon: 'nhap_tay',
      ky: THANG,
      loaiKy: 'thang',
      ngayDauKy: `${THANG}-01`,
      maDv,
      soTien: String(tien),
      tienVat: '0',
      tongTien: String(tien),
      trangThai: 'chua_thu',
      hanTt,
    });
  await cn('CNB0001', w.kh.K1!, 'KT01', 1_000_000, cong_ngay(HOM_NAY, -5)); // quá hạn, trên 0
  await cn('CNB0002', w.kh.K2!, 'PL01', 2_000_000, cong_ngay(HOM_NAY, -40));
  await cn('CNB0003', w.kh.K3!, 'KT01', 3_000_000, cong_ngay(HOM_NAY, 10));
  const hd = (code: string, kh: string, loai: string) =>
    db.insert(hopDong).values({ code, khachHangId: kh, loaiHd: loai, trangThai: 'sap_het_han' });
  await hd('HDB0001', w.kh.K1!, 'dich_vu_ke_toan');
  await hd('HDB0002', w.kh.K2!, 'dich_vu_phap_ly_dkkd');
  await hd('HDB0003', w.kh.K3!, 'dich_vu_ke_toan');
}, 120_000);
afterAll(async () => {
  await w.close();
});

describe('thẻ công nợ và hợp đồng khớp danh sách khi chọn NV hoặc mảng', () => {
  const bo = [
    '',
    `?nv=NV1`,
    `?nv=NV2`,
    '?mang=ke_toan',
    '?mang=phap_ly',
    '?nv=NV2&mang=phap_ly',
    '?nv=NV1&mang=phap_ly',
    '?khach_tt=tam_dung',
  ];
  it.each(bo)('QL %s: số thẻ = số dòng danh sách đích', async (q) => {
    const qs = q.replace(/NV\d/g, (m) => w.id[m]!);
    const t = ok(await tongQuan('QL', qs)).the;
    for (const k of ['cong_no_con_lai', 'cong_no_qua_han', 'hd_sap_het_han']) {
      expect(t[k].khop_danh_sach, `${qs} ${k}`).toBe(true);
      const dem = t[k].so_dong ?? t[k].so;
      expect(await soDong('QL', t[k]), `${qs} ${k}`).toBe(dem);
    }
  });

  it('giá trị cụ thể theo nv và mảng', async () => {
    const nv1 = ok(await tongQuan('QL', `?nv=${w.id.NV1}`)).the;
    expect(nv1.cong_no_con_lai.so_dong).toBe(1);
    expect(nv1.cong_no_con_lai.so).toBe(1_000_000);
    expect(nv1.cong_no_con_lai.query.nv).toBe(w.id.NV1);
    const pl = ok(await tongQuan('QL', '?mang=phap_ly')).the;
    expect(pl.cong_no_con_lai.so).toBe(2_000_000);
    expect(pl.hd_sap_het_han.so).toBe(1);
    expect(pl.cong_no_con_lai.query.mang).toBe('phap_ly');
    const kt = ok(await tongQuan('QL', '?mang=ke_toan')).the;
    expect(kt.cong_no_con_lai.so).toBe(4_000_000);
  });

  it('API danh sách: nv ngoài cây 403; nhân viên không vượt phạm vi', async () => {
    const r = await w.call('TN1', 'GET', `/v1/receivables?nv=${w.id.NV3}`);
    expect(r.status).toBe(403);
    expect((await w.call('TN1', 'GET', `/v1/contracts?nv=${w.id.NV3}`)).status).toBe(403);
    expect((await w.call('TN1', 'GET', `/v1/customers?nv=${w.id.NV3}`)).status).toBe(403);
    // NV1 chọn NV2 (cùng cây của TN1 nhưng không phải cây của NV1): 403
    expect((await w.call('NV1', 'GET', `/v1/receivables?nv=${w.id.NV2}`)).status).toBe(403);
    // TN1 chọn NV1: chỉ thấy dòng của K1; NV3 không thể lọt dù trùng bộ lọc
    const l = ok(await w.call('TN1', 'GET', `/v1/receivables?nv=${w.id.NV1}`));
    expect(l.rows).toHaveLength(1);
    const ng = ok(await w.call('TN1', 'GET', '/v1/receivables?mang=phap_ly'));
    expect(ng.rows.map((x: { code: string }) => x.code)).toEqual(['CNB0002']);
  });
});

describe('số khách theo tình trạng DN mở được danh sách khách', () => {
  it('nv, mảng và nhóm: số trên Tổng quan = số dòng', async () => {
    await w.tdb.db
      .update(khachHang)
      .set({ tinhTrang: 'tam_ngung_kinh_doanh' })
      .where(eq(khachHang.id, w.kh.K2!));
    const dem = async (who: string, query: string) => {
      const r = ok(await tongQuan(who, query)).khach_quan_ly;
      const u = new URLSearchParams(r.danh_sach.query);
      const kq: Record<string, number> = {};
      for (const [tt, so] of Object.entries(r.theo_tinh_trang as Record<string, number>)) {
        const p = new URLSearchParams(u);
        p.set('tinh_trang', tt);
        p.set('nhom_ql', 'dang_va_tam_dung');
        p.set('limit', '200');
        const l = ok(await w.call(who, 'GET', `/v1/customers?${p}`));
        kq[tt] = l.rows.length;
        expect(l.rows.length, `${query} ${tt}`).toBe(so);
      }
      return kq;
    };
    expect(await dem('QL', '')).toEqual({ dang_hoat_dong: 2, tam_ngung_kinh_doanh: 1 });
    await dem('QL', `?nv=${w.id.NV1}`);
    await dem('QL', '?mang=phap_ly');
    await dem('QL', '?mang=ke_toan');
    await dem('TN1', '');
  });

  it('dòng theo nhân viên mở đúng khách của dòng', async () => {
    const r = ok(await tongQuan('QL')).khach_quan_ly;
    for (const d of r.theo_nv as Array<{ tong: number; query: Record<string, string> }>) {
      const p = new URLSearchParams({ ...d.query, limit: '200' });
      const l = ok(await w.call('QL', 'GET', `/v1/customers?${p}`));
      expect(l.rows.length).toBe(d.tong);
    }
  });
});

describe('biểu đồ theo bộ lọc', () => {
  it('phí theo kỳ, tuổi nợ, cơ hội theo nv; thiếu quyền là null', async () => {
    const tat = ok(await tongQuan('QL')).bieu_do;
    expect(tat.phi_theo_ky).toHaveLength(6);
    expect(tat.phi_theo_ky.at(-1)).toMatchObject({ ky: THANG, phat_sinh: 6_000_000, da_thu: 0 });
    const tuoi = Object.fromEntries(
      tat.tuoi_no.map((x: { ma: string; con_lai: number }) => [x.ma, x.con_lai]),
    );
    expect(tuoi).toEqual({
      trong_han: 3_000_000,
      '1_30_ngay': 1_000_000,
      '31_60_ngay': 2_000_000,
      tren_60_ngay: 0,
    });
    const nv1 = ok(await tongQuan('QL', `?nv=${w.id.NV1}`)).bieu_do;
    expect(nv1.phi_theo_ky.at(-1).phat_sinh).toBe(1_000_000);
    expect(nv1.tuoi_no.find((x: { ma: string }) => x.ma === '1_30_ngay').con_lai).toBe(1_000_000);
    const pl = ok(await tongQuan('QL', '?mang=phap_ly')).bieu_do;
    expect(pl.phi_theo_ky.at(-1).phat_sinh).toBe(2_000_000);
    // nhân viên chỉ thấy khách của mình
    expect(ok(await tongQuan('NV3')).bieu_do.phi_theo_ky.at(-1).phat_sinh).toBe(3_000_000);
    // khớp biểu đồ với danh sách công nợ
    const l = ok(await w.call('QL', 'GET', `/v1/receivables?tu_thang=${THANG}&den_thang=${THANG}`));
    expect(l.tong.tong_tien).toBe(6_000_000);
  });

  it('cơ hội: lọc theo người phụ trách, ngoài phạm vi không lọt', async () => {
    const them = (code: string, nv: string, gd: string, gt: number) =>
      w.tdb.db
        .insert(coHoi)
        .values({ code, nguoiPhuTrach: nv, giaiDoan: gd, giaTriDuKien: String(gt) });
    await them('CHB0001', w.id.NV1!, 'moi', 100);
    await them('CHB0002', w.id.NV2!, 'moi', 200);
    await them('CHB0003', w.id.NV3!, 'moi', 400);
    const dem = (b: {
      co_hoi_theo_giai_doan: Array<{ giai_doan: string; so: number; gia_tri: number }>;
    }) => b.co_hoi_theo_giai_doan.find((x) => x.giai_doan === 'moi');
    expect(dem(ok(await tongQuan('QL')).bieu_do)).toMatchObject({ so: 3, gia_tri: 700 });
    expect(dem(ok(await tongQuan('QL', `?nv=${w.id.NV2}`)).bieu_do)).toMatchObject({
      so: 1,
      gia_tri: 200,
    });
    expect(dem(ok(await tongQuan('TN1')).bieu_do)).toMatchObject({ so: 2, gia_tri: 300 });
    expect(dem(ok(await tongQuan('NV1')).bieu_do)).toMatchObject({ so: 1, gia_tri: 100 });
  });
});

describe('khối bổ sung', () => {
  it('tin chưa đọc: đếm theo phạm vi, mở luồng là đã xem', async () => {
    const chen = (code: string, kh: string, ben: string) =>
      w.tdb.db.insert(traoDoi).values({
        code,
        khachHangId: kh,
        benGui: ben,
        kenh: 'zalo',
        noiDung: code,
        luc: new Date(),
      });
    await chen('TDB0001', w.kh.K1!, 'khach');
    await chen('TDB0002', w.kh.K1!, 'khach');
    await chen('TDB0003', w.kh.K1!, 'nhan_vien'); // tin công ty gửi: không đếm
    await chen('TDB0004', w.kh.K3!, 'khach');
    expect(ok(await tongQuan('QL')).the.tin_chua_doc.so).toBe(3);
    expect(ok(await tongQuan('NV1')).the.tin_chua_doc.so).toBe(2);
    expect(ok(await tongQuan('NV2')).the.tin_chua_doc.so).toBe(0);
    expect(ok(await tongQuan('QL', `?nv=${w.id.NV3}`)).the.tin_chua_doc.so).toBe(1);
    ok(await w.call('NV1', 'GET', `/v1/customers/${w.kh.K1}/conversations?limit=10`));
    expect(ok(await tongQuan('NV1')).the.tin_chua_doc.so).toBe(0);
    expect(ok(await tongQuan('QL')).the.tin_chua_doc.so).toBe(1);
    // trang sau (có cursor) không đánh dấu
    await chen('TDB0005', w.kh.K1!, 'khach');
    expect(ok(await tongQuan('NV1')).the.tin_chua_doc.so).toBe(1);
  });

  it('dịch vụ có hạn: sắp hết, hết hạn; bỏ đã gia hạn và ngừng; theo mảng và phạm vi', async () => {
    const dv = (code: string, kh: string, maDv: string, den: number, extra = {}) =>
      w.tdb.db.insert(dichVuCoHan).values({
        code,
        khachHangId: kh,
        maDv,
        tenDv: 'Tên miền',
        denNgay: cong_ngay(HOM_NAY, den),
        ...extra,
      });
    await dv('DVB0001', w.kh.K1!, 'KT01', 10);
    await dv('DVB0002', w.kh.K1!, 'KT01', 100); // ngoài mốc
    await dv('DVB0003', w.kh.K1!, 'KT01', -3);
    await dv('DVB0004', w.kh.K1!, 'KT01', 5, { trangThaiLh: 'da_gia_han' });
    await dv('DVB0005', w.kh.K1!, 'KT01', 5, { trangThai: 'ngung' });
    await dv('DVB0006', w.kh.K2!, 'PL01', 20);
    const t = ok(await tongQuan('QL')).the;
    expect(t.dich_vu_sap_het.so).toBe(2);
    expect(t.dich_vu_het_han.so).toBe(1);
    expect(ok(await tongQuan('NV1')).the.dich_vu_sap_het.so).toBe(1);
    expect(ok(await tongQuan('QL', '?mang=phap_ly')).the.dich_vu_sap_het.so).toBe(1);
    expect(ok(await tongQuan('QL', `?nv=${w.id.NV1}`)).the.dich_vu_sap_het.so).toBe(1);
    expect(ok(await tongQuan('NV3')).the.dich_vu_sap_het.so).toBe(0);
  });

  it('đơn pháp lý quá 3 ngày chưa mở dự án; mảng Kế toán không có', async () => {
    const db = w.tdb.db;
    const don = async (code: string, kh: string, ngay: string, tt = 'moi') => {
      const [d] = await db
        .insert(donHang)
        .values({ code, khachHangId: kh, ngayDangKy: ngay, trangThai: tt })
        .returning({ id: donHang.id });
      return d!.id;
    };
    const { chiTietDon } = await import('../src/db/schema/index.js');
    const dong = (code: string, don: string, maDv: string) =>
      db.insert(chiTietDon).values({ code, donHangId: don, maDv });
    const d1 = await don('DHB0001', w.kh.K2!, cong_ngay(HOM_NAY, -5));
    await dong('CTB0001', d1, 'PL01');
    const d2 = await don('DHB0002', w.kh.K2!, cong_ngay(HOM_NAY, -1)); // mới
    await dong('CTB0002', d2, 'PL01');
    const d3 = await don('DHB0003', w.kh.K2!, cong_ngay(HOM_NAY, -9), 'hoan_thanh');
    await dong('CTB0003', d3, 'PL01');
    const d4 = await don('DHB0004', w.kh.K1!, cong_ngay(HOM_NAY, -9)); // dòng kế toán
    await dong('CTB0004', d4, 'KT01');
    const t = ok(await tongQuan('QL')).the;
    expect(t.don_phap_ly_chua_du_an.so).toBe(1);
    expect(ok(await tongQuan('QL', `?nv=${w.id.NV1}`)).the.don_phap_ly_chua_du_an.so).toBe(0);
    expect(ok(await tongQuan('QL', '?mang=ke_toan')).the.don_phap_ly_chua_du_an).toBeUndefined();
    expect(ok(await tongQuan('NV3')).the.don_phap_ly_chua_du_an.so).toBe(0);
  });

  it('PMKT: khối có mặt với KH_XEM, không có với mảng Pháp lý', async () => {
    const ql = ok(await tongQuan('QL')).the;
    expect(ql.pmkt_tre.so).toBeGreaterThanOrEqual(0);
    expect(ql.pmkt_phan_mem).toBeDefined();
    expect(ok(await tongQuan('PL')).the.pmkt_tre).toBeUndefined();
    expect(ok(await tongQuan('QL', '?mang=phap_ly')).the.pmkt_tre).toBeUndefined();
  });
});
