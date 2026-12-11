/**
 * Kiểm địa chỉ email chặt cho hàng rào gửi thư: không nhận tên hiển thị, `<>`, khoảng trắng, dấu nháy
 * kép hay `%` (dạng định tuyến cũ), để thư viện SMTP không thể hiểu một chuỗi thành địa chỉ khác với địa
 * chỉ đã kiểm.
 */
const DIA_CHI = /^[A-Za-z0-9._+'-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+$/;

export const la_dia_chi = (s: string): boolean => DIA_CHI.test(s);

/** Máy chủ SMTP trên chính máy này (Mailpit khi dev). */
const MAY_CHU_NOI_BO = new Set(['localhost', '127.0.0.1', '::1']);
export const la_may_chu_noi_bo = (host: string): boolean => MAY_CHU_NOI_BO.has(host.toLowerCase());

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

/**
 * `choPhep`: địa chỉ đầy đủ viết thường. Không có mục theo tên miền: một mục như `@gmail.com` sẽ cho mọi
 * khách dùng hộp thư công cộng đó nhận thư thật từ staging.
 */
export function duoc_phep(diaChi: string, choPhep: readonly string[]): boolean {
  return choPhep.includes(diaChi.toLowerCase());
}
