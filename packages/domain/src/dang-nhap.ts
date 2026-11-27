/**
 * Khóa tạm khi đăng nhập sai. Nguồn: `Auth.js:auth_lockWait_`, `LOGIN_MAX_FAIL = 5`.
 * Từ lần sai thứ `nguong`, mỗi lần sai thêm phải chờ gấp đôi: 1, 2, 4, 8, 15 phút (tối đa).
 * Hệ cũ chỉ đếm theo tên đăng nhập; hệ mới đếm thêm theo IP với ngưỡng cao hơn (ADR-004 bổ sung S2).
 */
export const SO_LAN_SAI_TOI_DA = 5;
export const THOI_GIAN_KHOA_TOI_DA_GIAY = 15 * 60;
/** Bộ đếm lần sai sống 6 giờ (`Auth.js:auth_login_`, `cache.put(..., 6 * 3600)`). */
export const THOI_GIAN_GIU_BO_DEM_GIAY = 6 * 3600;

/** Số giây phải chờ sau lần sai thứ `so_lan_sai`; 0 là chưa khóa. */
export function thoi_gian_khoa(so_lan_sai: number, nguong: number = SO_LAN_SAI_TOI_DA): number {
  if (!Number.isInteger(so_lan_sai) || so_lan_sai < nguong) return 0;
  return Math.min(THOI_GIAN_KHOA_TOI_DA_GIAY, 60 * 2 ** (so_lan_sai - nguong));
}

/** Mật khẩu mới tối thiểu 8 ký tự (`Auth.js:auth_changePassword_`); tối đa 256 để chặn băm chuỗi quá dài. */
export const DO_DAI_MAT_KHAU_TOI_THIEU = 8;
export const DO_DAI_MAT_KHAU_TOI_DA = 256;
