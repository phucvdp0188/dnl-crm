/**
 * Chuẩn hóa giá trị đọc từ export của Google Sheets.
 * Hệ cũ chuẩn hóa khi đọc bằng `Db.js:db_norm_`: ô Date → `yyyy-MM-dd` theo `Asia/Ho_Chi_Minh`,
 * số bỏ dấu phẩy, còn lại `String(v)`. Ở đây nhận chuỗi (extract đã đổi mọi ô thành chuỗi).
 * Hàm trả `{ gia_tri, canh_bao? }`; `gia_tri: undefined` nghĩa là không chuyển được.
 */

export interface KetQuaChuan<T> {
  gia_tri: T | null | undefined;
  /** Mã cảnh báo khi đã sửa giá trị (đệm số 0, làm tròn…). */
  canh_bao?: string;
}

const RONG = { gia_tri: null } as const;

function ngay_hop_le(y: number, m: number, d: number): boolean {
  if (y < 1900 || y > 2100 || m < 1 || m > 12 || d < 1) return false;
  const so_ngay = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return d <= so_ngay;
}

const p2 = (n: number) => String(n).padStart(2, '0');

/** Tách ngày (và giờ nếu có) từ các dạng gặp trong export. */
function tach_ngay_gio(
  s: string,
): { y: number; m: number; d: number; gio?: [number, number, number] } | undefined {
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?$/);
  if (m) {
    const gio = m[4] ? ([+m[4], +m[5]!, +(m[6] ?? 0)] as [number, number, number]) : undefined;
    return { y: +m[1]!, m: +m[2]!, d: +m[3]!, gio };
  }
  // Định dạng hiển thị tiếng Việt của Sheets: dd/MM/yyyy [HH:mm:ss]
  m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(?: (\d{1,2}):(\d{2})(?::(\d{2}))?)?$/);
  if (m) {
    const gio = m[4] ? ([+m[4], +m[5]!, +(m[6] ?? 0)] as [number, number, number]) : undefined;
    return { y: +m[3]!, m: +m[2]!, d: +m[1]!, gio };
  }
  return undefined;
}

/** Ngày → `yyyy-MM-dd`. Có phần giờ thì bỏ (như `db_norm_`). */
export function chuan_ngay(raw: string): KetQuaChuan<string> {
  const s = raw.trim();
  if (s === '') return RONG;
  const t = tach_ngay_gio(s);
  if (!t || !ngay_hop_le(t.y, t.m, t.d)) return { gia_tri: undefined };
  return { gia_tri: `${t.y}-${p2(t.m)}-${p2(t.d)}` };
}

/**
 * Thời điểm `yyyy-MM-dd HH:mm:ss` (`nowStr_`, giờ Việt Nam) → ISO 8601 có `+07:00`.
 * Chỉ có ngày → 00:00:00 giờ Việt Nam.
 */
export function chuan_thoi_diem(raw: string): KetQuaChuan<string> {
  const s = raw.trim();
  if (s === '') return RONG;
  const t = tach_ngay_gio(s);
  if (!t || !ngay_hop_le(t.y, t.m, t.d)) return { gia_tri: undefined };
  const [h, mi, se] = t.gio ?? [0, 0, 0];
  if (h > 23 || mi > 59 || se > 59) return { gia_tri: undefined };
  return { gia_tri: `${t.y}-${p2(t.m)}-${p2(t.d)}T${p2(h)}:${p2(mi)}:${p2(se)}+07:00` };
}

/**
 * Số: bỏ dấu phẩy và khoảng trắng như `db_norm_`. Nếu có nhiều dấu chấm theo nhóm 3 chữ số
 * (định dạng hiển thị tiếng Việt `1.500.000`) thì coi là dấu phân cách hàng nghìn.
 * Trả chuỗi số thập phân để không mất chính xác khi đưa vào `numeric`.
 */
export function chuan_so(raw: string): KetQuaChuan<string> {
  let s = raw.trim().replace(/\s/g, ''); // \s gồm cả khoảng trắng không ngắt (NBSP)
  if (s === '') return RONG;
  let canh_bao: string | undefined;
  if (/^-?\d{1,3}(\.\d{3}){2,}$/.test(s)) {
    s = s.replace(/\./g, '');
    canh_bao = 'so_dau_cham_nghin';
  }
  s = s.replace(/,/g, '');
  if (!/^-?\d+(\.\d+)?$/.test(s)) return { gia_tri: undefined };
  s = s.replace(/^(-?)0+(?=\d)/, '$1');
  return { gia_tri: s, canh_bao };
}

/** Tiền VND `numeric(18,0)`: số lẻ thì làm tròn nửa lên và cảnh báo. */
export function chuan_tien(raw: string): KetQuaChuan<string> {
  const r = chuan_so(raw);
  if (r.gia_tri == null) return r;
  const [nguyen, le] = r.gia_tri.split('.');
  if (!le || /^0+$/.test(le)) return { gia_tri: nguyen!, canh_bao: r.canh_bao };
  const am = nguyen!.startsWith('-');
  const tron = BigInt(nguyen!) + (le[0]! >= '5' ? (am ? -1n : 1n) : 0n);
  const gia_tri = tron === 0n ? '0' : String(tron);
  if (gia_tri.replace('-', '').length > 18) return { gia_tri: undefined };
  return { gia_tri, canh_bao: 'tien_co_phan_le' };
}

/** Số nguyên (`integer`). */
export function chuan_so_nguyen(raw: string): KetQuaChuan<number> {
  const r = chuan_so(raw);
  if (r.gia_tri == null) return { gia_tri: r.gia_tri };
  const n = Number(r.gia_tri);
  if (!Number.isFinite(n) || Math.abs(n) > 2_147_483_647) return { gia_tri: undefined };
  if (!Number.isInteger(n)) return { gia_tri: Math.round(n), canh_bao: 'so_nguyen_co_phan_le' };
  return { gia_tri: n, canh_bao: r.canh_bao };
}

/** Số có phần lẻ giới hạn (`numeric(p,s)`): làm tròn `le` chữ số. */
export function chuan_so_le(raw: string, le: number, toi_da: number): KetQuaChuan<string> {
  const r = chuan_so(raw);
  if (r.gia_tri == null) return r;
  const n = Number(r.gia_tri);
  if (Math.abs(n) >= toi_da) return { gia_tri: undefined };
  const tron = Number(n.toFixed(le));
  const canh_bao = tron !== n ? 'so_lam_tron' : r.canh_bao;
  return { gia_tri: String(tron), canh_bao };
}

export type LoaiChuoiSo = 'mst' | 'sdt' | 'cccd';

/**
 * MST, SĐT, CCCD luôn là chuỗi. Sheets có thể đã biến ô thành số (mất số 0 đầu,
 * hoặc dạng `8.49E+10`). Đệm lại khi chắc chắn được, còn lại giữ nguyên và cảnh báo.
 */
export function chuan_chuoi_so(raw: string, loai: LoaiChuoiSo): KetQuaChuan<string> {
  const s = raw.trim();
  if (s === '') return RONG;
  if (/e\+?\d+$/i.test(s)) return { gia_tri: s, canh_bao: `${loai}_dang_so_mu` };
  if (loai === 'mst') {
    const t = s.replace(/\s/g, '');
    if (/^\d{10}(-\d{3})?$/.test(t)) return { gia_tri: t };
    if (/^\d{9}(-\d{3})?$/.test(t)) return { gia_tri: '0' + t, canh_bao: 'mst_dem_so_0' };
    if (/^\d{13}$/.test(t))
      return { gia_tri: `${t.slice(0, 10)}-${t.slice(10)}`, canh_bao: 'mst_them_gach' };
    if (/^\d{12}$/.test(t)) return { gia_tri: t }; // mã định danh cá nhân dùng làm MST (từ 2025)
    return { gia_tri: s, canh_bao: 'mst_sai_dinh_dang' };
  }
  if (loai === 'sdt') {
    const t = s.replace(/[\s.\-()]/g, '');
    if (/^0\d{9}$/.test(t)) return { gia_tri: t };
    if (/^\+?84\d{9}$/.test(t))
      return { gia_tri: '0' + t.replace(/^\+?84/, ''), canh_bao: 'sdt_bo_84' };
    if (/^[1-9]\d{8}$/.test(t)) return { gia_tri: '0' + t, canh_bao: 'sdt_dem_so_0' };
    if (/^0\d{9,10}$/.test(t)) return { gia_tri: t }; // số máy bàn có mã vùng
    return { gia_tri: s, canh_bao: 'sdt_sai_dinh_dang' };
  }
  const t = s.replace(/\s/g, '');
  if (/^\d{12}$/.test(t) || /^\d{9}$/.test(t)) return { gia_tri: t };
  if (/^\d{11}$/.test(t)) return { gia_tri: '0' + t, canh_bao: 'cccd_dem_so_0' };
  return { gia_tri: s, canh_bao: 'cccd_sai_dinh_dang' };
}

/** `E.CO_KHONG`: Có → true, Không → false, trống → `mac_dinh`. */
export function chuan_co_khong(raw: string, mac_dinh: boolean | null): KetQuaChuan<boolean> {
  const s = raw.trim().normalize('NFC');
  if (s === '') return { gia_tri: mac_dinh };
  if (s === 'Có') return { gia_tri: true };
  if (s === 'Không') return { gia_tri: false };
  return { gia_tri: undefined };
}

/** Cờ trong JSON (`TuyChon: 1`, `x: true`). */
export function chuan_mot_la_true(v: unknown): boolean {
  return v === true || v === 1 || v === '1' || v === 'true';
}

/** Danh sách mã cách nhau dấu phẩy, chấm phẩy hoặc khoảng trắng (`Tasks.js:cv_list_`). */
export function tach_danh_sach(raw: string): string[] {
  const ds = raw
    .split(/[,;\s]+/)
    .map((x) => x.trim())
    .filter((x) => x !== '');
  return [...new Set(ds)];
}

export type ThuatToanMatKhau = 'legacy_pbkdf2' | 'legacy_sha256';

/** `MatKhauHash` (`Auth.js:pw_check_`): `pbkdf2$<iter>$<64 hex>` hoặc 64 hex (SHA-256 cũ). */
export function chuan_mat_khau(
  raw: string,
): { hash: string; algo: ThuatToanMatKhau } | null | undefined {
  const s = raw.trim();
  if (s === '') return null;
  if (/^pbkdf2\$\d+\$[0-9a-f]{64}$/i.test(s))
    return { hash: s.toLowerCase(), algo: 'legacy_pbkdf2' };
  if (/^[0-9a-f]{64}$/i.test(s)) return { hash: s.toLowerCase(), algo: 'legacy_sha256' };
  return undefined;
}

/** Salt 16 ký tự hex (`makePassword_`). Phải giữ đúng chuỗi; bị Sheets đổi thành số là hỏng. */
export function salt_hop_le(raw: string): boolean {
  return /^[0-9a-f]{16}$/i.test(raw.trim());
}

/* ======== Kỳ của công nợ (S7-CN, ADR-007 mục 2) ======== */

export type LoaiKyThu = 'thang' | 'quy' | 'nam';

/**
 * Kỳ thu của hệ cũ: `YYYY-MM` (`Db.js:kyThang_`), `YYYY-Qn` (`kyQuy_`) hoặc `YYYY` (chu kỳ năm).
 * Nhận thêm các dạng mà `Billing.js:cn_oldKy_` đọc được khi nhập nợ cũ: `12/2024`, `Q4/2024`,
 * `Quý 4/2024`, `năm 2024`.
 * TODO (lát c): dùng `KyThu`, `ky_thu_cua_thang`, `ngay_dau_ky` của `@dnl/domain` khi lát a đã merge.
 */
export function chuan_ky_thu(raw: string): KetQuaChuan<string> {
  const s = raw.trim();
  if (s === '') return RONG;
  let m = s.match(/^(\d{4})-(\d{1,2})$/);
  if (m) {
    const thang = +m[2]!;
    if (thang < 1 || thang > 12) return { gia_tri: undefined };
    const chuan = `${m[1]}-${p2(thang)}`;
    return chuan === s ? { gia_tri: chuan } : { gia_tri: chuan, canh_bao: 'ky_dem_so_0' };
  }
  m = s.match(/^(\d{4})-?Q([1-4])$/i);
  if (m) {
    const chuan = `${m[1]}-Q${m[2]}`;
    return chuan === s ? { gia_tri: chuan } : { gia_tri: chuan, canh_bao: 'ky_khac_dang' };
  }
  if (/^\d{4}$/.test(s)) return { gia_tri: s };
  // Các dạng người dùng nhập tay (nợ cũ).
  m = s.match(/^(?:qu[ýy]\s*)?Q?([1-4])\s*\/\s*(\d{4})$/i);
  if (m) return { gia_tri: `${m[2]}-Q${m[1]}`, canh_bao: 'ky_khac_dang' };
  m = s.match(/^(\d{1,2})\s*\/\s*(\d{4})$/);
  if (m) {
    const thang = +m[1]!;
    if (thang < 1 || thang > 12) return { gia_tri: undefined };
    return { gia_tri: `${m[2]}-${p2(thang)}`, canh_bao: 'ky_khac_dang' };
  }
  m = s.match(/^n[ăa]m\s*(\d{4})$/i);
  if (m) return { gia_tri: m[1]!, canh_bao: 'ky_khac_dang' };
  return { gia_tri: undefined };
}

/** Kỳ tháng `YYYY-MM` (dùng cho `HoaDonThang.Ky`). */
export function chuan_ky_thang(raw: string): KetQuaChuan<string> {
  const r = chuan_ky_thu(raw);
  if (r.gia_tri == null) return r;
  return /^\d{4}-\d{2}$/.test(r.gia_tri) ? r : { gia_tri: undefined };
}

/** Dạng của kỳ thu. */
export function loai_ky_thu(ky: string): LoaiKyThu {
  if (/^\d{4}-Q[1-4]$/.test(ky)) return 'quy';
  if (/^\d{4}$/.test(ky)) return 'nam';
  return 'thang';
}

/** Ngày đầu kỳ (`Finance.js:fin_kyStart_`): `2026-05` → `2026-05-01`, `2026-Q2` → `2026-04-01`, `2026` → `2026-01-01`. */
export function ngay_dau_ky(ky: string): string {
  const quy = ky.match(/^(\d{4})-Q([1-4])$/);
  if (quy) return `${quy[1]}-${p2((+quy[2]! - 1) * 3 + 1)}-01`;
  if (/^\d{4}$/.test(ky)) return `${ky}-01-01`;
  return `${ky}-01`;
}

/** Quý chứa một kỳ tháng (`Billing.js:quyOf_`): `2026-05` → `2026-Q2`. */
export function quy_cua_thang(ky: string): string {
  const m = ky.match(/^(\d{4})-(\d{2})$/);
  if (!m) throw new RangeError(`Kỳ không phải dạng YYYY-MM: ${ky}`);
  return `${m[1]}-Q${Math.ceil(+m[2]! / 3)}`;
}
