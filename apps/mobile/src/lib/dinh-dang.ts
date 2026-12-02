/**
 * Định dạng hiển thị. Không dùng `Intl` vì Hermes trên Android không đảm bảo đủ locale `vi-VN`;
 * Việt Nam không có giờ mùa hè nên cộng cố định 7 giờ là đủ.
 */
import { nhan_enum, type TenEnum } from '@dnl/domain';

export function tien(v: number | null | undefined): string {
  if (v === null || v === undefined || Number.isNaN(v)) return '—';
  const so = String(Math.abs(Math.round(v))).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${v < 0 ? '-' : ''}${so} ₫`;
}

/** `yyyy-MM-dd` → `dd/MM/yyyy`; chuỗi khác dạng giữ nguyên. */
export function ngay(v: string | null | undefined): string {
  if (!v) return '—';
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(v);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : v;
}

const hai = (n: number) => String(n).padStart(2, '0');

/** Mốc thời gian ISO → `dd/MM/yyyy HH:mm` giờ Việt Nam (UTC+7). */
export function thoiDiem(v: string | null | undefined): string {
  if (!v) return '—';
  const t = new Date(v).getTime();
  if (Number.isNaN(t)) return v;
  const d = new Date(t + 7 * 3600_000);
  return `${hai(d.getUTCDate())}/${hai(d.getUTCMonth() + 1)}/${d.getUTCFullYear()} ${hai(d.getUTCHours())}:${hai(d.getUTCMinutes())}`;
}

export function nhan(ten: TenEnum, ma: string | null | undefined): string {
  return ma ? (nhan_enum(ten, ma) ?? ma) : '—';
}

/** Giá trị rỗng hiện dấu gạch. */
export const hoacGach = (v: string | null | undefined): string => (v && v.trim() ? v : '—');
