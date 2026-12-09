import { describe, expect, it } from 'vitest';
import { ma_enum } from './enum-nghiep-vu.js';
import { ENUM_VIEC_DINH_KY, HANH_DONG_TRA_VE, phan_loai_hanh_dong } from './enum-viec-dinh-ky.js';

describe('enum việc định kỳ (ADR-008)', () => {
  it('mã trạng thái báo cáo ổn định', () => {
    expect(ENUM_VIEC_DINH_KY.TT_BC.ma).toEqual([
      'nhap',
      'cho_tn_duyet',
      'cho_gd_duyet',
      'cho_kh_duyet',
      'tra_ve',
      'da_duyet',
      'da_nop_cho_chap_nhan',
      'cho_ql_xac_nhan',
      'hoan_tat',
    ]);
    expect(ma_enum('CHE_DO_KT', 'TT 200 (cũ)')).toBe('tt_200');
    expect(ma_enum('CHU_KY_LICH', '6 tháng')).toBe('sau_thang');
  });

  it.each([
    ['Tạo phiếu', 'tao'],
    ['Tạo phiếu từ dự án DA0001', 'tao'],
    ['Gửi duyệt', 'gui_duyet'],
    ['Gửi lại sau bổ sung', 'gui_lai'],
    ['Gửi cho khách duyệt', 'gui_kh'],
    ['Gửi kết quả cho khách', 'gui_ket_qua'],
    ['Trưởng nhóm duyệt', 'duyet_tn'],
    ['Ban QL/GĐ duyệt', 'duyet_gd'],
    ['Trả về (cấp 2)', 'tra_ve'],
    ['Khách hàng duyệt', 'kh_duyet'],
    ['Khách yêu cầu chỉnh sửa', 'kh_yeu_cau_sua'],
    ['Nộp cơ quan (lần 2)', 'nop_cq'],
    ['Cơ quan chấp nhận', 'cq_chap_nhan'],
    ['Cơ quan KHÔNG chấp nhận', 'cq_tu_choi'],
    ['QL xác nhận nộp thành công', 'ql_xac_nhan'],
    ['QL xác nhận hoàn thành', 'ql_xac_nhan'],
    ['Quản lý xác nhận qua Bảng việc tháng', 'ql_xac_nhan_bang_viec'],
    ['Yêu cầu kiểm tra lại kết quả nộp', 'kiem_tra_lai'],
    ['Hoàn tất', 'hoan_tat'],
    ['Ghi nợ thuế từ tờ khai', 'ghi_no_thue'],
    ['Thêm 2 file vào bộ hồ sơ', 'khac'],
    ['Tải lên bản đã ký', 'khac'],
    ['', 'khac'],
  ])('phan_loai_hanh_dong("%s") = %s', (chuoi, ma) => {
    expect(phan_loai_hanh_dong(chuoi)).toBe(ma);
  });

  it('nhận chuỗi NFD; ba hành động trả về khớp regex KPI cũ', () => {
    expect(phan_loai_hanh_dong('Trả về'.normalize('NFD'))).toBe('tra_ve');
    expect(phan_loai_hanh_dong(null)).toBe('khac');
    const cu = /^(Trả về|Khách yêu cầu chỉnh sửa|Cơ quan KHÔNG chấp nhận)/;
    for (const m of ENUM_VIEC_DINH_KY.HANH_DONG_BC.ma) {
      const nhan = ENUM_VIEC_DINH_KY.HANH_DONG_BC.nhan_cua_ma[m]!;
      expect(HANH_DONG_TRA_VE.includes(m)).toBe(cu.test(nhan));
    }
  });
});
