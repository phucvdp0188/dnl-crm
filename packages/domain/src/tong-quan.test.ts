import { describe, expect, it } from 'vitest';
import {
  DU_LIEU_PHUC_VU_TRONG,
  chuan_hoa_tim,
  de_xuat_hoan_thanh,
  doc_so_ngay_hoan_thanh,
  khach_thuoc_mang,
  khoang_ky,
  khop_tim,
  nhom_khach,
  phan_bo_doanh_thu,
  phan_tram_so_ky_truoc,
  phuc_vu_khach,
  tach_tu_khoa_tim,
  thang_cua_khoang,
  thang_cua_ky_doanh_thu,
} from './tong-quan.js';

const HOM_NAY = '2026-12-21'; // thứ Hai

describe('khoang_ky (Business.js:dash_range_)', () => {
  it('mặc định và kỳ lạ là tháng này; kỳ trước là tháng liền trước', () => {
    const k = khoang_ky(undefined, HOM_NAY);
    expect(k).toEqual({
      ky: 'm0',
      tu: '2026-12-01',
      den: '2026-12-31',
      truoc_tu: '2026-11-01',
      truoc_den: '2026-11-30',
    });
    expect(khoang_ky('xyz', HOM_NAY).ky).toBe('m0');
  });
  it('tháng trước qua đầu năm', () => {
    const k = khoang_ky('m1', '2026-01-15');
    expect([k.tu, k.den, k.truoc_tu, k.truoc_den]).toEqual([
      '2025-12-01',
      '2025-12-31',
      '2025-11-01',
      '2025-11-30',
    ]);
  });
  it('tuần bắt đầu thứ Hai; hôm nay là thứ Hai', () => {
    expect(khoang_ky('w0', HOM_NAY)).toMatchObject({
      tu: '2026-12-21',
      den: '2026-12-27',
      truoc_tu: '2026-12-14',
    });
    expect(khoang_ky('w1', HOM_NAY)).toMatchObject({ tu: '2026-12-14', den: '2026-12-20' });
    // Chủ nhật 2026-12-27 vẫn thuộc tuần bắt đầu 21
    expect(khoang_ky('w0', '2026-12-27').tu).toBe('2026-12-21');
  });
  it('hôm nay: kỳ trước là hôm qua', () => {
    expect(khoang_ky('d0', '2026-03-01')).toMatchObject({
      tu: '2026-03-01',
      truoc_tu: '2026-02-28',
    });
  });
  it('quý và năm', () => {
    expect(khoang_ky('q0', HOM_NAY)).toMatchObject({
      tu: '2026-10-01',
      den: '2026-12-31',
      truoc_tu: '2026-07-01',
      truoc_den: '2026-09-30',
    });
    expect(khoang_ky('q1', '2026-02-10')).toMatchObject({
      tu: '2025-10-01',
      den: '2025-12-31',
      truoc_tu: '2025-07-01',
    });
    expect(khoang_ky('y1', HOM_NAY)).toMatchObject({
      tu: '2025-01-01',
      den: '2025-12-31',
      truoc_tu: '2024-01-01',
    });
  });
  it('tùy chọn: cùng số ngày liền trước; đảo ngược thì đổi chỗ; thiếu thì mặc định', () => {
    expect(khoang_ky('tuy', HOM_NAY, '2026-12-10', '2026-12-14')).toMatchObject({
      tu: '2026-12-10',
      den: '2026-12-14',
      truoc_tu: '2026-12-05',
      truoc_den: '2026-12-09',
    });
    expect(khoang_ky('tuy', HOM_NAY, '2026-12-14', '2026-12-10')).toMatchObject({
      tu: '2026-12-10',
      den: '2026-12-14',
    });
    expect(khoang_ky('tuy', HOM_NAY)).toMatchObject({ tu: '2026-12-01', den: HOM_NAY });
  });
});

describe('phan_tram_so_ky_truoc', () => {
  it('kỳ trước bằng 0 → null, không NaN/Infinity', () => {
    expect(phan_tram_so_ky_truoc(100, 0)).toBeNull();
    expect(phan_tram_so_ky_truoc(0, 0)).toBeNull();
  });
  it('tăng giảm', () => {
    expect(phan_tram_so_ky_truoc(150, 100)).toBe(50);
    expect(phan_tram_so_ky_truoc(50, 100)).toBe(-50);
    expect(phan_tram_so_ky_truoc(0, 100)).toBe(-100);
  });
});

describe('doanh thu phí định kỳ', () => {
  it('các tháng của kỳ công nợ; năm đủ 12 tháng', () => {
    expect(thang_cua_ky_doanh_thu('2026-11')).toEqual(['2026-11']);
    expect(thang_cua_ky_doanh_thu('2026-Q4')).toEqual(['2026-10', '2026-11', '2026-12']);
    expect(thang_cua_ky_doanh_thu('2026')).toHaveLength(12);
    expect(thang_cua_ky_doanh_thu('abc')).toEqual([]);
  });
  it('các tháng khoảng chạm vào', () => {
    expect(thang_cua_khoang('2026-11-15', '2027-01-02')).toEqual(['2026-11', '2026-12', '2027-01']);
    expect(thang_cua_khoang('2026-12-21', '2026-12-21')).toEqual(['2026-12']);
  });
  it('phân bổ đều theo tháng, chưa làm tròn', () => {
    // quý 4 = 3.000.000 → mỗi tháng 1.000.000
    expect(phan_bo_doanh_thu(3_000_000, '2026-Q4', '2026-12-01', '2026-12-31')).toBe(1_000_000);
    expect(phan_bo_doanh_thu(3_000_000, '2026-Q4', '2026-11-01', '2026-12-31')).toBe(2_000_000);
    expect(phan_bo_doanh_thu(3_000_000, '2026-Q4', '2026-01-01', '2026-12-31')).toBe(3_000_000);
    expect(phan_bo_doanh_thu(1_000_000, '2026-11', '2026-12-01', '2026-12-31')).toBe(0);
    expect(phan_bo_doanh_thu(1000, '2026-Q1', '2026-01-01', '2026-01-31')).toBeCloseTo(333.333, 2);
  });
  it('kỳ ngắn hơn tháng vẫn tính cả tháng (giữ như hệ cũ)', () => {
    expect(phan_bo_doanh_thu(1_000_000, '2026-12', '2026-12-21', '2026-12-21')).toBe(1_000_000);
  });
});

describe('phục vụ, nhóm khách, đề xuất hoàn thành dịch vụ', () => {
  const vd = (p: Partial<typeof DU_LIEU_PHUC_VU_TRONG>) => ({ ...DU_LIEU_PHUC_VU_TRONG, ...p });
  it('doc_so_ngay_hoan_thanh', () => {
    expect(doc_so_ngay_hoan_thanh(undefined)).toBe(30);
    expect(doc_so_ngay_hoan_thanh('0')).toBe(0);
    expect(doc_so_ngay_hoan_thanh('365')).toBe(365);
    expect(doc_so_ngay_hoan_thanh('400')).toBe(30);
    expect(doc_so_ngay_hoan_thanh('abc')).toBe(30);
  });
  it('pháp lý: dự án mở, hoặc mới xong trong số ngày', () => {
    expect(phuc_vu_khach(vd({ da_mo_pl: 1 }), HOM_NAY, 30).phap_ly).toBe(true);
    expect(phuc_vu_khach(vd({ da_xong_pl: '2026-12-01' }), HOM_NAY, 30).phap_ly).toBe(true);
    expect(phuc_vu_khach(vd({ da_xong_pl: '2026-11-01' }), HOM_NAY, 30).phap_ly).toBe(false);
  });
  it('khac: định kỳ không phải kế toán, hoặc việc mở không phải pháp lý', () => {
    expect(phuc_vu_khach(vd({ dinh_ky_dang: true }), HOM_NAY, 30).khac).toBe(true);
    expect(phuc_vu_khach(vd({ dinh_ky_dang: true, ke_toan_dang: true }), HOM_NAY, 30).khac).toBe(
      false,
    );
    expect(phuc_vu_khach(vd({ da_mo: 2, da_mo_pl: 2 }), HOM_NAY, 30).khac).toBe(false);
  });
  it('khách thuộc mảng và nhóm', () => {
    const kt = phuc_vu_khach(vd({ ke_toan_dang: true, ke_toan_tung: true }), HOM_NAY, 30);
    expect(khach_thuoc_mang('ke_toan', kt, false)).toBe(true);
    expect(khach_thuoc_mang('phap_ly', kt, true)).toBe(false);
    expect(khach_thuoc_mang(null, kt, false)).toBe(true);
    const pl = phuc_vu_khach(vd({ da_tung_pl: true, da_tung: true }), HOM_NAY, 30);
    expect(khach_thuoc_mang('phap_ly', pl, false)).toBe(true);
    expect(nhom_khach('dang_hop_tac', null, kt)).toBe('dang_hop_tac');
    expect(nhom_khach('dang_hop_tac', 'phap_ly', pl)).toBe('hoan_thanh');
    expect(nhom_khach('tam_dung', 'phap_ly', pl)).toBe('tam_dung');
    expect(nhom_khach('ngung', null, kt)).toBe('thanh_ly');
    expect(nhom_khach('da_thanh_ly', null, kt)).toBe('thanh_ly');
    expect(nhom_khach('hoan_thanh_dich_vu', null, kt)).toBe('hoan_thanh');
  });
  it('đề xuất hoàn thành dịch vụ (kh_htdvDeXuat_)', () => {
    const xong = vd({
      da_tung: true,
      da_tung_pl: true,
      da_xong: '2026-11-01',
      da_xong_pl: '2026-11-01',
    });
    const r = de_xuat_hoan_thanh('dang_hop_tac', xong, HOM_NAY, 30);
    expect(r).toEqual({ du_dieu_kien: true, xong_ngay: '2026-11-01', loai: 'giay_phep' });
    // đúng ngày thứ 30: 2026-11-21 ≤ 2026-11-21
    expect(
      de_xuat_hoan_thanh('dang_hop_tac', vd({ don_xong: '2026-11-21' }), HOM_NAY, 30).du_dieu_kien,
    ).toBe(true);
    expect(
      de_xuat_hoan_thanh('dang_hop_tac', vd({ don_xong: '2026-11-22' }), HOM_NAY, 30).du_dieu_kien,
    ).toBe(false);
    // còn dịch vụ định kỳ, dự án mở, đơn mở, chưa từng xong, trạng thái khác
    expect(
      de_xuat_hoan_thanh('dang_hop_tac', { ...xong, dinh_ky_dang: true }, HOM_NAY, 30).du_dieu_kien,
    ).toBe(false);
    expect(
      de_xuat_hoan_thanh('dang_hop_tac', { ...xong, da_mo: 1 }, HOM_NAY, 30).du_dieu_kien,
    ).toBe(false);
    expect(
      de_xuat_hoan_thanh('dang_hop_tac', { ...xong, don_mo: 1 }, HOM_NAY, 30).du_dieu_kien,
    ).toBe(false);
    expect(de_xuat_hoan_thanh('dang_hop_tac', vd({}), HOM_NAY, 30).du_dieu_kien).toBe(false);
    expect(de_xuat_hoan_thanh('tam_dung', xong, HOM_NAY, 30).du_dieu_kien).toBe(false);
    expect(
      de_xuat_hoan_thanh('dang_hop_tac', vd({ don_xong: '2026-01-01' }), HOM_NAY, 30).loai,
    ).toBe('vu_viec_khac');
  });
});

describe('tìm kiếm (Ux.js:ux_norm_, ux_search_)', () => {
  it('bỏ dấu, đ → d', () => {
    expect(chuan_hoa_tim('  Công TY  Đạt  ')).toBe('cong ty dat');
    expect(chuan_hoa_tim(null)).toBe('');
  });
  it('mọi từ phải khớp, không phân biệt dấu', () => {
    const k = tach_tu_khoa_tim('dat cong');
    expect(khop_tim(k, 'Công ty TNHH Đạt Phát')).toBe(true);
    expect(khop_tim(k, 'Công ty Hòa Phát')).toBe(false);
  });
  it('số điện thoại cần ≥ 6 số', () => {
    expect(khop_tim(tach_tu_khoa_tim('0912 345'), 'khác', '0912345678')).toBe(true);
    expect(khop_tim(tach_tu_khoa_tim('09123'), 'khác', '0912345678')).toBe(false);
  });
});
