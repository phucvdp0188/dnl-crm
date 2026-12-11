/** Tính toán thuần của trang tổng quan: kỳ cho biểu đồ, số gọn, khối lượng theo nhân viên. */
import type { S } from '../../lib/kieu';

/** `so` tháng gần nhất tính cả tháng của `hom_nay` (`yyyy-MM-dd`), cũ trước, dạng `YYYY-MM`. */
export function cac_thang_gan_nhat(hom_nay: string, so = 6): string[] {
  const nam = Number(hom_nay.slice(0, 4));
  const thang = Number(hom_nay.slice(5, 7));
  return Array.from({ length: so }, (_, i) => {
    const t = nam * 12 + (thang - 1) - (so - 1 - i);
    return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}`;
  });
}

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

export interface KhoiLuong {
  id: string;
  ho_ten: string;
  xong: number;
  tong: number;
  qua_han: number;
}

/** Mỗi nhân viên một dòng (cộng mọi nhóm việc); người nhiều việc quá hạn đứng đầu. */
export function khoi_luong(dong: S['DongNhanVienBangViec'][]): KhoiLuong[] {
  const theo = new Map<string, KhoiLuong>();
  for (const d of dong) {
    const nhom = Object.values(d.nhom);
    theo.set(d.nhan_vien_id, {
      id: d.nhan_vien_id,
      ho_ten: d.ho_ten,
      xong: nhom.reduce((t, n) => t + n.xong, 0),
      tong: nhom.reduce((t, n) => t + n.tong, 0),
      qua_han: d.qua_han,
    });
  }
  return [...theo.values()]
    .filter((k) => k.tong > 0 || k.qua_han > 0)
    .sort((a, b) => b.qua_han - a.qua_han || b.tong - a.tong);
}

export const GIAI_DOAN_DA_DONG: readonly string[] = ['thang', 'thua'];
