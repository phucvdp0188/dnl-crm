import { ENUM_NGHIEP_VU, nhan_enum, ngay_viet_nam, type TenEnum } from '@dnl/domain';

const SO = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 0 });

export function tien(v: number | null | undefined): string {
  return v === null || v === undefined ? '—' : `${SO.format(v)} ₫`;
}

/** `yyyy-MM-dd` → `dd/MM/yyyy`; chuỗi khác dạng giữ nguyên. */
export function ngay(v: string | null | undefined): string {
  if (!v) return '—';
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(v);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : v;
}

const GIO = new Intl.DateTimeFormat('vi-VN', {
  timeZone: 'Asia/Ho_Chi_Minh',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});

/** Mốc thời gian ISO → giờ Việt Nam. */
export function thoiDiem(v: string | null | undefined): string {
  if (!v) return '—';
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? v : GIO.format(d);
}

export const homNay = () => ngay_viet_nam();

export function nhan(ten: TenEnum, ma: string | null | undefined): string {
  return ma ? (nhan_enum(ten, ma) ?? ma) : '—';
}

export function luaChon(ten: TenEnum): { ma: string; nhan: string }[] {
  return ENUM_NGHIEP_VU[ten].ma.map((ma) => ({ ma, nhan: nhan_enum(ten, ma) ?? ma }));
}

/** Ô số tiền: chỉ giữ chữ số. `''` → null. */
export function docTien(s: string): number | null {
  const so = s.replace(/\D/g, '');
  return so ? Number(so) : null;
}

/** Chuỗi rỗng → null, để PATCH xóa được giá trị. */
export function hoacNull(s: string): string | null {
  const t = s.trim();
  return t ? t : null;
}

export type KetQuaTien = { loi: false; gia_tri: number | null } | { loi: true };

/**
 * Ô số tiền nhập tay, kiểm chặt: rỗng nghĩa là xóa (`null`); có nội dung thì phải là số nguyên không âm,
 * cho phép khoảng trắng, ký hiệu ₫ và dấu chấm hoặc phẩy ngăn nghìn đúng nhóm ba chữ số.
 * "-5.000.000", "12.5", "abc" là lỗi (khác `docTien`, vốn bỏ mọi ký tự không phải chữ số).
 */
export function phanTichTien(s: string): KetQuaTien {
  const t = s.replace(/₫/g, '').replace(/\s/g, '');
  if (!t) return { loi: false, gia_tri: null };
  if (!/^(\d+|\d{1,3}([.,]\d{3})+)$/.test(t)) return { loi: true };
  return { loi: false, gia_tri: Number(t.replace(/[.,]/g, '')) };
}

/** Giá trị gửi đi của ô tiền đã qua `phanTichTien` (lỗi thì null, nhưng form phải chặn trước đó). */
export const tienHoacNull = (s: string): number | null => {
  const r = phanTichTien(s);
  return r.loi ? null : r.gia_tri;
};
