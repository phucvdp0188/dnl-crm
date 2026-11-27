import { describe, expect, it } from 'vitest';
import { AN_COT_GIA_NHAP, AN_COT_KHACH_HANG, ten_moi } from './an-cot.js';

describe('ten_moi', () => {
  it.each([
    ['KhachHang', 'khach_hang'],
    ['CH_DichVu', 'ch_dich_vu'],
    ['DoiChieuCN', 'doi_chieu_cn'],
    ['KH_Token', 'kh_token'],
    ['HHNCCDaXN', 'hhncc_da_xn'],
    ['TTHoaHongNCC', 'tt_hoa_hong_ncc'],
    ['HHNGT_GT_Tay', 'hhngt_gt_tay'],
    ['NguoiDuyetC1', 'nguoi_duyet_c1'],
    ['MaDT', 'ma_dt'],
    ['BaoGia_Dong', 'bao_gia_dong'],
  ])('%s → %s', (cu, moi) => {
    expect(ten_moi(cu)).toBe(moi);
  });
});

describe('bảng ẩn cột', () => {
  it('khách hàng không thấy cột nội bộ', () => {
    expect(AN_COT_KHACH_HANG['bao_gia']).toEqual(['kh_token', 'nguoi_lap']);
    expect(AN_COT_KHACH_HANG['khach_hang']).toContain('thu_muc_drive');
    expect(Object.keys(AN_COT_KHACH_HANG)).toHaveLength(7);
  });

  it('không có GIA_NHAP thì không thấy giá nhập', () => {
    expect(AN_COT_GIA_NHAP['don_hang']).toContain('loi_nhuan');
    expect(AN_COT_GIA_NHAP['chi_tiet_don']).toContain('don_gia_nhap');
    expect(AN_COT_GIA_NHAP['bao_gia_dong']).toEqual(['hhncc_muc']);
  });
});
