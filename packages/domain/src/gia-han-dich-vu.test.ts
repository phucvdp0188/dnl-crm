import { describe, expect, it } from 'vitest';
import {
  can_tao_viec_nhac,
  CAU_HINH_GIA_HAN_MAC_DINH,
  doc_cau_hinh_gia_han,
  chuan_cks,
  cks_den_ngay,
  han_xu_ly_viec_nhac,
  ky_gia_han_cks,
  la_moc_nhac,
  nhom_han,
  so_nam_goi,
  thong_ke_nhac,
  tinh_trang_cks,
  trong_danh_sach_nhac,
} from './gia-han-dich-vu.js';

describe('cks_den_ngay (Assets.js:cks_end_)', () => {
  it('thêm n năm trừ một ngày', () => {
    expect(cks_den_ngay('2026-01-15', 'nam_1')).toBe('2027-01-14');
    expect(cks_den_ngay('2026-01-15', '3 năm')).toBe('2029-01-14');
    expect(cks_den_ngay('2024-03-01', 'nam_2')).toBe('2026-02-28');
  });
  it('29/02 sang năm không nhuận thành 01/03 rồi trừ một ngày như setFullYear', () => {
    expect(cks_den_ngay('2024-02-29', 'nam_1')).toBe('2025-02-28');
    expect(cks_den_ngay('2024-02-29', 'nam_4')).toBe('2028-02-28');
  });
  it('thiếu ngày hoặc gói thì null', () => {
    expect(cks_den_ngay(null, 'nam_1')).toBeNull();
    expect(cks_den_ngay('2026-01-15', null)).toBeNull();
    expect(so_nam_goi('')).toBe(0);
  });
});

describe('tinh_trang_cks (cks_view_)', () => {
  const hn = '2026-12-12';
  it('theo số ngày còn lại, ngưỡng 30', () => {
    expect(tinh_trang_cks('dang_dung', '2026-12-12', hn)).toBe('het_han');
    expect(tinh_trang_cks(null, '2026-12-11', hn)).toBe('het_han');
    expect(tinh_trang_cks(null, '2027-01-10', hn)).toBe('sap_het_han'); // còn 29
    expect(tinh_trang_cks(null, '2027-01-11', hn)).toBe('con_han'); // còn 30
  });
  it('ngừng, đã thay thế không cảnh báo; thiếu hạn thì null', () => {
    expect(tinh_trang_cks('da_thay_the', '2020-01-01', hn)).toBe('da_thay_the');
    expect(tinh_trang_cks('ngung_su_dung', '2020-01-01', hn)).toBe('ngung_su_dung');
    expect(tinh_trang_cks('dang_dung', null, hn)).toBeNull();
  });
});

describe('chuan_cks (cks_beforeSave_)', () => {
  const moi = { nha_cung_cap: 'VNPT', tu_ngay: '2026-01-15', goi_nam: 'nam_1', den_ngay: null };
  it('tự tính hạn khi tạo mới', () => {
    expect(chuan_cks(moi, null, undefined)).toEqual({ den_ngay: '2027-01-14' });
  });
  it('giữ hạn nhập tay', () => {
    expect(chuan_cks(moi, null, '2026-12-31')).toEqual({ den_ngay: '2026-12-31' });
  });
  it('đổi gói mà không nhập hạn thì tính lại', () => {
    const cu = { ...moi, den_ngay: '2027-01-14' };
    expect(chuan_cks({ ...cu, goi_nam: 'nam_2' }, cu, undefined)).toEqual({
      den_ngay: '2028-01-14',
    });
  });
  it('không đổi gốc thì giữ hạn cũ', () => {
    const cu = { ...moi, den_ngay: '2026-06-30' };
    expect(chuan_cks({ ...cu }, cu, undefined)).toEqual({ den_ngay: '2026-06-30' });
  });
  it('lỗi: thiếu nhà cung cấp, thiếu hạn, hạn trước ngày bắt đầu', () => {
    expect(chuan_cks({ ...moi, nha_cung_cap: null }, null, undefined)).toHaveProperty('loi');
    expect(
      chuan_cks({ nha_cung_cap: 'X', tu_ngay: null, goi_nam: null, den_ngay: null }, null, null),
    ).toEqual({ loi: 'Nhập ngày bắt đầu và gói (hoặc ngày hết hạn).' });
    expect(chuan_cks(moi, null, '2025-01-01')).toEqual({
      loi: 'Ngày hết hạn phải sau ngày bắt đầu.',
    });
  });
});

describe('ky_gia_han_cks (cks_renew_)', () => {
  it('chưa hết hạn: bắt đầu từ hạn cũ + 1', () => {
    expect(ky_gia_han_cks({ den_ngay: '2026-12-20', goi_nam: 'nam_1' }, {}, '2026-12-12')).toEqual({
      tu_ngay: '2026-12-21',
      den_ngay: '2027-12-20',
      goi_nam: 'nam_1',
    });
  });
  it('đã hết hạn: bắt đầu từ hôm nay; đổi gói', () => {
    expect(
      ky_gia_han_cks(
        { den_ngay: '2026-01-01', goi_nam: 'nam_1' },
        { goi_nam: 'nam_2' },
        '2026-12-12',
      ),
    ).toEqual({ tu_ngay: '2026-12-12', den_ngay: '2028-12-11', goi_nam: 'nam_2' });
  });
  it('lỗi khi hạn nhập không sau ngày bắt đầu', () => {
    expect(
      ky_gia_han_cks({ den_ngay: null, goi_nam: null }, { den_ngay: '2026-12-12' }, '2026-12-12'),
    ).toHaveProperty('loi');
  });
});

describe('danh sách nhắc (gh_list_, gh_moc_)', () => {
  it('nhóm hạn', () => {
    expect([-3, 0, 1, 7, 8, 15, 16, 30, 31, 60].map(nhom_han)).toEqual([
      'het',
      'het',
      'd7',
      'd7',
      'd15',
      'd15',
      'd30',
      'd30',
      'd60',
      'd60',
    ]);
    expect(la_moc_nhac(30)).toBe(true);
    expect(la_moc_nhac(29)).toBe(false);
  });
  const m = (con_lai: number, lh: string | null = null, loai: 'cks' | 'dv' = 'cks') => ({
    ref: 'x',
    loai,
    con_lai,
    trang_thai_lh: lh,
  });
  it('mặc định ≤ 60 ngày và ẩn hết hạn quá 60 ngày', () => {
    expect(trong_danh_sach_nhac(m(60), {})).toBe(true);
    expect(trong_danh_sach_nhac(m(61), {})).toBe(false);
    expect(trong_danh_sach_nhac(m(-60), {})).toBe(true);
    expect(trong_danh_sach_nhac(m(-61), {})).toBe(false);
  });
  it('lọc đã hết hạn: tới 365 ngày, bỏ mục chưa hết', () => {
    expect(trong_danh_sach_nhac(m(-200), { chi_het: true })).toBe(true);
    expect(trong_danh_sach_nhac(m(-366), { chi_het: true })).toBe(false);
    expect(trong_danh_sach_nhac(m(1), { chi_het: true })).toBe(false);
  });
  it('lọc trạng thái liên hệ, "chua", loại, bỏ hết hạn', () => {
    expect(trong_danh_sach_nhac(m(5, 'da_gia_han'), { trang_thai_lh: 'chua' })).toBe(false);
    expect(trong_danh_sach_nhac(m(5, null), { trang_thai_lh: 'chua' })).toBe(true);
    expect(trong_danh_sach_nhac(m(5, 'da_goi'), { trang_thai_lh: 'da_goi' })).toBe(true);
    expect(trong_danh_sach_nhac(m(5, 'da_goi'), { trang_thai_lh: 'khach_hen' })).toBe(false);
    expect(trong_danh_sach_nhac(m(5, null, 'dv'), { loai: 'cks' })).toBe(false);
    expect(trong_danh_sach_nhac(m(-1), { bo_het: true })).toBe(false);
  });
  it('thống kê', () => {
    expect(
      thong_ke_nhac([{ con_lai: -1 }, { con_lai: 3 }, { con_lai: 40 }, { con_lai: 0 }]),
    ).toEqual({
      het: 2,
      d7: 1,
      d15: 0,
      d30: 0,
      d60: 1,
    });
  });
});

describe('việc nhắc (cks_reminders_, gh_tasks_)', () => {
  const v = (
    con_lai: number,
    lh: string | null = null,
    kh: string | null = 'dang_hop_tac',
    loai: 'cks' | 'dv' = 'dv',
  ) => ({
    loai,
    con_lai,
    trang_thai_lh: lh,
    khach_trang_thai: kh,
  });
  it('chỉ trong khoảng (−60, 30)', () => {
    expect(can_tao_viec_nhac(v(29))).toBe(true);
    expect(can_tao_viec_nhac(v(30))).toBe(false);
    expect(can_tao_viec_nhac(v(-60))).toBe(true);
    expect(can_tao_viec_nhac(v(-61))).toBe(false);
  });
  it('bỏ khi khách ngừng hoặc đã xử lý xong', () => {
    expect(can_tao_viec_nhac(v(5, null, 'ngung'))).toBe(false);
    expect(can_tao_viec_nhac(v(5, null, 'da_thanh_ly'))).toBe(false);
    expect(can_tao_viec_nhac(v(5, 'da_gia_han'))).toBe(false);
    expect(can_tao_viec_nhac(v(5, 'khong_gia_han'))).toBe(false);
    expect(can_tao_viec_nhac(v(5, 'da_goi'))).toBe(true);
  });
  it('chữ ký số không xét `da_gia_han` (cks_reminders_), vẫn bỏ `khong_gia_han`', () => {
    expect(can_tao_viec_nhac(v(5, 'da_gia_han', null, 'cks'))).toBe(true);
    expect(can_tao_viec_nhac(v(5, 'khong_gia_han', null, 'cks'))).toBe(false);
  });
  it('hạn xử lý', () => {
    expect(han_xu_ly_viec_nhac('2026-12-20', '2026-12-12')).toBe('2026-12-17');
    expect(han_xu_ly_viec_nhac('2026-12-01', '2026-12-12')).toBe('2026-12-12');
  });
});

describe('cài đặt nhắc gia hạn (S26)', () => {
  const tu_den = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
  const viec = (con_lai: number) => ({
    loai: 'cks' as const,
    con_lai,
    trang_thai_lh: null,
    khach_trang_thai: null,
  });

  it('golden: mặc định đúng như trước khi có cài đặt (tạo việc −60..29; mốc 60, 30, 15, 7, 0)', () => {
    for (const cauHinh of [CAU_HINH_GIA_HAN_MAC_DINH, doc_cau_hinh_gia_han('', '')]) {
      const ngay = tu_den(-400, 400);
      expect(ngay.filter((n) => can_tao_viec_nhac(viec(n), cauHinh.nguong_tao_viec))).toEqual(
        tu_den(-60, 29),
      );
      expect(ngay.filter((n) => la_moc_nhac(n, cauHinh.moc_nhac))).toEqual([0, 7, 15, 30, 60]);
    }
    expect(tu_den(-400, 400).filter((n) => can_tao_viec_nhac(viec(n)))).toEqual(tu_den(-60, 29));
  });

  it('đọc chuỗi hệ cũ: bỏ phần tử sai, bỏ trùng, sắp giảm dần', () => {
    expect(doc_cau_hinh_gia_han(' 0, 90,45 ,45,x,-5,400,2.5,', '45')).toEqual({
      moc_nhac: [90, 45, 0],
      nguong_tao_viec: 45,
    });
  });

  it.each(['', '0', '-1', '366', 'abc', '12.5'])('ngưỡng sai "%s" → 30', (v) => {
    expect(doc_cau_hinh_gia_han('x,,400', v)).toEqual(CAU_HINH_GIA_HAN_MAC_DINH);
  });
});
