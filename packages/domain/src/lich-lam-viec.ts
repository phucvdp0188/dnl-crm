/**
 * Ngày làm việc, viết lại `Db.js:nextWorkday_`, `Sales.js:addMonths_`, `Docs.js:tg_work_`, `tg_end_`.
 * Cuối tuần là thứ Bảy, Chủ nhật; ngày lễ lấy từ `sys.danh_muc` nhóm `NgayLe`. Không có ngày làm bù.
 * Ngày là chuỗi `yyyy-MM-dd`.
 */
import { cong_ngay } from './ky.js';

export type DonViThoiGian = 'ngay_lam_viec' | 'ngay' | 'thang';

/** Giá trị ngày lễ trong danh mục cũ: `yyyy-MM-dd` hoặc `dd/MM/yyyy`; khác thì bỏ qua. */
export function doc_ngay_le(gia_tri: readonly string[]): ReadonlySet<string> {
  const out = new Set<string>();
  for (const v of gia_tri) {
    const iso = /^\s*(\d{4}-\d{2}-\d{2})/.exec(v);
    const vn = /^\s*(\d{1,2})\/(\d{1,2})\/(\d{4})\s*$/.exec(v);
    if (iso) out.add(iso[1]!);
    else if (vn) out.add(`${vn[3]}-${vn[2]!.padStart(2, '0')}-${vn[1]!.padStart(2, '0')}`);
  }
  return out;
}

export function la_ngay_lam_viec(ngay: string, ngay_le: ReadonlySet<string>): boolean {
  const thu = new Date(`${ngay}T00:00:00Z`).getUTCDay();
  return thu !== 0 && thu !== 6 && !ngay_le.has(ngay);
}

/** `nextWorkday_`: chính ngày đó nếu là ngày làm việc, không thì ngày kế tiếp (tối đa 30 bước). */
export function ngay_lam_viec_ke_tiep(ngay: string, ngay_le: ReadonlySet<string>): string {
  let d = ngay;
  for (let i = 0; i < 30 && !la_ngay_lam_viec(d, ngay_le); i++) d = cong_ngay(d, 1);
  return d;
}

/** `addMonths_`: cộng tháng, ngày vượt cuối tháng thì lấy ngày cuối tháng. */
export function cong_thang(ngay: string, so_thang: number): string {
  const [y, m, d] = ngay.split('-').map(Number) as [number, number, number];
  const dau = new Date(Date.UTC(y, m - 1 + so_thang, 1));
  const cuoi = new Date(Date.UTC(dau.getUTCFullYear(), dau.getUTCMonth() + 1, 0)).getUTCDate();
  dau.setUTCDate(Math.min(d, cuoi));
  return dau.toISOString().slice(0, 10);
}

/** `tg_end_`: ngày xong khi bắt đầu từ `bat_dau` (tính cả ngày đó). */
export function ngay_hoan_thanh_du_kien(
  bat_dau: string,
  so: number,
  don_vi: DonViThoiGian,
  ngay_le: ReadonlySet<string>,
): string {
  const n = Math.max(1, Math.round(so) || 1);
  if (don_vi === 'thang') return cong_ngay(cong_thang(bat_dau, n), -1);
  if (don_vi === 'ngay') return cong_ngay(bat_dau, n - 1);
  let d = bat_dau;
  let g = 0;
  while (!la_ngay_lam_viec(d, ngay_le) && g++ < 40) d = cong_ngay(d, 1);
  for (let k = 1; k < n && g < 5000; g++) {
    d = cong_ngay(d, 1);
    if (la_ngay_lam_viec(d, ngay_le)) k++;
  }
  return d;
}
