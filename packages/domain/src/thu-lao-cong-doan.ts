/**
 * Thù lao hồ sơ pháp lý theo công đoạn (K25, menu 20). Viết lại `Kpi.js:kpi_*` (bản 3.16.30), gồm phần dùng
 * chung với lương 3P: nguồn dữ liệu, chế độ lương theo tháng, ngày thu đủ, doanh thu đơn.
 *
 * Thuần: không I/O, không đọc giờ (`hom_nay` truyền vào). Phạm vi nhóm do người gọi đưa vào (ADR-004).
 * Golden: `docs/golden-test-kpi.md`.
 */
import { ngay_trong_thang } from './ky.js';
import type { MangNguoiDung } from './nguoi-dung.js';
import { VAI_TRO_NHAN_VIEN } from './nguoi-dung.js';
import type { MaVaiTro } from './phan-quyen.js';
import { bo_dau } from './web-lead.js';

/* ======================= Nguồn dữ liệu ======================= */

export interface NguoiTinhLuong {
  id: string;
  ten: string;
  vai_tro: MaVaiTro;
  mang: MangNguoiDung;
}

export type CachTinhLuong = '3p' | 'cong_doan' | 'khong_ap_dung';
export type CachThue = 'luy_tien' | 'khau_tru_10' | 'khong_khau_tru';

/** Một dòng `NV_CheDo`. Ô để trống là `null` (khác số 0). */
export interface CheDoLuong {
  id: string;
  nguoi: string;
  tu_thang: string | null;
  cap_bac: string | null;
  luong_cb: number | null;
  luong_hq: number | null;
  dinh_muc: number | null;
  bhxh_pt: number | null;
  tru_khac: number | null;
  quy_tet_pt: number | null;
  phan_tram_nhom: number | null;
  ngay_vao_lam: string | null;
  che_do_luong: CachTinhLuong | null;
  bac_p2: string | null;
  thu_viec_den: string | null;
  dong_bhxh: boolean | null;
  so_npt: number | null;
  cach_thue: CachThue | null;
  /** Mỗi dòng "Mã = số tiền". */
  phu_cap_rieng: string | null;
}

export interface DuAnKpi {
  code: string;
  ten: string;
  mo_ta: string | null;
  loai_da: string | null;
  ma_kh: string | null;
  ma_don: string | null;
  ma_bg: string | null;
  /** `null` = chưa đặt; mảng (kể cả rỗng) = đơn phục vụ nhiều dự án. */
  dong_don: readonly string[] | null;
  gia_tri: number | null;
  trang_thai: string;
  ngay_ket_thuc: string | null;
  han_hoan_thanh: string | null;
  ngay_bat_dau: string | null;
  ngay_tao: string | null;
  ngay_nhan_hs: string | null;
  ngay_thu_du: string | null;
  quan_ly: string | null;
  thanh_vien: readonly string[];
  /** NV pháp lý phụ trách khách của dự án. */
  nv_phap_ly_kh: string | null;
  phu_trach_hs: string | null;
  khong_tinh_kpi: boolean;
  nhom_hs: string | null;
  nhom_p3: string | null;
  thanh_vien_ph: string | null;
  so_loi: number | null;
  nguoi_chot: string | null;
  chia_p3: string | null;
}

export interface ViecKpi {
  code: string;
  ma_du_an: string | null;
  tieu_de: string;
  cong_doan_kpi: string | null;
  trang_thai: string;
  ngay_hoan_thanh: string | null;
  nguoi_thuc_hien: string | null;
  bat_dau: string | null;
  ngay_tao: string | null;
  /** Việc gắn báo cáo thuộc loại ĐKKD / thành lập / thay đổi / giải thể. */
  bao_cao_dkkd: boolean;
}

export interface DonKpi {
  code: string;
  huy: boolean;
  hoan_thanh: boolean;
  ncc_thu_truc_tiep: boolean;
  /** Đơn cũ nhập lại (`[DONCU]`, `[HHCU]`): không tính thưởng đơn lẻ. */
  don_cu: boolean;
  ma_kh: string | null;
  ten_kh: string | null;
  ma_bg: string | null;
  tong_tien: number;
  hoa_hong_ncc: number;
  con_lai: number;
  ngay_dang_ky: string | null;
  ngay_tao: string | null;
  ngay_giao: string | null;
  nguoi_tao: string | null;
  nguoi_phu_trach: string | null;
}

export interface DongDonKpi {
  id: string;
  ma_don: string;
  ma_dv: string;
  ten_dv: string | null;
  so_luong: number | null;
  thanh_tien: number;
  tien_vat: number;
  thanh_tien_nhap: number;
  /** "Giới thiệu – NCC thu trực tiếp". */
  ncc_thu_truc_tiep: boolean;
  hhncc: number;
}

export interface PhieuKpi {
  code: string;
  ma_don: string | null;
  ngay: string;
  so_tien: number;
  loai: 'thu' | 'chi';
  cua_khach: boolean;
  hoa_hong_gioi_thieu: boolean;
}

export interface BaoGiaKpi {
  code: string;
  nguoi_lap: string | null;
  dong: readonly { thanh_tien: number; ncc_thu_truc_tiep: boolean; tuy_chon: boolean }[];
}

export interface DieuChinhLuong {
  ten: string;
  so_tien: number;
  dot: 1 | 2;
  ly_do?: string;
  boi?: string;
  luc?: string;
}

/** Bảng đã chốt của một người trong một tháng: chỉ phần công thức cần đọc lại. */
export interface BangChotLuong {
  nguoi: string;
  ky: string;
  phuong_phap: '3p' | 'cong_doan';
  keys: readonly string[];
  dieu_chinh: readonly DieuChinhLuong[];
}

export interface DuLieuThuLao {
  hom_nay: string;
  nguoi: readonly NguoiTinhLuong[];
  che_do: readonly CheDoLuong[];
  du_an: readonly DuAnKpi[];
  viec: readonly ViecKpi[];
  don: readonly DonKpi[];
  dong_don: readonly DongDonKpi[];
  phieu: readonly PhieuKpi[];
  dich_vu: Readonly<Record<string, { ten: string; hoa_hong_nv: number }>>;
  bao_gia: readonly BaoGiaKpi[];
  chot: readonly BangChotLuong[];
}

/* ======================= Đơn giá ======================= */

export interface DonGiaCongDoan {
  id: string;
  thu_tu: number | null;
  nhom_hs: string;
  ky_hieu: string;
  loai_da: string;
  cach_tinh: 'co_dinh' | 'phan_tram';
  cd1: number | null;
  cd2: number | null;
  cd3: number | null;
  cd4: number | null;
  phan_tram_gia_ban: number | null;
  tran_phan_tram: number | null;
  tu_ngay: string | null;
  kich_hoat: boolean;
}

const don_gia_mac_dinh = (
  thu_tu: number,
  nhom_hs: string,
  ky_hieu: string,
  loai_da: string,
  [cd1, cd2, cd3, cd4]: [number, number, number, number],
  phan_tram_gia_ban = 18,
): DonGiaCongDoan => ({
  id: `TL${String(thu_tu).padStart(3, '0')}`,
  thu_tu,
  nhom_hs,
  ky_hieu,
  loai_da,
  cach_tinh: 'co_dinh',
  cd1,
  cd2,
  cd3,
  cd4,
  phan_tram_gia_ban,
  tran_phan_tram: 20,
  tu_ngay: '2026-01-01',
  kich_hoat: true,
});

/** `kpi_mauMacDinh_`. */
export const DON_GIA_CONG_DOAN_MAC_DINH: readonly DonGiaCongDoan[] = [
  don_gia_mac_dinh(1, 'Thay đổi phức tạp', 'GIAM VON, CDLH, CSH, TDTV, DDPL', '', [80000, 120000, 50000, 80000]), // prettier-ignore
  don_gia_mac_dinh(2, 'Thành lập HKD', 'HKD_TLM, HKD', '', [60000, 90000, 40000, 60000]),
  don_gia_mac_dinh(3, 'Giải thể DN', 'GIAI THE, HDTL, GIAI THE SO', 'Giải thể / tạm ngừng', [100000, 150000, 50000, 100000], 20), // prettier-ignore
  don_gia_mac_dinh(4, 'Tạm ngừng KD', 'TAM NGUNG, TAMNGUNG', '', [40000, 60000, 20000, 40000], 20),
  don_gia_mac_dinh(5, 'Thành lập mới', 'TLM', 'Thành lập doanh nghiệp', [60000, 90000, 40000, 60000]), // prettier-ignore
  don_gia_mac_dinh(6, 'Thay đổi GPKD', 'TDDC, BSN, CN DGHC, TEN', 'Thay đổi đăng ký kinh doanh', [50000, 70000, 30000, 50000]), // prettier-ignore
];

/* ======================= Tiện ích ======================= */

/** `vqr_ascii_`: bỏ dấu, viết hoa, chỉ giữ chữ, số, một khoảng trắng. */
export function ascii_hoa(s: unknown): string {
  return bo_dau(s)
    .toUpperCase()
    .replace(/[^A-Z0-9 ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export const so_sanh_chuoi = (a: string | null | undefined, b: string | null | undefined) =>
  (a ?? '').localeCompare(b ?? '');

export const thang_cua = (ngay: string | null | undefined) => (ngay ?? '').slice(0, 7);
export const trong_thang = (ngay: string | null | undefined, ky: string) =>
  !!ngay && thang_cua(ngay) === ky;

export const tong_so = <T>(ds: readonly T[], lay: (x: T) => number) =>
  ds.reduce((a, x) => a + lay(x), 0);

export const ngay_cuoi_thang = (ky: string) =>
  ngay_trong_thang(Number(ky.slice(0, 4)), Number(ky.slice(5, 7)), 31);

export const la_nhan_vien_luong = (u: Pick<NguoiTinhLuong, 'vai_tro'>) =>
  (VAI_TRO_NHAN_VIEN as readonly string[]).includes(u.vai_tro);

export const tim_nguoi = (dl: DuLieuThuLao, id: string) => dl.nguoi.find((u) => u.id === id);

/** `kpi_cheDo_`: dòng áp dụng gần nhất; ô trống ở dòng mới lấy theo dòng cũ hơn. */
export function che_do_thang(
  che_do: readonly CheDoLuong[],
  nguoi: string,
  ky: string,
): CheDoLuong | null {
  const rows = che_do
    .filter((r) => r.nguoi === nguoi && (!r.tu_thang || r.tu_thang <= ky))
    .sort((a, b) => so_sanh_chuoi(b.tu_thang, a.tu_thang));
  const moi = rows[0];
  if (!moi) return null;
  const out = { ...moi } as Record<string, unknown>;
  for (const r of [...rows].reverse()) {
    for (const [k, v] of Object.entries(r)) if (v !== null && v !== '') out[k] = v;
  }
  out.id = moi.id;
  out.tu_thang = moi.tu_thang;
  return out as unknown as CheDoLuong;
}

/* ======================= Đơn, ngày thu đủ, doanh thu ======================= */

function cong_den_du(phieu: readonly PhieuKpi[], tong: number): string {
  let cong = 0;
  for (const t of phieu) {
    cong += (t.loai === 'chi' ? -1 : 1) * t.so_tien;
    if (cong >= tong - 0.5) return t.ngay.slice(0, 10);
  }
  return '';
}

/** `kpi_hhNccDate_`: ngày công ty nhận đủ hoa hồng NCC của đơn. */
export function ngay_nhan_du_hhncc(dl: DuLieuThuLao, ma_don: string | null): string {
  const d = dl.don.find((x) => x.code === ma_don);
  if (!d || d.huy || !(d.hoa_hong_ncc > 0)) return '';
  return cong_den_du(
    dl.phieu
      .filter((t) => t.ma_don === ma_don && t.hoa_hong_gioi_thieu)
      .sort((a, b) => so_sanh_chuoi(a.ngay, b.ngay)),
    d.hoa_hong_ncc,
  );
}

/** `kpi_paidDate_`: ngày khách trả đủ 100% đơn; đơn chỉ có NCC thu trực tiếp thì theo hoa hồng NCC. */
export function ngay_thu_du_don(dl: DuLieuThuLao, ma_don: string | null): string {
  const d = dl.don.find((x) => x.code === ma_don);
  if (!d || d.huy) return '';
  if (!(d.tong_tien > 0)) return d.hoa_hong_ncc > 0 ? ngay_nhan_du_hhncc(dl, ma_don) : '';
  return cong_den_du(
    dl.phieu
      .filter((t) => t.ma_don === ma_don && t.cua_khach)
      .sort((a, b) => so_sanh_chuoi(a.ngay, b.ngay) || so_sanh_chuoi(a.code, b.code)),
    d.tong_tien,
  );
}

export interface DongUpSell {
  id: string;
  ten_dv: string;
  so_luong: number;
  hoa_hong: number;
  thanh_tien: number;
  /** NCC thu trực tiếp: trả khi công ty nhận đủ hoa hồng NCC. */
  gt: boolean;
}

export interface TienDon {
  dt: number;
  dt_chinh: number;
  von: number;
  vat: number;
  up_sell: DongUpSell[];
  dong: { ten_dv: string; thanh_tien: number; nhap: number; up_sell: boolean; gt: boolean }[];
}

export const dong_cua_don = (dl: DuLieuThuLao, ma_don: string | null) =>
  ma_don ? dl.dong_don.filter((l) => l.ma_don === ma_don) : [];

/** `kpi_money_`: doanh thu, giá vốn, up-sell của đơn. */
export function tien_don(dl: DuLieuThuLao, ma_don: string | null): TienDon {
  const o: TienDon = { dt: 0, dt_chinh: 0, von: 0, vat: 0, up_sell: [], dong: [] };
  for (const l of dong_cua_don(dl, ma_don)) {
    const c = dl.dich_vu[l.ma_dv];
    const sl = l.so_luong || 1;
    const hh = c?.hoa_hong_nv ?? 0;
    const ten = l.ten_dv || c?.ten || l.ma_dv;
    if (l.ncc_thu_truc_tiep) {
      // Doanh thu công ty là hoa hồng NCC.
      const hn = l.hhncc;
      const ten_gt = `${ten} (NCC thu trực tiếp)`;
      o.dt += hn;
      if (hh > 0) {
        o.up_sell.push({ id: l.id, ten_dv: ten_gt, so_luong: sl, hoa_hong: hh * sl, thanh_tien: hn, gt: true }); // prettier-ignore
      }
      o.dong.push({ ten_dv: ten_gt, thanh_tien: hn, nhap: 0, up_sell: hh > 0, gt: true });
      continue;
    }
    const tt = l.thanh_tien;
    o.dt += tt;
    o.vat += l.tien_vat;
    o.von += l.thanh_tien_nhap;
    if (hh > 0) {
      o.up_sell.push({ id: l.id, ten_dv: ten, so_luong: sl, hoa_hong: hh * sl, thanh_tien: tt, gt: false }); // prettier-ignore
    } else o.dt_chinh += tt;
    o.dong.push({ ten_dv: ten, thanh_tien: tt, nhap: l.thanh_tien_nhap, up_sell: hh > 0, gt: false }); // prettier-ignore
  }
  return o;
}

/**
 * `Projects.js:da_doanhThu_` (chỉ doanh thu trước VAT): dòng đơn đã chọn (hoặc chưa dự án nào nhận) → báo giá
 * → tự nhập. `tu_don`: lấy được từ đơn chưa hủy.
 */
export function doanh_thu_du_an(dl: DuLieuThuLao, d: DuAnKpi): { dt: number; tu_don: boolean } {
  const don = dl.don.find((x) => x.code === d.ma_don);
  if (don && !don.huy) {
    const chon = d.dong_don ?? [];
    const da_nhan = new Set(
      chon.length
        ? []
        : dl.du_an
            .filter((x) => x.ma_don === don.code && x.code !== d.code && x.trang_thai !== 'huy')
            .flatMap((x) => x.dong_don ?? []),
    );
    const cua_minh = dong_cua_don(dl, don.code).filter((l) =>
      chon.length ? chon.includes(l.id) : !da_nhan.has(l.id),
    );
    return { dt: tong_so(cua_minh, (l) => (l.ncc_thu_truc_tiep ? l.hhncc : l.thanh_tien)), tu_don: true }; // prettier-ignore
  }
  const bg = dl.bao_gia.find((x) => x.code === d.ma_bg);
  if (bg) {
    const dong = bg.dong.filter((x) => !x.ncc_thu_truc_tiep && !x.tuy_chon);
    return { dt: tong_so(dong, (x) => x.thanh_tien), tu_don: false };
  }
  return { dt: d.gia_tri && d.gia_tri > 0 ? d.gia_tri : 0, tu_don: false };
}

/* ======================= Hồ sơ, công đoạn ======================= */

/** `kpi_rate_`: đơn giá áp dụng cho hồ sơ nhận ngày `ngay`. */
export function don_gia_ap_dung(
  don_gia: readonly DonGiaCongDoan[],
  nhom: string,
  ngay: string,
): DonGiaCongDoan | null {
  const cua_nhom = don_gia.filter((r) => r.kich_hoat && r.nhom_hs === nhom);
  let rows = cua_nhom.filter((r) => !r.tu_ngay || r.tu_ngay <= (ngay || '9999'));
  if (!rows.length) rows = [...cua_nhom];
  return rows.sort((a, b) => so_sanh_chuoi(b.tu_ngay, a.tu_ngay))[0] ?? null;
}

const chuan_ky_hieu = (s: unknown) => ascii_hoa(String(s ?? '').replace(/[_.-]/g, ' '));
export const tach_phay = (s: string) =>
  s
    .split(/[,;]/)
    .map((x) => x.trim())
    .filter(Boolean);

/** `kpi_nhom_`: ô nhóm hồ sơ → ký hiệu trong tên, mô tả, dịch vụ trên đơn → loại dự án. */
export function nhom_ho_so(
  dl: DuLieuThuLao,
  don_gia: readonly DonGiaCongDoan[],
  d: DuAnKpi,
): string {
  if (d.nhom_hs) return d.nhom_hs;
  const rules = don_gia
    .filter((r) => r.kich_hoat)
    .sort((a, b) => (a.thu_tu || 99) - (b.thu_tu || 99));
  const dv = dong_cua_don(dl, d.ma_don)
    .map((l) => `${l.ten_dv ?? ''} ${l.ma_dv}`)
    .join(' ');
  const txt = ` ${chuan_ky_hieu([d.ten, d.mo_ta ?? '', dv].join(' '))} `;
  const da_xet = new Set<string>();
  for (const r of rules) {
    if (da_xet.has(r.nhom_hs)) continue;
    da_xet.add(r.nhom_hs);
    const keys = r.ky_hieu.split(/[,;]/).map(chuan_ky_hieu).filter(Boolean);
    if (keys.some((k) => txt.includes(` ${k} `))) return r.nhom_hs;
  }
  return rules.find((r) => tach_phay(r.loai_da).includes(d.loai_da ?? ''))?.nhom_hs ?? '';
}

/** `kpi_amounts_`: tiền 4 công đoạn. */
export function tien_cong_doan(
  don_gia: DonGiaCongDoan | null,
  gia_ban: number,
): [number, number, number, number] {
  if (!don_gia) return [0, 0, 0, 0];
  const cd = [don_gia.cd1, don_gia.cd2, don_gia.cd3, don_gia.cd4].map((x) => x ?? 0);
  if (don_gia.cach_tinh !== 'phan_tram') return cd as [number, number, number, number];
  const tron_nghin = (x: number) => Math.round(x / 1000) * 1000;
  const tong = tron_nghin((gia_ban * (don_gia.phan_tram_gia_ban || 18)) / 100);
  const pt = cd.some(Boolean) ? cd : [25, 35, 15, 25];
  const [a, b, c] = pt.slice(0, 3).map((p) => tron_nghin((tong * p) / 100)) as [
    number,
    number,
    number,
  ];
  return [a, b, c, tong - a - b - c];
}

/** `kpi_taskStage_`: công đoạn 1–3 của một việc dự án, 0 = không tính. */
export function cong_doan_viec(
  c: Pick<ViecKpi, 'cong_doan_kpi' | 'tieu_de' | 'bao_cao_dkkd'>,
): 0 | 1 | 2 | 3 {
  const v = (c.cong_doan_kpi ?? '').trim();
  if (/^[123]$/.test(v)) return Number(v) as 1 | 2 | 3;
  if (v === '-' || v === '0') return 0;
  const t = c.tieu_de.toLowerCase();
  if (c.bao_cao_dkkd) return 2;
  if (/bàn giao|trả kết quả|giao kết quả/.test(t)) return 3;
  if (/nộp hồ sơ|ra giấy phép|nhận gcn|cổng đkkd/.test(t)) return 2;
  if (/soạn|khách ký|thu thông tin|tư vấn/.test(t)) return 1;
  return 0;
}

export interface CongDoanHoSo {
  xong: boolean;
  ngay: string;
  nguoi: string;
  /** Số việc gắn công đoạn. */
  n: number;
  tu_dong: boolean;
}

export const viec_cua_du_an = (dl: DuLieuThuLao, ma: string) =>
  dl.viec.filter((c) => c.ma_du_an === ma);

/** `kpi_stages_`: thời điểm và người hoàn thành công đoạn 1–3. */
export function cong_doan_ho_so(
  dl: DuLieuThuLao,
  d: DuAnKpi,
): [CongDoanHoSo, CongDoanHoSo, CongDoanHoSo] {
  const tasks = viec_cua_du_an(dl, d.code)
    .filter((c) => c.trang_thai !== 'huy')
    .sort(
      (a, b) =>
        so_sanh_chuoi(a.bat_dau || a.ngay_tao, b.bat_dau || b.ngay_tao) ||
        so_sanh_chuoi(a.code, b.code),
    );
  const [s1, s2, s3] = ([1, 2, 3] as const).map((k) => {
    const list = tasks.filter((c) => cong_doan_viec(c) === k);
    const rong = { ngay: '', nguoi: '', tu_dong: false };
    if (!list.length) {
      // Không có bước gắn công đoạn: xong khi dự án hoàn thành.
      return d.trang_thai === 'hoan_thanh'
        ? { xong: true, ngay: (d.ngay_ket_thuc || dl.hom_nay).slice(0, 10), nguoi: '', n: 0, tu_dong: true } // prettier-ignore
        : { ...rong, xong: false, n: 0 };
    }
    if (list.some((c) => c.trang_thai !== 'hoan_thanh' || !c.ngay_hoan_thanh)) {
      return { ...rong, xong: false, n: list.length };
    }
    const cuoi = [...list]
      .sort((a, b) => so_sanh_chuoi(a.ngay_hoan_thanh, b.ngay_hoan_thanh))
      .at(-1)!;
    return {
      xong: true,
      ngay: cuoi.ngay_hoan_thanh!.slice(0, 10),
      nguoi: cuoi.nguoi_thuc_hien ?? '',
      n: list.length,
      tu_dong: false,
    };
  }) as [CongDoanHoSo, CongDoanHoSo, CongDoanHoSo];
  let c1 = s1;
  let c2 = s2;
  const theo = (s: CongDoanHoSo) => ({ xong: true, ngay: s.ngay, nguoi: s.nguoi, n: 0, tu_dong: true }); // prettier-ignore
  if (!c1.xong && c2.xong && !c1.n) c1 = theo(c2);
  if (!c2.xong && s3.xong && !c2.n) c2 = theo(s3);
  return [c1, c2, s3];
}

/** `kpi_owner_`: người phụ trách hồ sơ. */
export function nguoi_phu_trach_ho_so(
  dl: DuLieuThuLao,
  d: DuAnKpi,
  stages: readonly CongDoanHoSo[],
): string {
  if (d.phu_trach_hs) return d.phu_trach_hs;
  if (d.nv_phap_ly_kh && [d.quan_ly, ...d.thanh_vien].includes(d.nv_phap_ly_kh)) {
    return d.nv_phap_ly_kh;
  }
  if (stages[0]?.nguoi) return stages[0].nguoi;
  const viec = viec_cua_du_an(dl, d.code).find(
    (c) => c.nguoi_thuc_hien && c.nguoi_thuc_hien !== d.quan_ly,
  );
  return viec?.nguoi_thuc_hien ?? d.quan_ly ?? '';
}

export interface HoSoKpi {
  ma_da: string;
  ten: string;
  ma_kh: string | null;
  ma_don: string;
  trang_thai: string;
  nhom_hs: string;
  nhom_tu_dong: boolean;
  ngay_nhan: string;
  chu: string;
  khong_tinh: boolean;
  cong_doan: [CongDoanHoSo, CongDoanHoSo, CongDoanHoSo];
  tien: [number, number, number, number];
  don_gia: string;
  thu_du: string;
  thu_du_hhncc: string;
  dt: number;
  dt_chinh: number;
  von: number;
  vat: number;
  up_sell: DongUpSell[];
  dong: TienDon['dong'];
  nguoi_lap_don: string;
  tran: number;
}

/** `kpi_files_`: mọi hồ sơ pháp lý có nhóm KPI. */
export function ho_so_kpi(dl: DuLieuThuLao, don_gia: readonly DonGiaCongDoan[]): HoSoKpi[] {
  const out: HoSoKpi[] = [];
  for (const d of dl.du_an) {
    const nhom = nhom_ho_so(dl, don_gia, d);
    if (!nhom) continue;
    const stages = cong_doan_ho_so(dl, d);
    const m = tien_don(dl, d.ma_don);
    if (d.dong_don) {
      // Đơn phục vụ nhiều dự án: doanh thu theo dòng dịch vụ của dự án.
      const dx = doanh_thu_du_an(dl, d);
      if (dx.tu_don) m.dt_chinh = Math.min(m.dt_chinh || dx.dt, dx.dt);
    }
    const ngay_nhan = (d.ngay_nhan_hs || d.ngay_bat_dau || d.ngay_tao || '').slice(0, 10);
    const rate = don_gia_ap_dung(don_gia, nhom, ngay_nhan);
    out.push({
      ma_da: d.code,
      ten: d.ten,
      ma_kh: d.ma_kh,
      ma_don: d.ma_don ?? '',
      trang_thai: d.trang_thai,
      nhom_hs: nhom,
      nhom_tu_dong: !d.nhom_hs,
      ngay_nhan,
      chu: nguoi_phu_trach_ho_so(dl, d, stages),
      khong_tinh: d.khong_tinh_kpi || d.trang_thai === 'huy',
      cong_doan: stages,
      tien: tien_cong_doan(rate, m.dt_chinh || d.gia_tri || 0),
      don_gia: rate?.id ?? '',
      thu_du: (d.ngay_thu_du ?? '').slice(0, 10) || ngay_thu_du_don(dl, d.ma_don),
      thu_du_hhncc: m.up_sell.some((x) => x.gt) ? ngay_nhan_du_hhncc(dl, d.ma_don) : '',
      dt: m.dt,
      dt_chinh: m.dt_chinh,
      von: m.von,
      vat: m.vat,
      up_sell: m.up_sell,
      dong: m.dong,
      nguoi_lap_don: dl.don.find((x) => x.code === d.ma_don)?.nguoi_tao ?? '',
      tran: rate?.tran_phan_tram ?? 0,
    });
  }
  return out;
}

/** `kpi_ranks_`: thứ tự hồ sơ trong định mức của người phụ trách, theo tháng nhận. */
export function thu_tu_dinh_muc(
  ho_so: readonly HoSoKpi[],
  chu: string,
  ky: string,
): Map<string, number> {
  return new Map(
    ho_so
      .filter(
        (f) =>
          f.chu === chu && trong_thang(f.ngay_nhan, ky) && !f.khong_tinh && f.cong_doan[0].xong,
      )
      .sort((a, b) => so_sanh_chuoi(a.ngay_nhan, b.ngay_nhan) || so_sanh_chuoi(a.ma_da, b.ma_da))
      .map((f, i) => [f.ma_da, i + 1]),
  );
}

/* ======================= Bảng công đoạn một tháng ======================= */

export interface TienCongDoanDong {
  tien: number;
  tra: number;
  ngay?: string;
  trong_dm?: boolean;
  tu_dong?: boolean;
  /** Công đoạn 4 đang giữ: chờ khách trả đủ. */
  giu?: boolean;
}

export interface DongHoSoThuLao {
  ma_da: string;
  ten: string;
  ma_kh: string | null;
  nhom_hs: string;
  nhom_tu_dong: boolean;
  ngay_nhan: string;
  thu_tu: number;
  vuot: boolean;
  trang_thai: string;
  khong_tinh: boolean;
  cong_doan: (TienCongDoanDong | null)[];
  dt: number;
  dt_chinh: number;
  von: number;
  vat: number;
  lai_gop: number;
  thu_du: string;
  tong: number;
  canh_bao: string;
  ty_le: number | null;
}

export interface PhieuCongDoan {
  phuong_phap: 'cong_doan';
  ky: string;
  nguoi: string;
  ten: string;
  che_do: {
    cap_bac: string;
    luong_cb: number;
    luong_hq: number;
    dinh_muc: number;
    bhxh_pt: number;
    tru_khac: number;
    quy_tet_pt: number;
    phan_tram_nhom: number;
    co_che_do: boolean;
  };
  so_hs: number;
  vuot: number;
  ho_so: DongHoSoThuLao[];
  up_sell: { ma_da: string; ten_da: string; ten_dv: string; so_luong: number; hoa_hong: number; ngay: string }[]; // prettier-ignore
  giu: { ma_da: string; ten: string; nhom_hs: string; tien: number; ma_don: string; con_no: number | null }[]; // prettier-ignore
  tong: {
    cd13: number;
    cd4: number;
    up_sell: number;
    thuong_nhom: number;
    ds_nhom: number;
    giu: number;
    cd_trong_dinh_muc: number;
    dieu_chinh: number;
    gross: number;
    bhxh: number;
    tru_khac: number;
    net: number;
    dot1: number;
    dot2: number;
    quy_tet: number;
    dt: number;
    lai_gop: number;
  };
  dieu_chinh: DieuChinhLuong[];
  /** Khoản đã tính trong bảng này; lưu lại khi chốt để không trả hai lần. */
  keys: string[];
}

export interface ThamSoCongDoan {
  dl: DuLieuThuLao;
  don_gia: readonly DonGiaCongDoan[];
  nguoi: string;
  ky: string;
  /** `scopeUsers_`: chính mình và cấp dưới (Admin: mọi người). Dùng cho % doanh số nhóm. */
  pham_vi: ReadonlySet<string>;
}

/** `kpi_computeCD_`. */
export function tinh_thu_lao_cong_doan(p: ThamSoCongDoan): PhieuCongDoan {
  const { dl, nguoi, ky } = p;
  const files = ho_so_kpi(dl, p.don_gia);
  const cd = che_do_thang(dl.che_do, nguoi, ky);
  const dinh_muc = cd?.dinh_muc || 15;
  const cua_toi = dl.chot.filter((r) => r.nguoi === nguoi);
  const da_tra = new Map(cua_toi.flatMap((r) => r.keys.map((k) => [k, r.ky] as const)));
  const thang_da_chot = new Set(cua_toi.map((r) => r.ky));
  // Thuộc tháng này: ngày trong tháng; hoặc ngày ở tháng đã chốt trước đó mà chưa vào bảng chốt.
  const thuoc = (ngay: string, key: string) => {
    if (!ngay) return false;
    const k = thang_cua(ngay);
    if (k === ky) return !da_tra.has(key) || da_tra.get(key) === ky;
    return k < ky && thang_da_chot.has(k) && !da_tra.has(key);
  };
  const thu_tu = (f: HoSoKpi) =>
    thu_tu_dinh_muc(files, f.chu, thang_cua(f.ngay_nhan)).get(f.ma_da) ?? 0;
  const ho_so: DongHoSoThuLao[] = [];
  const keys: string[] = [];
  const giu: PhieuCongDoan['giu'] = [];
  const up_sell: PhieuCongDoan['up_sell'] = [];
  let cd13 = 0;
  let cd4 = 0;
  let cd_trong = 0;

  for (const f of files) {
    const cua_minh = f.chu === nguoi;
    const r = thu_tu(f);
    const vuot = f.khong_tinh || !r || r > dinh_muc;
    let row: DongHoSoThuLao | null = null;
    const mk = () =>
      (row ??= {
        ma_da: f.ma_da,
        ten: f.ten,
        ma_kh: f.ma_kh,
        nhom_hs: f.nhom_hs,
        nhom_tu_dong: f.nhom_tu_dong,
        ngay_nhan: f.ngay_nhan,
        thu_tu: r,
        vuot,
        trang_thai: f.trang_thai,
        khong_tinh: f.khong_tinh,
        cong_doan: [null, null, null, null],
        dt: f.dt,
        dt_chinh: f.dt_chinh,
        von: f.von,
        vat: f.vat,
        lai_gop: f.dt - f.von,
        thu_du: f.thu_du,
        tong: 0,
        canh_bao: '',
        ty_le: null,
      });

    f.cong_doan.forEach((s, i) => {
      const nguoi_lam = s.nguoi || f.chu;
      const key = `${f.ma_da}|CD${i + 1}|${nguoi}`;
      if (!s.xong || nguoi_lam !== nguoi || !thuoc(s.ngay, key)) return;
      const tien = f.tien[i]!;
      const tra = vuot ? tien : 0;
      const dong = mk();
      dong.cong_doan[i] = { tien, tra, ngay: s.ngay, trong_dm: !vuot, tu_dong: s.tu_dong };
      dong.tong += tra;
      cd13 += tra;
      if (!vuot) cd_trong += tien;
      keys.push(key);
    });

    if (cua_minh) {
      const key4 = `${f.ma_da}|CD4|${nguoi}`;
      const tien4 = f.tien[3];
      if (f.thu_du && thuoc(f.thu_du, key4) && tien4) {
        const dong = mk();
        dong.cong_doan[3] = { tien: tien4, tra: tien4, ngay: f.thu_du };
        dong.tong += tien4;
        cd4 += tien4;
        keys.push(key4);
      } else if (!f.thu_du && f.trang_thai !== 'huy' && f.cong_doan.some((s) => s.xong) && tien4) {
        const don = dl.don.find((x) => x.code === f.ma_don);
        giu.push({
          ma_da: f.ma_da,
          ten: f.ten,
          nhom_hs: f.nhom_hs,
          tien: tien4,
          ma_don: f.ma_don,
          con_no: f.ma_don ? (don?.con_lai ?? 0) : null,
        });
        if (trong_thang(f.ngay_nhan, ky)) mk().cong_doan[3] = { tien: tien4, tra: 0, giu: true };
      }
      if (trong_thang(f.ngay_nhan, ky)) mk();
    }

    // Up-sell trả cho người lập đơn.
    if ((f.nguoi_lap_don || f.chu) === nguoi) {
      for (const l of f.up_sell) {
        const key = `${f.ma_da}|US|${l.id}|${nguoi}`;
        const ngay = l.gt ? f.thu_du_hhncc : f.thu_du;
        if (!ngay || !thuoc(ngay, key)) continue;
        up_sell.push({ ma_da: f.ma_da, ten_da: f.ten, ten_dv: l.ten_dv, so_luong: l.so_luong, hoa_hong: l.hoa_hong, ngay }); // prettier-ignore
        keys.push(key);
      }
    }

    // TypeScript không theo dõi được phép gán trong `mk`.
    const dong = row as DongHoSoThuLao | null;
    if (!dong) continue;
    const tong_tl = tong_so(f.tien, (x) => x);
    if (f.tran && f.dt_chinh && tong_tl > (f.dt_chinh * f.tran) / 100) {
      dong.canh_bao = `Thù lao ${Math.round((tong_tl * 100) / f.dt_chinh)}% giá bán (trần ${f.tran}%)`;
    }
    dong.ty_le = f.dt ? Math.round((tong_tl * 1000) / f.dt) / 10 : null;
    ho_so.push(dong);
  }
  ho_so.sort((a, b) => so_sanh_chuoi(a.ngay_nhan, b.ngay_nhan) || so_sanh_chuoi(a.ma_da, b.ma_da));

  // Trưởng nhóm: % doanh thu chưa VAT các hồ sơ thu đủ trong tháng của người trong nhóm.
  const pct = cd?.phan_tram_nhom ?? 0;
  const ds_nhom = pct
    ? tong_so(
        files.filter((f) => p.pham_vi.has(f.chu) && trong_thang(f.thu_du, ky)),
        (f) => f.dt,
      )
    : 0;
  const thuong_nhom = Math.round((ds_nhom * pct) / 100);
  const dieu_chinh = [...(cua_toi.find((r) => r.ky === ky)?.dieu_chinh ?? [])];
  const dc1 = tong_so(
    dieu_chinh.filter((x) => x.dot !== 2),
    (x) => x.so_tien,
  );
  const dc2 = tong_so(
    dieu_chinh.filter((x) => x.dot === 2),
    (x) => x.so_tien,
  );
  const luong_cb = cd?.luong_cb ?? 0;
  const luong_hq = cd?.luong_hq ?? 0;
  const bhxh_pt = cd?.bhxh_pt ?? 10.5;
  const bhxh = Math.round((luong_cb * bhxh_pt) / 100);
  const tru_khac = cd?.tru_khac ?? 0;
  const quy_tet_pt = cd?.quy_tet_pt ?? 10;
  const up_sell_tong = tong_so(up_sell, (x) => x.hoa_hong);
  const gross = luong_cb + luong_hq + cd13 + cd4 + up_sell_tong + thuong_nhom + dc1 + dc2;
  const nhan_trong_thang = ho_so.filter((x) => trong_thang(x.ngay_nhan, ky));
  const so_hs = thu_tu_dinh_muc(files, nguoi, ky).size;

  return {
    phuong_phap: 'cong_doan',
    ky,
    nguoi,
    ten: tim_nguoi(dl, nguoi)?.ten || nguoi,
    che_do: {
      cap_bac: cd?.cap_bac ?? '',
      luong_cb,
      luong_hq,
      dinh_muc,
      bhxh_pt,
      tru_khac,
      quy_tet_pt,
      phan_tram_nhom: pct,
      co_che_do: !!cd,
    },
    so_hs,
    vuot: Math.max(0, so_hs - dinh_muc),
    ho_so,
    up_sell,
    giu,
    tong: {
      cd13,
      cd4,
      up_sell: up_sell_tong,
      thuong_nhom,
      ds_nhom,
      giu: tong_so(giu, (x) => x.tien),
      cd_trong_dinh_muc: cd_trong,
      dieu_chinh: dc1 + dc2,
      gross,
      bhxh,
      tru_khac,
      net: gross - bhxh - tru_khac,
      dot1: luong_cb + luong_hq + cd13 + dc1 - bhxh - tru_khac,
      dot2: cd4 + up_sell_tong + thuong_nhom + dc2,
      quy_tet: Math.round(((cd13 + cd4 + up_sell_tong) * quy_tet_pt) / 100),
      dt: tong_so(nhan_trong_thang, (x) => x.dt),
      lai_gop: tong_so(nhan_trong_thang, (x) => x.lai_gop),
    },
    dieu_chinh,
    keys,
  };
}
