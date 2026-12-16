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

/** Số ngày từ `den` tới `tu` (`Db.js:diffDays_(a, b)` = a − b, theo ngày). */
export function so_ngay_giua(tu: string, den: string): number {
  return Math.round((Date.parse(`${tu}T00:00:00Z`) - Date.parse(`${den}T00:00:00Z`)) / 86_400_000);
}

/**
 * Ngày `d` của tháng `m`; `d` lớn hơn số ngày của tháng thì lấy ngày cuối tháng
 * (`Db.js:ymd_`: `ymd_(2026, 2, 31)` = `2026-02-28`). `d` nhỏ hơn 1 cũng kẹp về ngày 1.
 */
export function ngay_trong_thang(nam: number, thang: number, ngay: number): string {
  const cuoi = new Date(Date.UTC(nam, thang, 0)).getUTCDate();
  const d = Math.min(Math.max(Math.trunc(ngay) || 1, 1), cuoi);
  return `${String(nam).padStart(4, '0')}-${String(thang).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

/* ============ Kỳ thu của công nợ (ADR-007 mục 2, quyết định Q3) ============ */

/** Kỳ quý `YYYY-Qn`. */
export type KyQuy = `${number}-Q${number}`;
/** Kỳ năm `YYYY`. */
export type KyNam = `${number}`;
/**
 * Kỳ của một dòng công nợ: tháng, quý hoặc năm. Ngoại lệ có ghi của quy ước "kỳ `YYYY-MM`"
 * trong CLAUDE.md, chỉ dùng cho `fin.cong_no.ky` (Q3 đã chốt).
 */
export type KyThu = Ky | KyQuy | KyNam;

export type LoaiKy = 'thang' | 'quy' | 'nam';

const MAU_KY_QUY = /^\d{4}-Q[1-4]$/;
const MAU_KY_NAM = /^\d{4}$/;

export function la_ky_quy(gia_tri: string): gia_tri is KyQuy {
  return MAU_KY_QUY.test(gia_tri);
}

export function la_ky_nam(gia_tri: string): gia_tri is KyNam {
  return MAU_KY_NAM.test(gia_tri);
}

export function la_ky_thu(gia_tri: string): gia_tri is KyThu {
  return la_ky(gia_tri) || la_ky_quy(gia_tri) || la_ky_nam(gia_tri);
}

/** `thang` | `quy` | `nam`; chuỗi không phải kỳ → null. */
export function loai_ky(ky: string): LoaiKy | null {
  if (la_ky(ky)) return 'thang';
  if (la_ky_quy(ky)) return 'quy';
  if (la_ky_nam(ky)) return 'nam';
  return null;
}

/** Năm của kỳ (`'2026-Q3'` → 2026); không phải kỳ → null. */
export function nam_cua_ky(ky: string): number | null {
  return la_ky_thu(ky) ? Number(ky.slice(0, 4)) : null;
}

/** `Billing.js:quyOf_`: tháng → quý chứa nó (`2026-05` → `2026-Q2`). */
export function quy_cua_thang(ky: Ky): KyQuy {
  if (!la_ky(ky)) throw new RangeError(`Kỳ tháng không đúng dạng YYYY-MM: ${ky}`);
  const nam = ky.slice(0, 4);
  const quy = Math.ceil(Number(ky.slice(5, 7)) / 3);
  return `${nam}-Q${quy}` as KyQuy;
}

/**
 * `Billing.js:kyMonths_`: các tháng của kỳ. `YYYY-MM` → chính nó; `YYYY-Qn` → 3 tháng;
 * **`YYYY` → mảng rỗng** (chú thích trong mã cũ ghi "12 tháng" nhưng mã trả rỗng 🐞; Q2, Q5 giữ
 * hành vi này, hệ quả là dịch vụ bậc thang chu kỳ năm luôn `cho_so_lieu`).
 * Chuỗi không phải kỳ → mảng rỗng.
 */
export function thang_cua_ky(ky: string): Ky[] {
  if (la_ky(ky)) return [ky];
  if (la_ky_quy(ky)) {
    const nam = ky.slice(0, 4);
    const dau = (Number(ky.slice(6, 7)) - 1) * 3;
    return [1, 2, 3].map((i) => `${nam}-${String(dau + i).padStart(2, '0')}` as Ky);
  }
  return [];
}

/** `Finance.js:fin_kyStart_`: ngày đầu kỳ `yyyy-MM-dd`; không phải kỳ → chuỗi rỗng. */
export function ngay_dau_ky(ky: string): string {
  if (la_ky(ky)) return `${ky}-01`;
  if (la_ky_quy(ky)) {
    const thang = (Number(ky.slice(6, 7)) - 1) * 3 + 1;
    return `${ky.slice(0, 4)}-${String(thang).padStart(2, '0')}-01`;
  }
  if (la_ky_nam(ky)) return `${ky}-01-01`;
  return '';
}

/** Kỳ của việc sự vụ và phiếu lập tay: tháng, quý, năm, hoặc ngày ("lần phát sinh", `AppCore.html` chọn kỳ). */
export function la_ky_viec(gia_tri: string): boolean {
  return la_ky_thu(gia_tri) || (MAU_NGAY.test(gia_tri) && cong_ngay(gia_tri, 0) === gia_tri);
}

/** Như `ngay_dau_ky`, thêm kỳ là một ngày. Không phải kỳ → chuỗi rỗng. */
export function ngay_dau_ky_viec(ky: string): string {
  return MAU_NGAY.test(ky) && la_ky_viec(ky) ? ky : ngay_dau_ky(ky);
}

/**
 * `Billing.js:billingKy_`: kỳ lập công nợ khi chạy cho tháng `thang`, theo chu kỳ thu của dịch vụ
 * (mã enum `CHU_KY_THU`). `thang`, `mot_lan`, null → chính tháng đó; `quy` → chỉ tháng 3, 6, 9, 12;
 * `nam` → chỉ tháng 12; chu kỳ khác (`goi`, `hai_lan`…) → null (bán qua đơn hàng).
 */
export function ky_thu_cua_thang(chu_ky: string | null | undefined, thang: Ky): KyThu | null {
  if (!la_ky(thang)) throw new RangeError(`Kỳ tháng không đúng dạng YYYY-MM: ${thang}`);
  const m = Number(thang.slice(5, 7));
  if (!chu_ky || chu_ky === 'thang' || chu_ky === 'mot_lan') return thang;
  if (chu_ky === 'quy') return m % 3 === 0 ? quy_cua_thang(thang) : null;
  if (chu_ky === 'nam') return m === 12 ? (thang.slice(0, 4) as KyNam) : null;
  return null;
}

/**
 * Các kỳ cần tính lại khi số liệu của một kỳ đổi (`Billing.js:debt_recalc_`):
 * kỳ tháng kéo theo quý chứa nó, và kéo theo kỳ năm nếu là tháng 12.
 */
export function ky_lien_quan(ky: KyThu): KyThu[] {
  if (!la_ky(ky)) return [ky];
  const ds: KyThu[] = [ky, quy_cua_thang(ky)];
  if (ky.slice(5) === '12') ds.push(ky.slice(0, 4) as KyNam);
  return ds;
}
