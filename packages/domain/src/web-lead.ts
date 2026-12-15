/**
 * Khách để lại thông tin trên website (`lead`): chuẩn hóa, đoán dịch vụ, tên cơ hội, ghi chú.
 * Quy tắc W20–W27 của `docs/legacy-map-tich-hop.md`; thiết kế ADR-010 mục 5.
 *
 * Nguồn: `Web.js:web_clip_`, `web_tokens_`, `web_matchDV_`, `web_lead_`; `Ux.js:ux_norm_`;
 * `Leads.js:phoneKey_` (đã có là `khoa_sdt`).
 *
 * Hàm thuần: không đọc, không ghi dữ liệu. API đưa danh sách ứng viên vào và ghi kết quả.
 */
import { khoa_sdt } from './lien-lac.js';
import { LoiNghiepVu } from './loi.js';
import { lam_tron_dong, viet_tien } from './tien.js';

/* ============ Chuỗi từ website (W20–W22) ============ */

/** Độ dài tối đa của từng trường (`web_lead_`). */
export const GIOI_HAN_CHUOI_WEB = {
  ref: 80,
  ten: 100,
  sdt: 40,
  email: 120,
  cong_ty: 150,
  dich_vu: 400,
  loi_nhan: 1500,
  trang: 200,
  san_pham: 120,
  nguon: 60,
  nguon_lien_he: 40,
} as const;

/** W20 (`web_clip_`): bỏ ký tự điều khiển (giữ tab, xuống dòng), `trim`, cắt độ dài. */
export function cat_chuoi(s: unknown, n = 200): string {
  return (
    String(s ?? '')
      // eslint-disable-next-line no-control-regex
      .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')
      .trim()
      .slice(0, n)
  );
}

/** W21: thẻ chống trùng `[WEB:ref]` của hệ cũ; không có `ref` → `''`. */
export function the_ref_web(ref: unknown): string {
  const r = cat_chuoi(ref, GIOI_HAN_CHUOI_WEB.ref);
  return r ? `[WEB:${r}]` : '';
}

/**
 * W21: tách các thẻ `[WEB:ref]` khỏi ghi chú cơ hội cũ (ETL của lát c đưa `ref` vào `crm.web_lead`
 * để một form đã gửi bên hệ cũ không tạo cơ hội thứ hai).
 */
export function tach_the_ref_web(ghi_chu: string | null | undefined): {
  ref: string[];
  ghi_chu: string;
} {
  const ref: string[] = [];
  const con = (ghi_chu ?? '').replace(/\[WEB:([^\]\n]+)\]/g, (_ca, r: string) => {
    ref.push(r);
    return '';
  });
  return { ref, ghi_chu: con.replace(/\n{2,}/g, '\n').trim() };
}

export interface LienLacWeb {
  /** Giữ nguyên chuỗi khách gõ nếu dùng được, không thì `''`. */
  readonly sdt: string;
  /** Chữ thường; sai định dạng → `''`. */
  readonly email: string;
}

/** W22: SĐT giữ khi `khoa_sdt` nhận ra, email phải đúng dạng; thiếu cả hai → lỗi. */
export function chuan_lien_lac_web(sdt_tho: unknown, email_tho: unknown): LienLacWeb {
  const so = cat_chuoi(sdt_tho, GIOI_HAN_CHUOI_WEB.sdt);
  let email = cat_chuoi(email_tho, GIOI_HAN_CHUOI_WEB.email).toLowerCase();
  const sdt = khoa_sdt(so) ? so : '';
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(email)) email = '';
  if (!sdt && !email) {
    throw new LoiNghiepVu('thieu_lien_lac', 'Khách chưa để lại số điện thoại hoặc email hợp lệ.');
  }
  return { sdt, email };
}

/* ============ Người liên hệ, khách hàng (W23, W25) ============ */

export interface LienHeUngVien {
  readonly sdt: string | null;
  /** Có thể là nhiều email cách nhau `,;` hoặc khoảng trắng. */
  readonly email: string | null;
}

/** W23: tìm theo khóa SĐT trước, rồi theo email trong danh sách. Lấy người đầu tiên. */
export function tim_lien_he_web<T extends LienHeUngVien>(
  ds: readonly T[],
  ll: LienLacWeb,
): T | null {
  const k = khoa_sdt(ll.sdt);
  const theo_sdt = k ? ds.find((x) => khoa_sdt(x.sdt) === k) : undefined;
  if (theo_sdt) return theo_sdt;
  if (!ll.email) return null;
  return (
    ds.find((x) =>
      (x.email ?? '')
        .toLowerCase()
        .split(/[,;\s]+/)
        .includes(ll.email),
    ) ?? null
  );
}

/** W23: người đã có thì chỉ bổ sung ô còn trống; không ghi đè. */
export function bo_sung_lien_he(
  lh: LienHeUngVien,
  ll: LienLacWeb,
): { sdt?: string; email?: string } {
  return {
    ...(ll.email && !lh.email ? { email: ll.email } : {}),
    ...(ll.sdt && !lh.sdt ? { sdt: ll.sdt } : {}),
  };
}

/** W23: người liên hệ mới (người phụ trách do API gán theo người nhận lead). */
export function lien_he_moi_tu_web(
  ten: unknown,
  ll: LienLacWeb,
  nguon: unknown,
): { ho_ten: string; sdt: string; email: string; ghi_chu: string } {
  const n = cat_chuoi(nguon, GIOI_HAN_CHUOI_WEB.nguon_lien_he);
  return {
    ho_ten: cat_chuoi(ten, GIOI_HAN_CHUOI_WEB.ten) || ll.sdt || ll.email,
    sdt: ll.sdt,
    email: ll.email,
    ghi_chu: `Từ website${n ? ` (${n})` : ''}`,
  };
}

/** W25: doanh nghiệp đầu tiên của người liên hệ chưa `ngung` / `da_thanh_ly` (mã `TT_KH`). */
export function chon_khach_web<T extends { lien_he_id: string | null; trang_thai: string | null }>(
  ds: readonly T[],
  lien_he_id: string,
): T | null {
  return (
    ds.find(
      (k) => k.lien_he_id === lien_he_id && !['ngung', 'da_thanh_ly'].includes(k.trang_thai ?? ''),
    ) ?? null
  );
}

/* ============ Đoán dịch vụ (W24) ============ */

/** `ux_norm_`: bỏ dấu tiếng Việt, chữ thường. */
export function bo_dau(s: unknown): string {
  return String(s ?? '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();
}

/** `WEB_DONG_NGHIA`. */
const DONG_NGHIA: readonly (readonly [RegExp, string])[] = [
  [/\bcong ty\b/g, 'doanh nghiep'],
  [/\b(giay phep kinh doanh|gpkd|dkkd)\b/g, 'dang ky kinh doanh'],
  [/\bhkd\b/g, 'ho kinh doanh'],
  [/\bcks\b/g, 'chu ky so'],
  [/\bhddt\b/g, 'hoa don dien tu'],
  [/\bbhxh\b/g, 'bao hiem xa hoi'],
  [/\bbctc\b/g, 'bao cao tai chinh'],
];

/** `WEB_TU_BO`: từ không giúp phân biệt dịch vụ. */
const TU_BO = new Set([
  'dich',
  'vu',
  'goi',
  'cho',
  'va',
  'the',
  'theo',
  'cac',
  'mot',
  'khac',
  'tu',
  'van',
]);

/** `web_tokens_`: bỏ dấu, bỏ dấu phân cách nghìn, thay từ đồng nghĩa, bỏ từ dừng và chữ đơn. */
export function tach_tu_web(t: unknown): string[] {
  let n = ` ${bo_dau(t)
    .replace(/(\d)[.,](?=\d{3}\b)/g, '$1')
    .replace(/[^a-z0-9]+/g, ' ')} `;
  for (const [mau, thay] of DONG_NGHIA) n = n.replace(mau, thay);
  return n.split(' ').filter((w) => (w.length >= 2 || /\d/.test(w)) && !TU_BO.has(w));
}

export interface SanPhamWeb {
  readonly ten?: string | null;
  readonly sl?: number | string | null;
  readonly gia?: number | string | null;
}

/** Tối đa 20 sản phẩm (`web_lead_`). */
function san_pham_dau(ds: readonly (SanPhamWeb | null)[] | null | undefined): SanPhamWeb[] {
  return Array.isArray(ds) ? ds.slice(0, 20).map((x) => x ?? {}) : [];
}

/** W24: chuỗi đem đoán = `dich_vu` tách `,;` cộng tên tối đa 20 sản phẩm. */
export function chuoi_tim_dich_vu(
  dich_vu: unknown,
  san_pham: readonly (SanPhamWeb | null)[] | null | undefined,
): string[] {
  return [
    ...String(dich_vu ?? '').split(/\s*[,;]\s*/),
    ...san_pham_dau(san_pham).map((s) => s.ten ?? ''),
  ]
    .filter(Boolean)
    .map((x) => cat_chuoi(x, GIOI_HAN_CHUOI_WEB.san_pham));
}

export interface DichVuUngVien {
  readonly ma: string;
  readonly ten: string;
  /** Mặc định true. */
  readonly kich_hoat?: boolean;
}

/**
 * W24 (`web_matchDV_`): mỗi chuỗi chọn tối đa một dịch vụ. Trùng mã → chọn luôn. Không thì so từ:
 * chuỗi nhiều từ cần ≥ 2 từ chung; tỉ lệ trùng (theo chuỗi hoặc theo tên dịch vụ) ≥ 0,6; điểm cao
 * nhất thắng, bằng điểm thì dịch vụ đứng trước. Trả mã dịch vụ, không trùng, theo thứ tự chuỗi.
 */
export function doan_dich_vu_web(
  chuoi: readonly string[],
  danh_muc: readonly DichVuUngVien[],
): string[] {
  const ds = danh_muc
    .filter((d) => d.kich_hoat !== false && d.ten)
    .map((d) => ({ d, tu: tach_tu_web(d.ten) }));
  const ra: string[] = [];
  for (const t of chuoi) {
    const tw = tach_tu_web(t);
    if (!tw.length) continue;
    const ma = t.trim().toUpperCase();
    let chon: string | null = null;
    let diem = 0;
    for (const c of ds) {
      if (ma === c.d.ma.toUpperCase()) {
        chon = c.d.ma;
        diem = 9;
        continue;
      }
      const chung = tw.filter((w) => c.tu.includes(w)).length;
      if (!chung || (chung < 2 && tw.length > 1)) continue;
      const ti_le = Math.max(chung / tw.length, chung / c.tu.length);
      const sc = ti_le + chung / (tw.length + c.tu.length);
      if (ti_le >= 0.6 && sc > diem) {
        chon = c.d.ma;
        diem = sc;
      }
    }
    if (chon !== null && !ra.includes(chon)) ra.push(chon);
  }
  return ra;
}

/* ============ Cơ hội (W26, W27) ============ */

/** W26: giá trị khách gửi nếu > 0, không thì tổng đơn giá các dịch vụ đoán được. */
export function gia_tri_du_kien_web(
  gia_tri: unknown,
  don_gia: readonly (number | null | undefined)[],
): number {
  const g = lam_tron_dong(gia_tri);
  return g > 0 ? g : don_gia.reduce<number>((a, x) => a + lam_tron_dong(x), 0);
}

export interface FormWeb {
  readonly nguon?: unknown;
  readonly dich_vu?: unknown;
  readonly san_pham?: readonly (SanPhamWeb | null)[] | null;
  readonly cong_ty?: unknown;
  readonly noi_dung?: unknown;
  readonly trang?: unknown;
}

/**
 * W27: tên = tên dịch vụ đoán được (hoặc dịch vụ khách gõ, sản phẩm đầu, câu chung) – tên doanh
 * nghiệp (khách cũ), công ty khách gõ, hoặc tên người liên hệ.
 */
export function ten_co_hoi_web(
  form: FormWeb,
  ten_dich_vu: readonly string[],
  khach_cu: string | null,
  ho_ten: string,
): string {
  const dau = ten_dich_vu.length
    ? ten_dich_vu.join(' + ')
    : cat_chuoi(form.dich_vu, 80) ||
      cat_chuoi(san_pham_dau(form.san_pham)[0]?.ten, 80) ||
      'Khách hỏi từ website';
  return `${dau} – ${khach_cu ?? (cat_chuoi(form.cong_ty, 80) || ho_ten)}`;
}

function dong_san_pham(s: SanPhamWeb): string {
  const sl = Number(s.sl);
  return (
    cat_chuoi(s.ten, GIOI_HAN_CHUOI_WEB.san_pham) +
    (sl > 1 ? ` ×${sl}` : '') +
    (s.gia ? ` (${viet_tien(s.gia)} đ)` : '')
  );
}

/** W27: ghi chú nhiều dòng của cơ hội. Không gắn thẻ `[WEB:ref]` (hệ mới dùng `crm.web_lead`). */
export function ghi_chu_web(form: FormWeb): string {
  const sp = san_pham_dau(form.san_pham);
  const L = GIOI_HAN_CHUOI_WEB;
  return [
    `Nguồn: ${cat_chuoi(form.nguon, L.nguon) || 'Website'}`,
    form.dich_vu ? `Dịch vụ khách chọn: ${cat_chuoi(form.dich_vu, L.dich_vu)}` : '',
    sp.length ? `Sản phẩm: ${sp.map(dong_san_pham).join('; ')}` : '',
    form.cong_ty ? `Doanh nghiệp: ${cat_chuoi(form.cong_ty, L.cong_ty)}` : '',
    form.noi_dung ? `Lời nhắn: ${cat_chuoi(form.noi_dung, L.loi_nhan)}` : '',
    form.trang ? `Trang: ${cat_chuoi(form.trang, L.trang)}` : '',
  ]
    .filter(Boolean)
    .join('\n');
}
