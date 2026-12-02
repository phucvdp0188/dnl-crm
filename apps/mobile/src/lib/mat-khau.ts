/** Kiểm tra form phía máy; quy tắc gốc ở API (`auth_changePassword_`: tối thiểu 8 ký tự). */
export const MAT_KHAU_TOI_THIEU = 8;

export function kiemDangNhap(username: string, password: string): string | null {
  if (!username.trim()) return 'Nhập tên đăng nhập.';
  if (!password) return 'Nhập mật khẩu.';
  return null;
}

export function kiemDoiMatKhau(cu: string, moi: string, nhapLai: string): string | null {
  if (!cu) return 'Nhập mật khẩu hiện tại.';
  if (moi.length < MAT_KHAU_TOI_THIEU) {
    return `Mật khẩu mới tối thiểu ${MAT_KHAU_TOI_THIEU} ký tự.`;
  }
  if (moi === cu) return 'Mật khẩu mới phải khác mật khẩu hiện tại.';
  if (moi !== nhapLai) return 'Hai lần nhập mật khẩu mới chưa khớp.';
  return null;
}

/** Thông báo cho lỗi đăng nhập bị khóa tạm: nêu số phút phải chờ nếu API cho biết. */
export function thongBaoKhoa(thuLaiSau: number | undefined): string {
  if (!thuLaiSau) return 'Tài khoản đang bị khóa tạm do nhập sai nhiều lần. Vui lòng thử lại sau.';
  const phut = Math.ceil(thuLaiSau / 60);
  return `Tài khoản đang bị khóa tạm do nhập sai nhiều lần. Thử lại sau khoảng ${phut} phút.`;
}
