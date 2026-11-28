/** Kỳ dạng `YYYY-MM` (KE_HOACH mục 3.2). */
export type Ky = `${number}-${number}`;

const MAU_KY = /^\d{4}-(0[1-9]|1[0-2])$/;
const MAU_NGAY = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;

export function la_ky(gia_tri: string): gia_tri is Ky {
  return MAU_KY.test(gia_tri);
}

/**
 * Lấy kỳ từ ngày `yyyy-MM-dd`. Làm việc trên chuỗi để không lệch múi giờ.
 * Chỉ kiểm tra định dạng, không kiểm tra ngày có tồn tại trong lịch.
 */
export function ky_cua_ngay(ngay: string): Ky {
  if (!MAU_NGAY.test(ngay)) {
    throw new RangeError(`Ngày không đúng dạng yyyy-MM-dd: ${ngay}`);
  }
  return ngay.slice(0, 7) as Ky;
}

/** Ngày `yyyy-MM-dd` theo giờ `Asia/Ho_Chi_Minh` (UTC+7, không đổi giờ), như `Db.js:today_`. */
export function ngay_viet_nam(luc: Date = new Date()): string {
  return new Date(luc.getTime() + 7 * 3_600_000).toISOString().slice(0, 10);
}

/** Cộng (trừ) số ngày vào chuỗi `yyyy-MM-dd` (`Db.js:addDays_`). */
export function cong_ngay(ngay: string, so_ngay: number): string {
  const ms = Date.parse(`${ngay}T00:00:00Z`) + so_ngay * 86_400_000;
  return new Date(ms).toISOString().slice(0, 10);
}
