/** Tính toán thuần của trang tổng quan: số gọn, tỷ lệ cho biểu đồ. */

const MOT_SO = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 });

/** Số tiền rút gọn cho thẻ số và biểu đồ: `223,7 tr`, `1,2 tỷ`; dưới một triệu giữ nguyên đồng. */
export function tien_gon(v: number): string {
  const a = Math.abs(v);
  if (a >= 1e9) return `${MOT_SO.format(v / 1e9)} tỷ`;
  if (a >= 1e6) return `${MOT_SO.format(v / 1e6)} tr`;
  return `${MOT_SO.format(v)} ₫`;
}

export const phan_tram = (v: number, tong: number) =>
  tong > 0 ? Math.min(100, Math.max(0, (v / tong) * 100)) : 0;

export const GIAI_DOAN_DA_DONG: readonly string[] = ['thang', 'thua'];
