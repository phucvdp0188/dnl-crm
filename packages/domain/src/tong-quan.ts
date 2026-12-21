/**
 * Tổng quan (menu 01, K10/S50). Quy tắc thuần, không I/O.
 *
 * Nguồn (hệ cũ 3.16.26, **chưa đối chiếu** 3.16.28/29): `Business.js:dash_range_`, `dash_ketQua_`,
 * `kh_vdMaps_`, `kh_phucVu_`, `kh_htdvDeXuat_`, `Ux.js:ux_norm_`, `ux_search_`.
 */
import { cong_ngay, so_ngay_giua } from './ky.js';

/* ============================ Khoảng kỳ ============================ */

export const KY_TONG_QUAN = ['d0', 'w0', 'w1', 'm0', 'm1', 'q0', 'q1', 'y0', 'y1', 'tuy'] as const;
export type KyTongQuan = (typeof KY_TONG_QUAN)[number];

export interface KhoangKy {
  ky: KyTongQuan;
  tu: string;
  den: string;
  /** Khoảng liền trước, cùng độ dài (tháng/quý/năm: kỳ lịch liền trước). */
  truoc_tu: string;
  truoc_den: string;
}

const MAU_NGAY = /^\d{4}-\d{2}-\d{2}$/;
const p2 = (n: number) => String(n).padStart(2, '0');
const ymd = (y: number, m: number, d: number) => `${y}-${p2(m)}-${p2(d)}`;
const cuoi_thang = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();

function cong_thang_so(y: number, m: number, n: number): [number, number] {
  const t = y * 12 + (m - 1) + n;
  return [Math.floor(t / 12), (t % 12) + 1];
}

/**
 * `dash_range_`: khoảng ngày của kỳ và kỳ liền trước. `hom_nay` theo giờ Việt Nam.
 * `tuy`: từ ngày – đến ngày (thiếu thì lấy đầu tháng – hôm nay; đảo ngược thì đổi chỗ);
 * kỳ trước là khoảng cùng số ngày ngay trước `tu`. Kỳ lạ → `m0`.
 */
export function khoang_ky(
  ky: string | undefined,
  hom_nay: string,
  tu0?: string,
  den0?: string,
): KhoangKy {
  const k: KyTongQuan = (KY_TONG_QUAN as readonly string[]).includes(ky ?? '')
    ? (ky as KyTongQuan)
    : 'm0';
  const y = Number(hom_nay.slice(0, 4));
  const m = Number(hom_nay.slice(5, 7));
  if (k === 'tuy') {
    let tu = tu0 && MAU_NGAY.test(tu0) ? tu0 : `${hom_nay.slice(0, 8)}01`;
    let den = den0 && MAU_NGAY.test(den0) ? den0 : hom_nay;
    if (tu > den) [tu, den] = [den, tu];
    const dai = so_ngay_giua(den, tu) + 1;
    return { ky: k, tu, den, truoc_tu: cong_ngay(tu, -dai), truoc_den: cong_ngay(tu, -1) };
  }
  if (k === 'd0') {
    const h = cong_ngay(hom_nay, -1);
    return { ky: k, tu: hom_nay, den: hom_nay, truoc_tu: h, truoc_den: h };
  }
  if (k === 'w0' || k === 'w1') {
    const thu = new Date(`${hom_nay}T00:00:00Z`).getUTCDay(); // 0 = Chủ nhật
    const lui = (thu + 6) % 7; // số ngày từ thứ Hai
    const t2 = cong_ngay(hom_nay, -lui - (k === 'w1' ? 7 : 0));
    return {
      ky: k,
      tu: t2,
      den: cong_ngay(t2, 6),
      truoc_tu: cong_ngay(t2, -7),
      truoc_den: cong_ngay(t2, -1),
    };
  }
  if (k === 'm0' || k === 'm1') {
    const [ya, ma] = cong_thang_so(y, m, k === 'm1' ? -1 : 0);
    const [yb, mb] = cong_thang_so(ya, ma, -1);
    return {
      ky: k,
      tu: ymd(ya, ma, 1),
      den: ymd(ya, ma, cuoi_thang(ya, ma)),
      truoc_tu: ymd(yb, mb, 1),
      truoc_den: ymd(yb, mb, cuoi_thang(yb, mb)),
    };
  }
  if (k === 'q0' || k === 'q1') {
    const dau = Math.floor((m - 1) / 3) * 3 + 1;
    const [yq, mq] = cong_thang_so(y, dau, k === 'q1' ? -3 : 0);
    const [yp, mp] = cong_thang_so(yq, mq, -3);
    const [yc, mc] = cong_thang_so(yq, mq, 2);
    const [ypc, mpc] = cong_thang_so(yp, mp, 2);
    return {
      ky: k,
      tu: ymd(yq, mq, 1),
      den: ymd(yc, mc, cuoi_thang(yc, mc)),
      truoc_tu: ymd(yp, mp, 1),
      truoc_den: ymd(ypc, mpc, cuoi_thang(ypc, mpc)),
    };
  }
  const nam = k === 'y1' ? y - 1 : y;
  return {
    ky: k,
    tu: `${nam}-01-01`,
    den: `${nam}-12-31`,
    truoc_tu: `${nam - 1}-01-01`,
    truoc_den: `${nam - 1}-12-31`,
  };
}

/** `% so kỳ trước`: kỳ trước bằng 0 thì không có phần trăm (null), không chia cho 0. */
export function phan_tram_so_ky_truoc(hien_tai: number, truoc: number): number | null {
  if (!truoc) return null;
  return Math.round(((hien_tai - truoc) / Math.abs(truoc)) * 100);
}

/* ============================ Doanh thu ============================ */

/** Các tháng `YYYY-MM` của kỳ công nợ; năm đủ 12 tháng (`dash_ketQua_:kyM`), khác `thang_cua_ky`. */
export function thang_cua_ky_doanh_thu(ky: string): string[] {
  let m: RegExpExecArray | null;
  if ((m = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(ky))) return [ky];
  if ((m = /^(\d{4})-Q([1-4])$/.exec(ky))) {
    const dau = (Number(m[2]) - 1) * 3;
    return [1, 2, 3].map((i) => `${m![1]}-${p2(dau + i)}`);
  }
  if ((m = /^(\d{4})$/.exec(ky)))
    return Array.from({ length: 12 }, (_, i) => `${m![1]}-${p2(i + 1)}`);
  return [];
}

/** Các tháng `YYYY-MM` mà khoảng `tu..den` chạm vào (kỳ ngắn hơn một tháng vẫn tính cả tháng). */
export function thang_cua_khoang(tu: string, den: string): string[] {
  const out: string[] = [];
  let y = Number(tu.slice(0, 4));
  let m = Number(tu.slice(5, 7));
  const cuoi = den.slice(0, 7);
  for (let g = 0; g < 1200; g++) {
    const k = `${y}-${p2(m)}`;
    if (k > cuoi) break;
    out.push(k);
    [y, m] = cong_thang_so(y, m, 1);
  }
  return out;
}

/**
 * Phần doanh thu phí định kỳ của một dòng công nợ rơi vào khoảng: `so_tien` (chưa VAT) chia đều theo
 * các tháng của kỳ, lấy số tháng trùng với khoảng. Chưa làm tròn: cộng hết rồi làm tròn một lần.
 */
export function phan_bo_doanh_thu(
  so_tien: number,
  ky_cong_no: string,
  tu: string,
  den: string,
): number {
  const thang = thang_cua_ky_doanh_thu(ky_cong_no);
  if (!thang.length) return 0;
  const trong = new Set(thang_cua_khoang(tu, den));
  const trung = thang.filter((t) => trong.has(t)).length;
  return (so_tien * trung) / thang.length;
}

/* ============================ Khách: phục vụ & hoàn thành dịch vụ ============================ */

/** Sự kiện đã gom theo khách (SQL gom, quy tắc ở đây để test được). Ngày `yyyy-MM-dd` hoặc ''. */
export interface DuLieuPhucVu {
  /** Có dịch vụ kế toán đang dùng. */
  ke_toan_dang: boolean;
  /** Từng có dịch vụ kế toán (kể cả đã ngừng). */
  ke_toan_tung: boolean;
  /** Có dịch vụ định kỳ hoặc kế toán đang dùng. */
  dinh_ky_dang: boolean;
  da_mo: number;
  da_mo_pl: number;
  da_tung: boolean;
  da_tung_pl: boolean;
  da_xong: string;
  da_xong_pl: string;
  don_mo: number;
  don_mo_pl: number;
  don_tung: boolean;
  don_tung_pl: boolean;
  don_xong: string;
  don_xong_pl: string;
}

export const DU_LIEU_PHUC_VU_TRONG: DuLieuPhucVu = {
  ke_toan_dang: false,
  ke_toan_tung: false,
  dinh_ky_dang: false,
  da_mo: 0,
  da_mo_pl: 0,
  da_tung: false,
  da_tung_pl: false,
  da_xong: '',
  da_xong_pl: '',
  don_mo: 0,
  don_mo_pl: 0,
  don_tung: false,
  don_tung_pl: false,
  don_xong: '',
  don_xong_pl: '',
};

const lon_nhat = (...a: string[]) => a.reduce((x, y) => (y > x ? y : x), '');

export const KHACH_DA_DONG = ['da_thanh_ly', 'ngung', 'hoan_thanh_dich_vu'] as const;
export const SO_NGAY_HOAN_THANH_MAC_DINH = 30;

/** `kh_vdSoNgay_`: số ngày chờ sau khi xong việc, 0..365, ngoài khoảng hoặc không phải số → 30. */
export function doc_so_ngay_hoan_thanh(gia_tri: string | null | undefined): number {
  const chuoi = (gia_tri ?? '').trim();
  const n = chuoi === '' ? SO_NGAY_HOAN_THANH_MAC_DINH : Math.round(Number(chuoi));
  return Number.isFinite(n) && n >= 0 && n <= 365 ? n : SO_NGAY_HOAN_THANH_MAC_DINH;
}

export interface PhucVuKhach {
  ke_toan: boolean;
  ke_toan_tung: boolean;
  phap_ly: boolean;
  phap_ly_tung: boolean;
  khac: boolean;
}

/** `kh_phucVu_`: khách đang được phục vụ ở mảng nào. */
export function phuc_vu_khach(d: DuLieuPhucVu, hom_nay: string, so_ngay: number): PhucVuKhach {
  const han = cong_ngay(hom_nay, -so_ngay);
  const xong_pl = lon_nhat(d.da_xong_pl, d.don_xong_pl);
  return {
    ke_toan: d.ke_toan_dang,
    ke_toan_tung: d.ke_toan_tung,
    phap_ly: d.da_mo_pl + d.don_mo_pl > 0 || (!!xong_pl && xong_pl >= han),
    phap_ly_tung: d.da_tung_pl || d.don_tung_pl,
    khac: (d.dinh_ky_dang && !d.ke_toan_dang) || d.da_mo - d.da_mo_pl + d.don_mo - d.don_mo_pl > 0,
  };
}

export type NhomKhach = 'dang_hop_tac' | 'tam_dung' | 'hoan_thanh' | 'thanh_ly';
export type MangTongQuan = 'ke_toan' | 'phap_ly';

/** Khách có thuộc mảng không (`inMang`): không chọn mảng thì có. */
export function khach_thuoc_mang(
  mang: MangTongQuan | null,
  pv: PhucVuKhach,
  co_nv_phap_ly: boolean,
): boolean {
  if (!mang) return true;
  return mang === 'phap_ly' ? pv.phap_ly_tung || (co_nv_phap_ly && pv.phap_ly) : pv.ke_toan_tung;
}

/** `bucket`: khách nằm ở nhóm nào của khối "Khách hàng tôi quản lý". */
export function nhom_khach(
  trang_thai: string | null,
  mang: MangTongQuan | null,
  pv: PhucVuKhach,
): NhomKhach {
  if (trang_thai === 'da_thanh_ly' || trang_thai === 'ngung') return 'thanh_ly';
  if (trang_thai === 'tam_dung') return 'tam_dung';
  if (trang_thai === 'hoan_thanh_dich_vu') return 'hoan_thanh';
  if (!mang) return 'dang_hop_tac';
  return (mang === 'phap_ly' ? pv.phap_ly : pv.ke_toan) ? 'dang_hop_tac' : 'hoan_thanh';
}

export interface DeXuatHoanThanh {
  du_dieu_kien: boolean;
  /** Ngày xong gần nhất của dự án / đơn. */
  xong_ngay: string;
  loai: 'giay_phep' | 'vu_viec_khac';
}

/**
 * `kh_htdvDeXuat_`: khách Đang hợp tác, không còn dịch vụ định kỳ, dự án, đơn đang làm, đã từng làm xong
 * và xong cách đây ít nhất `so_ngay` ngày thì đề xuất chuyển "Hoàn thành dịch vụ".
 */
export function de_xuat_hoan_thanh(
  trang_thai: string | null,
  d: DuLieuPhucVu,
  hom_nay: string,
  so_ngay: number,
): DeXuatHoanThanh {
  const xong = lon_nhat(d.da_xong, d.don_xong);
  const loai = d.da_tung_pl || d.don_tung_pl ? 'giay_phep' : 'vu_viec_khac';
  const han = cong_ngay(hom_nay, -so_ngay);
  const du =
    trang_thai === 'dang_hop_tac' &&
    !d.dinh_ky_dang &&
    d.da_mo === 0 &&
    d.don_mo === 0 &&
    !!xong &&
    xong <= han;
  return { du_dieu_kien: du, xong_ngay: xong, loai };
}

/* ============================ Tìm kiếm ============================ */

/** `ux_norm_`: chữ thường, bỏ dấu (đ → d), gọn khoảng trắng. */
export function chuan_hoa_tim(s: string | null | undefined): string {
  return (s ?? '')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

export interface TuKhoaTim {
  tu: string[];
  /** Chỉ chữ số của chuỗi gõ vào; dùng khớp số điện thoại khi ≥ 6 số. */
  so: string;
}

export const TIM_TOI_THIEU = 2;
export const TIM_SO_DIEN_THOAI_TOI_THIEU = 6;

export function tach_tu_khoa_tim(q: string): TuKhoaTim {
  const n = chuan_hoa_tim(q);
  return { tu: n.split(' ').filter(Boolean), so: q.replace(/\D/g, '') };
}

/** `hit`: mọi từ đều có trong văn bản đã chuẩn hóa, hoặc (≥ 6 số) số gõ vào có trong SĐT. */
export function khop_tim(k: TuKhoaTim, van_ban: string, sdt?: string | null): boolean {
  const n = chuan_hoa_tim(van_ban);
  if (k.tu.length && k.tu.every((t) => n.includes(t))) return true;
  return (
    k.so.length >= TIM_SO_DIEN_THOAI_TOI_THIEU && (sdt ?? '').replace(/\D/g, '').includes(k.so)
  );
}
