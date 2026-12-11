/**
 * Kiểm địa chỉ email chặt cho hàng rào gửi thư: không nhận tên hiển thị, `<>`, khoảng trắng hay dấu
 * nháy kép, để thư viện SMTP không thể hiểu một chuỗi thành địa chỉ khác với địa chỉ đã kiểm.
 */
const DIA_CHI = /^[A-Za-z0-9._%+'-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+$/;
const TEN_MIEN = /^@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+$/;

export const la_dia_chi = (s: string): boolean => DIA_CHI.test(s);

/** Mục của `EMAIL_CHO_PHEP`: một địa chỉ hoặc `@tên-miền`. */
export const la_muc_cho_phep = (s: string): boolean => la_dia_chi(s) || TEN_MIEN.test(s);

/**
 * Tách ô email của khách (có thể ghi nhiều địa chỉ cách nhau bằng `,` hoặc `;`).
 * Trả `null` khi trống hoặc có phần không phải địa chỉ: khi đó không gửi cho ai.
 */
export function tach_dia_chi(chuoi: string): string[] | null {
  const ds = chuoi
    .split(/[,;]/)
    .map((x) => x.trim())
    .filter(Boolean);
  return ds.length && ds.every(la_dia_chi) ? ds : null;
}

/** `choPhep`: mục viết thường (địa chỉ hoặc `@tên-miền`). Tên miền khớp đúng, không gồm tên miền con. */
export function duoc_phep(diaChi: string, choPhep: readonly string[]): boolean {
  const s = diaChi.toLowerCase();
  const mien = s.slice(s.lastIndexOf('@'));
  return choPhep.some((m) => m === s || m === mien);
}
