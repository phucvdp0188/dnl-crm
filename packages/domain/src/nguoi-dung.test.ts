/** Golden test theo `Api.js:user_save_`, `Api.js:api_resetPassword_`. */
import { describe, expect, it } from 'vitest';
import { MA_TRAN_MAC_DINH } from './phan-quyen.js';
import {
  cot_phu_trach_bi_cam,
  kiem_con_admin,
  kiem_doi_mang,
  kiem_khong_tu_thao_tac,
  kiem_tai_khoan_admin,
  kiem_ten_dang_nhap,
  kiem_tu_doi_vai_tro,
  kiem_khong_vuot_quyen,
  kiem_trong_mang,
  kiem_vong_quan_ly,
  mang_theo_vai_tro,
} from './nguoi-dung.js';

describe('quản lý người dùng', () => {
  it('tên đăng nhập: trim, chữ thường, đúng mẫu', () => {
    expect(kiem_ten_dang_nhap('  Lan.Nguyen_1 ')).toBe('lan.nguyen_1');
    for (const sai of ['ab', 'có dấu', 'a b c', 'x'.repeat(65), '']) {
      expect(() => kiem_ten_dang_nhap(sai), sai).toThrow(/Tên đăng nhập/);
    }
  });

  it('chỉ Admin đụng tới tài khoản Admin', () => {
    expect(() => kiem_tai_khoan_admin('AD', 'AD', 'AD')).not.toThrow();
    expect(() => kiem_tai_khoan_admin('QL', 'NV', 'TN')).not.toThrow();
    expect(() => kiem_tai_khoan_admin('QL', null, 'AD')).toThrow(/Chỉ Admin tạo/);
    expect(() => kiem_tai_khoan_admin('QL', 'NV', 'AD')).toThrow(/Chỉ Admin tạo/);
    expect(() => kiem_tai_khoan_admin('QL', 'AD')).toThrow(/trên tài khoản Admin/);
  });

  it('không phải Admin thì không tự đổi vai trò', () => {
    expect(() => kiem_tu_doi_vai_tro('QL', true, 'QL', 'TN')).toThrow(/Không tự đổi vai trò/);
    expect(() => kiem_tu_doi_vai_tro('QL', true, 'QL', 'QL')).not.toThrow();
    expect(() => kiem_tu_doi_vai_tro('QL', false, 'NV', 'TN')).not.toThrow();
    expect(() => kiem_tu_doi_vai_tro('AD', true, 'AD', 'QL')).not.toThrow();
  });

  it('không tự khóa, không tự đặt lại mật khẩu', () => {
    expect(() => kiem_khong_tu_thao_tac(true, 'khoa')).toThrow(/Không tự khóa/);
    expect(() => kiem_khong_tu_thao_tac(true, 'dat_lai')).toThrow(/Đổi mật khẩu/);
    expect(() => kiem_khong_tu_thao_tac(false, 'khoa')).not.toThrow();
  });

  it('còn ít nhất một Admin', () => {
    expect(() => kiem_con_admin(0)).toThrow(/ít nhất 1/);
    expect(() => kiem_con_admin(1)).not.toThrow();
  });

  it('Admin luôn mảng Tất cả', () => {
    expect(mang_theo_vai_tro('AD', 'ke_toan')).toBe('tat_ca');
    expect(mang_theo_vai_tro('NV', 'ke_toan')).toBe('ke_toan');
  });

  it('đổi mảng: còn phụ trách khách ở mảng kia thì chặn', () => {
    expect(cot_phu_trach_bi_cam('tat_ca', 'ke_toan')).toBe('nv_phap_ly');
    expect(cot_phu_trach_bi_cam('ke_toan', 'phap_ly')).toBe('nv_phu_trach');
    expect(cot_phu_trach_bi_cam('ke_toan', 'ke_toan')).toBeNull();
    expect(cot_phu_trach_bi_cam('ke_toan', 'tat_ca')).toBeNull();
    expect(() => kiem_doi_mang('Lan', 'nv_phap_ly', 2, 'KH0001')).toThrow(
      'Lan đang là NV pháp lý của 2 khách (VD KH0001). Chuyển giao khách trước khi đổi mảng.',
    );
    expect(() => kiem_doi_mang('Lan', 'nv_phap_ly', 0, null)).not.toThrow();
  });

  it('quản lý trực tiếp không tạo vòng', () => {
    expect(() => kiem_vong_quan_ly('a', ['a'])).toThrow(/cấp dưới/);
    expect(() => kiem_vong_quan_ly('a', ['c', 'b', 'a'])).toThrow(/cấp dưới/);
    expect(() => kiem_vong_quan_ly('a', ['b', 'c'])).not.toThrow();
  });

  it('không thao tác trên vai trò có quyền mình không có (ma trận mặc định)', () => {
    const { TN, QL, NV, AD } = MA_TRAN_MAC_DINH;
    expect(() => kiem_khong_vuot_quyen(TN, QL, 'Quản lý')).toThrow(/GIA_NHAP/);
    expect(() => kiem_khong_vuot_quyen(TN, NV, 'Nhân viên')).not.toThrow();
    expect(() => kiem_khong_vuot_quyen(QL, QL, 'Quản lý')).not.toThrow();
    expect(() => kiem_khong_vuot_quyen(QL, AD, 'Admin')).toThrow(/ND_QL/);
    for (const v of Object.values(MA_TRAN_MAC_DINH)) {
      expect(() => kiem_khong_vuot_quyen(AD, v, 'x')).not.toThrow();
    }
  });

  it('người chỉ có một mảng thì không ra ngoài mảng', () => {
    // Cùng mảng: được.
    expect(() => kiem_trong_mang('QL', 'ke_toan', 'ke_toan', 'ke_toan')).not.toThrow();
    expect(() => kiem_trong_mang('QL', 'ke_toan', null, 'ke_toan')).not.toThrow();
    expect(() => kiem_trong_mang('QL', 'ke_toan', 'ke_toan')).not.toThrow();
    // Tài khoản đích ở mảng khác hoặc tat_ca: chặn.
    expect(() => kiem_trong_mang('QL', 'ke_toan', 'phap_ly')).toThrow(/cùng mảng/);
    expect(() => kiem_trong_mang('QL', 'ke_toan', 'tat_ca')).toThrow(/cùng mảng/);
    // Đưa sang mảng khác hay tat_ca (kể cả tự mở rộng mảng của mình): chặn.
    expect(() => kiem_trong_mang('QL', 'ke_toan', 'ke_toan', 'tat_ca')).toThrow(/cùng mảng/);
    expect(() => kiem_trong_mang('QL', 'ke_toan', null, 'phap_ly')).toThrow(/cùng mảng/);
    // Mảng tat_ca và Admin: không giới hạn.
    expect(() => kiem_trong_mang('QL', 'tat_ca', 'phap_ly', 'ke_toan')).not.toThrow();
    expect(() => kiem_trong_mang('AD', 'ke_toan', 'phap_ly', 'tat_ca')).not.toThrow();
  });
});
