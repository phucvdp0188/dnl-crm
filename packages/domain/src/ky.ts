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
