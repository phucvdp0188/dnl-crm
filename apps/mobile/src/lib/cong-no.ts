/** Logic thuần cho phần Công nợ trong màn khách (chỉ đọc). Nhãn tuổi nợ khớp `TuoiNo` của API (theo `han_tt`). */
export const NHAN_TUOI_NO: Record<string, string> = {
  trong_han: 'Trong hạn',
  '1_30_ngay': 'Quá hạn 1–30 ngày',
  '31_60_ngay': 'Quá hạn 31–60 ngày',
  tren_60_ngay: 'Quá hạn trên 60 ngày',
};

export function nhanTuoiNo(ma: string | null | undefined): string {
  return ma ? (NHAN_TUOI_NO[ma] ?? ma) : '—';
}

/** Mức tô màu của nhãn tuổi nợ. */
export function mauTuoiNo(ma: string | null | undefined): 'ok' | 'warn' | 'bad' {
  if (ma === 'tren_60_ngay' || ma === '31_60_ngay') return 'bad';
  if (ma === '1_30_ngay') return 'warn';
  return 'ok';
}

/** Chuỗi nói rõ khi chỉ hiển thị một phần danh sách. */
export function chuHienThi(da_tai: number, tong: number): string {
  return da_tai >= tong ? `${tong} dòng còn nợ` : `Đang hiển thị ${da_tai} / ${tong} dòng còn nợ`;
}

/** Quyền xem công nợ: không có thì ẩn hẳn phần này và không gọi API. */
export function coQuyenCongNo(permissions: readonly string[]): boolean {
  return permissions.includes('CN_XEM');
}
