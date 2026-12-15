/**
 * Số tiền và tỷ lệ phần trăm. Tiền luôn là **số nguyên đồng** (VND).
 * Nguồn: `Db.js:money_`, `Billing.js:vatRate_`, `Billing.js:cn_money_` của hệ cũ.
 *
 * Quy tắc (Q1 đã chốt): làm tròn về đồng ở **từng bước** như hệ cũ, nửa đồng làm tròn **lên**
 * (`Math.round`, kể cả số âm: −0,5 → 0). Phần trăm được giữ dưới dạng **số nguyên × 100**
 * (1,1% = 110) để phép nhân chia không đi qua dấu phẩy động.
 */

/** `Db.js:money_`: `Math.round(Number(n) || 0)`. Giá trị không đọc được → 0. */
export function lam_tron_dong(n: unknown): number {
  const so = typeof n === 'number' ? n : Number(n);
  // `|| 0` để không bao giờ trả -0 (Math.round(-0.5) = -0), tiền không có số không âm.
  return (Number.isFinite(so) ? Math.round(so) : 0) || 0;
}

/**
 * Chia và làm tròn như `Math.round(tu / mau)` nhưng chỉ dùng số nguyên.
 * `mau` phải > 0. Nửa đơn vị làm tròn lên (−1,5 → −1, như `Math.round`).
 */
export function chia_lam_tron(tu: number, mau: number): number {
  if (!Number.isInteger(tu) || !Number.isInteger(mau) || mau <= 0) {
    throw new RangeError(`chia_lam_tron cần số nguyên và mẫu > 0: ${tu}/${mau}`);
  }
  return Math.floor((2 * tu + mau) / (2 * mau));
}

/** Tiền × phần trăm (đã nhân 100), làm tròn về đồng. Ví dụ `tien_theo_phan_tram(12345, 1000)` = 1235. */
export function tien_theo_phan_tram(tien: number, phan_tram_x100: number): number {
  if (!Number.isInteger(tien)) {
    throw new RangeError(`Tiền phải là số nguyên đồng: ${tien}`);
  }
  if (!Number.isInteger(phan_tram_x100)) {
    throw new RangeError(`Phần trăm phải là số nguyên × 100: ${phan_tram_x100}`);
  }
  if (phan_tram_x100 === 0 || tien === 0) return 0;
  const tu = tien * phan_tram_x100;
  return tu < 0 ? -chia_lam_tron(-tu, 10_000) : chia_lam_tron(tu, 10_000);
}

/**
 * Đọc tỷ lệ phần trăm người dùng nhập thành số nguyên × 100.
 * Nhận `5`, `"5"`, `"5%"`, `"5,5%"`, `"5.5"`. Không đọc được → null.
 * Hệ cũ dùng `Number(kh.PhuThuXNK) || mặc định`, nên **0 rơi về mặc định**; từ Q7, `0` nghĩa là
 * không phụ thu và `null` mới là "chưa nhập" (xem `phi-dinh-ky.ts`).
 */
export function doc_phan_tram(gia_tri: unknown): number | null {
  if (gia_tri === null || gia_tri === undefined || gia_tri === '') return null;
  if (typeof gia_tri === 'number') {
    return Number.isFinite(gia_tri) ? Math.round(gia_tri * 100) : null;
  }
  const s = String(gia_tri).trim().replace('%', '').replace(',', '.').trim();
  if (!/^-?\d+(\.\d+)?$/.test(s)) return null;
  return Math.round(Number(s) * 100);
}

/** Mã enum `VAT` → tỷ lệ × 100 (`vat_8` → 800). `kct`, `kkknt`, null → 0. */
export function ty_le_vat(ma_vat: string | null | undefined): number {
  const m = /^vat_(\d+)$/.exec(String(ma_vat ?? ''));
  return m ? Number(m[1]) * 100 : 0;
}

/**
 * `Billing.js:cn_money_`: đọc số tiền từ chuỗi nhập nợ cũ.
 * `1.234.000` → 1234000; `1,5` → 2 (làm tròn); không đọc được → null; trống → 0.
 */
export function doc_tien(gia_tri: unknown): number | null {
  if (typeof gia_tri === 'number') return Number.isFinite(gia_tri) ? Math.round(gia_tri) : null;
  let s = String(gia_tri ?? '').replace(/[đ₫\s]|vnd/gi, '');
  if (!s) return 0;
  if (/^-?\d{1,3}([.,]\d{3})+$/.test(s)) s = s.replace(/[.,]/g, '');
  else s = s.replace(',', '.');
  const n = Number(s);
  return Number.isNaN(n) ? null : Math.round(n);
}

/** `Templates.js:fmtMoney_`: làm tròn về đồng, ngăn hàng nghìn bằng dấu chấm (`1.234.000`). */
export function viet_tien(n: unknown): string {
  return String(lam_tron_dong(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}
