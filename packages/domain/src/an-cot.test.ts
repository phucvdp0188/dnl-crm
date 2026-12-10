import { describe, expect, it } from 'vitest';
import { AN_COT_GIA_NHAP, AN_COT_KHACH_HANG, ten_moi } from './an-cot.js';

describe('ten_moi', () => {
  it.each([
    ['KhachHang', 'khach_hang'],
    ['CH_DichVu', 'dich_vu'],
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
    expect(Object.keys(AN_COT_KHACH_HANG)).toHaveLength(8);
  });

  it('khách không thấy dữ liệu duyệt và chấm điểm trên công việc', () => {
    expect(AN_COT_KHACH_HANG['cong_viec']).toEqual(
      expect.arrayContaining([
        'ghi_chu',
        'mau_cong_viec_code',
        'mau_cong_viec_id',
        'nguoi_thuc_hien',
        'lich_su_duyet',
        'so_lan_tra_lai',
        'nguoi_duyet',
        'doi_chieu_tk',
      ]),
    );
  });

  it('không có GIA_NHAP thì không thấy giá nhập', () => {
    expect(AN_COT_GIA_NHAP['don_hang']).toContain('loi_nhuan');
    expect(AN_COT_GIA_NHAP['chi_tiet_don']).toContain('don_gia_nhap');
    expect(AN_COT_GIA_NHAP['bao_gia_dong']).toEqual(['hhncc_muc']);
  });
});
