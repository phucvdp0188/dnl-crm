/**
 * Lương 3P (K25, menu 20): P1 + P2 + phụ cấp + P3 khóa 2 chiều + thưởng ± KPI chất lượng, BHXH, thuế TNCN.
 * Viết lại `Kpi.js:l3p_*` và `kpi_compute_` (bản 3.16.30). Thuần: không I/O.
 *
 * P3 của dự án = đơn giá nhóm khoán, chia theo người làm từng phần việc. Chỉ trả khi dự án hoàn thành VÀ đơn
 * thu đủ (hoặc NCC thu trực tiếp); kỳ trả = tháng của ngày muộn hơn, chưa đủ thì "đang treo".
 */
import {
  ascii_hoa,
  che_do_thang,
  cong_doan_viec,
  doanh_thu_du_an,
  dong_cua_don,
  la_nhan_vien_luong,
  ngay_cuoi_thang,
  ngay_thu_du_don,
  so_sanh_chuoi,
  thang_cua,
  tien_don,
  tim_nguoi,
  tinh_thu_lao_cong_doan,
  tong_so,
  viec_cua_du_an,
  type DieuChinhLuong,
  type DonKpi,
  type DuAnKpi,
  type DuLieuThuLao,
  type PhieuCongDoan,
  type ThamSoCongDoan,
} from './thu-lao-cong-doan.js';

/* ======================= Cấu hình ======================= */

export type LoaiCauHinh3P = 'tham_so' | 'bac_p2' | 'phu_cap' | 'nhom_p3' | 'thuong_chot';

/** Một dòng `CH_Luong3P`. Ô "Có/Không" để trống là `null`. */
export interface DongCauHinh3P {
  loai: LoaiCauHinh3P;
  ma: string;
  ten: string;
  so_tien: number | null;
  /** Bậc P2: số tháng thâm niên · Nhóm P3: từ khóa · Tham số: giá trị chữ. */
  dieu_kien: string;
  tinh_theo_cong: boolean | null;
  dong_bhxh: boolean | null;
  chiu_thue: boolean | null;
  tu_thang: string | null;
  thu_tu: number | null;
  kich_hoat: boolean;
}

export const BIEU_THUE_MAC_DINH = '10000000:5; 30000000:10; 60000000:20; 100000000:30; 0:35';

type Them = Partial<Pick<DongCauHinh3P, 'so_tien' | 'dieu_kien' | 'tinh_theo_cong' | 'dong_bhxh' | 'chiu_thue'>>; // prettier-ignore
const dong = (loai: LoaiCauHinh3P, ma: string, ten: string, o: Them): Omit<DongCauHinh3P, 'thu_tu'> => ({
  loai,
  ma,
  ten,
  so_tien: null,
  dieu_kien: '',
  tinh_theo_cong: null,
  dong_bhxh: null,
  chiu_thue: null,
  tu_thang: null,
  kich_hoat: true,
  ...o,
}); // prettier-ignore
const ts = (ma: string, ten: string, so_tien: number | null, dieu_kien = '') =>
  dong('tham_so', ma, ten, { so_tien, dieu_kien });

/** `l3p_mau_`: cấu hình mặc định của quy chế. */
export const CAU_HINH_3P_MAC_DINH: readonly DongCauHinh3P[] = [
  ts('CHAY_THU', 'Tháng bắt đầu chạy thử song song (yyyy-mm)', null, '2026-10'),
  ts('CHINH_THUC', 'Tháng áp dụng lương 3P chính thức (yyyy-mm)', null, '2026-11'),
  ts('TREO_TU_NGAY', 'Theo dõi dự án / đơn treo phát sinh từ ngày (yyyy-mm-dd)', null, '2025-10-01'),
  ts('P1', 'Lương vị trí P1 – lương cơ bản đóng BHXH', 5310000),
  ts('THU_VIEC_PT', '% lương P1 thời gian thử việc', 85),
  ts('NGAY_CONG', 'Ngày công chuẩn / tháng', 26),
  ts('CHUYEN_CAN', 'Thưởng chuyên cần (đủ công, đi trễ không quá mức)', 300000),
  ts('DI_TRE_TOI_DA', 'Số lần đi trễ tối đa vẫn được chuyên cần', 3),
  ts('CHINH_PT', '% P3 cho người chính (cách cũ: chỉ dùng khi dự án không có bước công việc)', 70),
  ts('CHIA_SOAN_PT', 'Chia P3 – phần Soạn hồ sơ, làm việc với khách (%)', 50),
  ts('CHIA_NOP_PT', 'Chia P3 – phần Nộp hồ sơ, nhận kết quả (%)', 30),
  ts('CHIA_GIAO_PT', 'Chia P3 – phần Thu phí, bàn giao kết quả (%)', 20),
  ts('PHAN_KHONG_3P', 'Phần việc do người không hưởng 3P (quản lý, giám đốc) làm', null, 'Người chính'),
  ts('CHOT_CACH', 'Thưởng tư vấn – chốt hồ sơ: cách tính', null, 'Theo nhóm'),
  ts('CHOT_PT', 'Thưởng tư vấn – chốt: % doanh thu chưa VAT của dự án (khi tính theo %)', 5),
  ts('DON_LE_PT', '% thưởng đơn hàng lẻ (không có dự án) trên doanh thu chưa VAT', 10),
  ts('KPI_THUONG', 'Thưởng KPI chất lượng / tháng (có ít nhất 1 dự án, lỗi trong mức miễn trừ)', 300000),
  ts('KPI_MIEN_LOI', 'Số hồ sơ lỗi được miễn trừ / tháng', 1),
  ts('KPI_TRU', 'Khấu trừ mỗi hồ sơ lỗi vượt mức miễn trừ', 50000),
  ts('BHXH_NV_PT', '% BHXH, BHYT, BHTN người lao động', 10.5),
  ts('BHXH_CT_PT', '% BHXH, BHYT, BHTN công ty đóng', 21.5),
  ts('KPCD_PT', '% kinh phí công đoàn công ty đóng', 2),
  ts('GIAM_TRU_BT', 'Giảm trừ gia cảnh bản thân / tháng', 15500000),
  ts('GIAM_TRU_NPT', 'Giảm trừ mỗi người phụ thuộc / tháng', 6200000),
  ts('BIEU_THUE', 'Biểu thuế TNCN lũy tiến (thu nhập tính thuế đến : thuế suất %)', null, BIEU_THUE_MAC_DINH),
  ts('THUE_10_NGUONG', 'Ngưỡng khấu trừ 10% (thử việc / không ký HĐLĐ từ 3 tháng)', 2000000),
  dong('bac_p2', 'Bậc 1', 'Trợ lý pháp lý (dưới 12 tháng)', { so_tien: 0, dieu_kien: '0', tinh_theo_cong: true, dong_bhxh: true, chiu_thue: true }),
  dong('bac_p2', 'Bậc 2', 'Chuyên viên pháp lý (12 – 36 tháng)', { so_tien: 1000000, dieu_kien: '12', tinh_theo_cong: true, dong_bhxh: true, chiu_thue: true }),
  dong('bac_p2', 'Bậc 3', 'Chuyên viên cao cấp / Quản lý án (trên 36 tháng)', { so_tien: 2000000, dieu_kien: '36', tinh_theo_cong: true, dong_bhxh: true, chiu_thue: true }),
  dong('phu_cap', 'PC_COM', 'Phụ cấp cơm trưa', { so_tien: 730000, tinh_theo_cong: true, dong_bhxh: false, chiu_thue: false }),
  dong('phu_cap', 'PC_XANG', 'Phụ cấp xăng xe đi lại', { so_tien: 600000, tinh_theo_cong: true, dong_bhxh: false, chiu_thue: true }),
  dong('phu_cap', 'PC_DT', 'Phụ cấp điện thoại & trang phục', { so_tien: 400000, tinh_theo_cong: true, dong_bhxh: false, chiu_thue: true }),
  dong('nhom_p3', 'Nhóm 3', 'Nhóm 3 – Chuyên sâu', { so_tien: 400000, dieu_kien: 'giai the, khoa mst, khoa ma so thue, chuyen nhuong von, nhan hieu, shtt, so huu tri tue, fdi, nuoc ngoai, khac quan, khac tinh, chuyen tinh, chuyen quan' }),
  dong('nhom_p3', 'Nhóm 1', 'Nhóm 1 – Cơ bản', { so_tien: 90000, dieu_kien: 'ho kinh doanh, hkd, tam ngung, tamngung, dia gioi hanh chinh, dghc, cn dghc, cccd, can cuoc, ma nganh' }),
  dong('nhom_p3', 'Nhóm 2B', 'Nhóm 2B – Thành lập trọn gói', { so_tien: 250000, dieu_kien: 'thanh lap + khac dau|con dau|moc ten|chu ky so|cks|hoa don dien tu|hddt|bang hieu, tron goi + thanh lap|tlm' }),
  dong('nhom_p3', 'Nhóm 2', 'Nhóm 2 – Tiêu chuẩn', { so_tien: 150000, dieu_kien: 'thanh lap, tlm, doi ten, ten cong ty, doi dia chi, dia chi, tddc, tang von, giam von, von dieu le, nguoi dai dien, dai dien phap luat, ddpl, cdlh, tdtv, bsn, bo sung nganh, thay doi dang ky kinh doanh, thay doi gpkd, dkkd' }),
  dong('thuong_chot', 'Nhóm 1', 'Thưởng tư vấn – chốt hồ sơ Nhóm 1', { so_tien: 30000 }),
  dong('thuong_chot', 'Nhóm 2', 'Thưởng tư vấn – chốt hồ sơ Nhóm 2', { so_tien: 50000 }),
  dong('thuong_chot', 'Nhóm 2B', 'Thưởng tư vấn – chốt hồ sơ Nhóm 2B', { so_tien: 80000 }),
  dong('thuong_chot', 'Nhóm 3', 'Thưởng tư vấn – chốt hồ sơ Nhóm 3', { so_tien: 150000 }),
].map((r, i) => ({ ...r, thu_tu: i + 1 })); // prettier-ignore

export interface CauHinh3P {
  so: (ma: string, mac_dinh: number) => number;
  chu: (ma: string, mac_dinh: string) => string;
  bac: DongCauHinh3P[];
  phu_cap: DongCauHinh3P[];
  nhom: DongCauHinh3P[];
  chot: DongCauHinh3P[];
}

/** `l3p_cfg_`: mỗi (loại, mã) lấy dòng mới nhất còn áp dụng ở `ky`; `ky` rỗng = mọi dòng. */
export function cau_hinh_3p(rows: readonly DongCauHinh3P[], ky: string): CauHinh3P {
  const chon = new Map<string, DongCauHinh3P>();
  for (const r of rows) {
    if (!r.kich_hoat) continue;
    const tu = thang_cua(r.tu_thang);
    if (ky && tu && tu > ky) continue;
    const id = `${r.loai}|${(r.ma || r.ten).trim()}`;
    const cu = chon.get(id);
    if (!cu || (cu.tu_thang ?? '') < tu) chon.set(id, r);
  }
  const ds = [...chon.values()].sort((a, b) => (a.thu_tu || 999) - (b.thu_tu || 999));
  const tham_so = new Map(ds.filter((r) => r.loai === 'tham_so').map((r) => [r.ma.trim(), r]));
  const loc = (loai: LoaiCauHinh3P) => ds.filter((r) => r.loai === loai);
  return {
    so: (ma, mac_dinh) => tham_so.get(ma)?.so_tien ?? mac_dinh,
    chu: (ma, mac_dinh) => tham_so.get(ma)?.dieu_kien.trim() || mac_dinh,
    bac: loc('bac_p2').sort((a, b) => (Number(a.dieu_kien) || 0) - (Number(b.dieu_kien) || 0)),
    phu_cap: loc('phu_cap'),
    nhom: loc('nhom_p3'),
    chot: loc('thuong_chot'),
  };
}

/** `l3p_start_`. */
export function moc_3p(rows: readonly DongCauHinh3P[]): {
  thu: string;
  chinh: string;
  treo: string;
} {
  const c = cau_hinh_3p(rows, '');
  return {
    thu: c.chu('CHAY_THU', '2026-10'),
    chinh: c.chu('CHINH_THUC', '2026-11'),
    treo: c.chu('TREO_TU_NGAY', '2025-10-01'),
  };
}

/** `l3p_ap_`: `'chinh'` · `'thu'` (chạy thử) · `null` = tính theo công đoạn. */
export function che_do_ap_dung(
  dl: Pick<DuLieuThuLao, 'nguoi' | 'che_do'>,
  rows: readonly DongCauHinh3P[],
  nguoi: string,
  ky: string,
): 'chinh' | 'thu' | null {
  const st = moc_3p(rows);
  if (!ky || (ky < st.thu && ky < st.chinh)) return null;
  const u = dl.nguoi.find((x) => x.id === nguoi);
  if (!u || !la_nhan_vien_luong(u)) return null;
  const m = che_do_thang(dl.che_do, nguoi, ky)?.che_do_luong ?? null;
  if (m === 'cong_doan' || m === 'khong_ap_dung') return null;
  if (m !== '3p' && (u.mang === 'ke_toan' || u.vai_tro === 'AD' || u.vai_tro === 'QL')) return null;
  return ky >= st.chinh ? 'chinh' : 'thu';
}

/* ======================= Nhóm P3, chia phần việc, thuế ======================= */

const chuan_3p = (s: unknown) => ` ${ascii_hoa(String(s ?? '').replace(/[_.\-/]/g, ' ')).toLowerCase()} `; // prettier-ignore

/** `l3p_match_`: dấu phẩy = hoặc; trong một vế "+" = và; "|" = một trong các từ. */
export function khop_tu_khoa(dieu_kien: string, van_ban_da_chuan: string): boolean {
  return dieu_kien.split(',').some((ve) => {
    const phan = ve
      .split('+')
      .map((p) =>
        p
          .split('|')
          .map((w) => chuan_3p(w).trim())
          .filter(Boolean),
      )
      .filter((p) => p.length);
    return (
      phan.length > 0 && phan.every((chon) => chon.some((w) => van_ban_da_chuan.includes(` ${w} `)))
    );
  });
}

/** `l3p_nhomAuto_`: nhóm khoán theo tên, mô tả, dịch vụ trên đơn; không khớp thì theo loại dự án. */
export function nhom_p3_tu_dong(
  dl: Pick<DuLieuThuLao, 'dong_don'>,
  nhom: readonly DongCauHinh3P[],
  d: Pick<DuAnKpi, 'ten' | 'mo_ta' | 'loai_da' | 'ma_don'>,
): string {
  const dv = dong_cua_don(dl as DuLieuThuLao, d.ma_don)
    .map((l) => `${l.ten_dv ?? ''} ${l.ma_dv}`)
    .join(' ');
  const tim = (t: string) => nhom.find((r) => khop_tu_khoa(r.dieu_kien, t))?.ma ?? '';
  return tim(chuan_3p([d.ten, d.mo_ta ?? '', dv].join(' '))) || tim(chuan_3p(d.loai_da));
}

/** `l3p_parseChia_`: "Mã = %" → tỷ lệ quy về tổng 100; không đọc được thì `null`. */
export function doc_chia_p3(txt: string | null): Record<string, number> | null {
  const o: Record<string, number> = {};
  let tong = 0;
  for (const x of (txt ?? '').split(/[;\n,]/)) {
    const m = /^\s*([^=:]+?)\s*[=:]\s*([\d.]+)\s*%?\s*$/.exec(x);
    if (!m) continue;
    const v = Number(m[2]) || 0;
    if (v > 0) {
      const ma = m[1]!.trim();
      o[ma] = (o[ma] ?? 0) + v;
      tong += v;
    }
  }
  if (!tong) return null;
  for (const k of Object.keys(o)) o[k] = (o[k]! * 100) / tong;
  return o;
}

/** `l3p_pcRieng_`: phụ cấp riêng, mỗi dòng "Mã = số tiền". */
export function doc_phu_cap_rieng(txt: string | null): Record<string, number> {
  const o: Record<string, number> = {};
  for (const x of (txt ?? '').split(/[;\n]/)) {
    const m = /^\s*([^=:]+?)\s*[=:]\s*([\d.,\s]+)\s*$/.exec(x);
    if (m) o[m[1]!.trim()] = Number(m[2]!.replace(/[.,\s]/g, '')) || 0;
  }
  return o;
}

/** `l3p_thue_`: thuế TNCN lũy tiến; bậc "0:x" là phần còn lại. */
export function thue_luy_tien(thu_nhap_tinh_thue: number, bieu: string): number {
  const bac = bieu
    .split(/[;\n]/)
    .map((x) => x.split(':'))
    .filter((x) => x.length === 2)
    .map(([den, pt]) => ({
      den: Number(den!.replace(/[^\d]/g, '')) || 0,
      pt: Number(pt!.replace(',', '.').replace(/[^\d.]/g, '')) || 0,
    }));
  let truoc = 0;
  let thue = 0;
  for (const b of bac) {
    if (!(thu_nhap_tinh_thue > truoc)) break;
    const tran = b.den > 0 ? b.den : Infinity;
    thue += ((Math.min(thu_nhap_tinh_thue, tran) - truoc) * b.pt) / 100;
    truoc = tran;
  }
  return Math.round(thue);
}

/** `l3p_thangTN_`: số tháng thâm niên tròn. */
export function thang_tham_nien(tu: string | null, den: string): number | null {
  if (!tu) return null;
  const so = (s: string, a: number, b: number) => Number(s.slice(a, b));
  const n =
    (so(den, 0, 4) - so(tu, 0, 4)) * 12 +
    so(den, 5, 7) -
    so(tu, 5, 7) -
    (so(den, 8, 10) < so(tu, 8, 10) ? 1 : 0);
  return Math.max(0, n);
}

/* ======================= Dự án và đơn lẻ ======================= */

const PHAN_VIEC = [
  ['soan', 'Soạn hồ sơ, làm việc với khách', 'CHIA_SOAN_PT', 50],
  ['nop', 'Nộp hồ sơ, nhận kết quả', 'CHIA_NOP_PT', 30],
  ['giao', 'Thu phí, bàn giao kết quả', 'CHIA_GIAO_PT', 20],
] as const;

export interface TyLeChia {
  chia: Record<string, number>;
  phan: Record<string, string[]>;
  chia_tay: boolean;
}

/** `l3p_parts_`: chia tay → theo bước công việc → 70/30 khi dự án không có bước nào. */
export function chia_phan_viec(
  dl: DuLieuThuLao,
  cfg: CauHinh3P,
  d: DuAnKpi,
  chinh: string,
  phoi_hop: string,
): TyLeChia {
  const tay = doc_chia_p3(d.chia_p3);
  if (tay) return { chia: tay, phan: {}, chia_tay: true };
  const theo: Record<'soan' | 'nop' | 'giao', string[]> = { soan: [], nop: [], giao: [] };
  for (const c of viec_cua_du_an(dl, d.code)) {
    if (c.trang_thai === 'huy') continue;
    const st = cong_doan_viec(c);
    const k =
      st === 1
        ? 'soan'
        : st === 2
          ? 'nop'
          : st === 3 || /thu phí|thu tiền|thanh toán|bàn giao/.test(c.tieu_de.toLowerCase())
            ? 'giao'
            : null;
    if (k) theo[k].push(c.nguoi_thuc_hien || chinh);
  }
  const chia: Record<string, number> = {};
  const phan: Record<string, string[]> = {};
  if (!theo.soan.length && !theo.nop.length && !theo.giao.length) {
    if (phoi_hop) {
      const cp = cfg.so('CHINH_PT', 70);
      chia[chinh] = cp;
      chia[phoi_hop] = 100 - cp;
    } else if (chinh) chia[chinh] = 100;
    return { chia, phan, chia_tay: false };
  }
  const tong_w = tong_so(PHAN_VIEC, (x) => cfg.so(x[2], x[3])) || 100;
  for (const [ma, ten, tham_so, mac_dinh] of PHAN_VIEC) {
    const w = (cfg.so(tham_so, mac_dinh) * 100) / tong_w;
    const ds = theo[ma].length ? theo[ma] : [chinh];
    for (const u of ds) {
      if (!u) continue;
      chia[u] = (chia[u] ?? 0) + w / ds.length;
      const p = (phan[u] ??= []);
      if (!p.includes(ten)) p.push(ten);
    }
  }
  return { chia, phan, chia_tay: false };
}

export interface DuAn3P extends TyLeChia {
  ma_da: string;
  ten: string;
  ma_don: string;
  nhom_p3: string;
  nhom_tu_dong: boolean;
  chinh: string;
  xong: string;
  thu: string;
  /** Người tư vấn – chốt. */
  chot: string;
  chot_tay: boolean;
  dt: number;
  /** Ngày đủ cả hai điều kiện (muộn hơn). */
  mo: string;
  huy: boolean;
  so_loi: number;
  con_no: number | null;
}

export interface DonLe {
  ma_don: string;
  ma_kh: string | null;
  ten_kh: string;
  nguoi: string;
  xong: string;
  thu: string;
  mo: string;
  dt: number;
  ten_dv: string;
  con_no: number;
}

/** `l3p_thuDu_`: đơn NCC thu trực tiếp chưa có phiếu thì lấy ngày đăng ký đơn. */
function thu_du_3p(dl: DuLieuThuLao, don: DonKpi | undefined): string {
  if (!don || don.huy) return '';
  const t = ngay_thu_du_don(dl, don.code);
  if (t || !don.ncc_thu_truc_tiep) return t;
  return (don.ngay_dang_ky || don.ngay_tao || '').slice(0, 10);
}

const muon_hon = (a: string, b: string) => (a && b ? (a > b ? a : b) : '');

/** `l3p_files_`: dự án có nhóm khoán P3, và dự án đã xong nhưng chưa nhận được nhóm. */
export function du_an_3p(
  dl: DuLieuThuLao,
  rows: readonly DongCauHinh3P[],
): { du_an: DuAn3P[]; chua_nhom: { ma_da: string; ten: string; chinh: string; xong: string }[] } {
  const cfg = cau_hinh_3p(rows, '');
  const out: DuAn3P[] = [];
  const chua_nhom: { ma_da: string; ten: string; chinh: string; xong: string }[] = [];
  for (const d of dl.du_an) {
    const tay = (d.nhom_p3 ?? '').trim();
    const chinh = d.phu_trach_hs || d.quan_ly || '';
    const phoi_hop = d.thanh_vien_ph && d.thanh_vien_ph !== chinh ? d.thanh_vien_ph : '';
    const xong =
      d.trang_thai === 'hoan_thanh'
        ? (d.ngay_ket_thuc || d.han_hoan_thanh || dl.hom_nay).slice(0, 10)
        : '';
    if (tay === '-') continue;
    const nhom = tay || nhom_p3_tu_dong(dl, cfg.nhom, d);
    if (!nhom) {
      if (xong) chua_nhom.push({ ma_da: d.code, ten: d.ten, chinh, xong });
      continue;
    }
    const don = d.ma_don ? dl.don.find((x) => x.code === d.ma_don) : undefined;
    const thu = (d.ngay_thu_du ?? '').slice(0, 10) || thu_du_3p(dl, don);
    const ma_bg = d.ma_bg || don?.ma_bg;
    const bg = ma_bg ? dl.bao_gia.find((x) => x.code === ma_bg) : undefined;
    let dt = doanh_thu_du_an(dl, d).dt;
    if (!dt && d.ma_don) dt = tien_don(dl, d.ma_don).dt;
    out.push({
      ma_da: d.code,
      ten: d.ten,
      ma_don: d.ma_don ?? '',
      nhom_p3: nhom,
      nhom_tu_dong: !tay,
      chinh,
      xong,
      thu,
      ...chia_phan_viec(dl, cfg, d, chinh, phoi_hop),
      chot: d.nguoi_chot || bg?.nguoi_lap || don?.nguoi_tao || '',
      chot_tay: !!d.nguoi_chot,
      dt,
      mo: muon_hon(xong, thu),
      huy: d.trang_thai === 'huy' || d.khong_tinh_kpi || !!don?.huy,
      so_loi: d.so_loi ?? 0,
      con_no: don ? don.con_lai : null,
    });
  }
  return { du_an: out, chua_nhom };
}

/** `l3p_donLe_`: đơn không gắn dự án nào. */
export function don_le(dl: DuLieuThuLao): DonLe[] {
  const co_da = new Set(dl.du_an.map((d) => d.ma_don));
  const out: DonLe[] = [];
  for (const o of dl.don) {
    if (co_da.has(o.code) || o.huy || o.don_cu) continue;
    const nguoi = o.nguoi_phu_trach || o.nguoi_tao;
    if (!nguoi) continue;
    const m = tien_don(dl, o.code);
    if (!(m.dt > 0)) continue;
    const xong = o.hoan_thanh ? (o.ngay_giao || o.ngay_dang_ky || '').slice(0, 10) : '';
    const thu = thu_du_3p(dl, o);
    out.push({
      ma_don: o.code,
      ma_kh: o.ma_kh,
      ten_kh: o.ten_kh ?? '',
      nguoi,
      xong,
      thu,
      mo: muon_hon(xong, thu),
      dt: m.dt,
      ten_dv: m.dong.map((x) => x.ten_dv).join(', '),
      con_no: o.con_lai,
    });
  }
  return out;
}

/** `l3p_shares_`: phần của người không hưởng 3P trả về người chính, hoặc công ty giữ. */
export function ty_le_huong(
  dl: DuLieuThuLao,
  rows: readonly DongCauHinh3P[],
  f: Pick<DuAn3P, 'chia' | 'chinh'>,
  ky: string,
): { huong: Record<string, number>; khong: Record<string, number> } {
  const ve_chinh = !/công ty/i.test(cau_hinh_3p(rows, ky).chu('PHAN_KHONG_3P', 'Người chính'));
  const huong: Record<string, number> = {};
  const khong: Record<string, number> = {};
  const ap = (u: string) => che_do_ap_dung(dl, rows, u, ky) !== null;
  for (const [u, pt] of Object.entries(f.chia)) {
    if (ap(u)) huong[u] = (huong[u] ?? 0) + pt;
    else {
      khong[u] = pt;
      if (ve_chinh && f.chinh && f.chinh !== u && ap(f.chinh)) {
        huong[f.chinh] = (huong[f.chinh] ?? 0) + pt;
      }
    }
  }
  return { huong, khong };
}

const gia_nhom = (cfg: CauHinh3P, nhom: string) =>
  cfg.nhom.find((x) => x.ma === nhom)?.so_tien ?? 0;

/** `l3p_chotTien_`: thưởng tư vấn – chốt hồ sơ. */
export function thuong_chot(cfg: CauHinh3P, f: Pick<DuAn3P, 'dt' | 'nhom_p3'>): number {
  if (cfg.chu('CHOT_CACH', 'Theo nhóm').includes('%')) {
    return Math.round((f.dt * cfg.so('CHOT_PT', 5)) / 100);
  }
  return cfg.chot.find((x) => x.ma === f.nhom_p3)?.so_tien ?? 0;
}

/* ======================= Phiếu 3P một tháng ======================= */

export interface CongThang {
  nguoi: string;
  ky: string;
  ngay_cong: number | null;
  di_tre: number | null;
  so_loi: number | null;
  ghi_chu: string | null;
}

export type TrangThaiTreo = 'xong_cho_thu' | 'thu_cho_xong';

export interface KhoanTreo {
  loai: 'du_an' | 'tu_van_chot' | 'don_le';
  ma: string;
  ten: string;
  nhom_p3: string | null;
  vai_tro: 'chinh' | 'phoi_hop' | 'tu_van_chot' | 'phu_trach_don';
  ty_le: number;
  phan_viec: string | null;
  tien: number;
  trang_thai: TrangThaiTreo;
  ngay_xong: string;
  ngay_thu: string;
  ma_don: string;
  con_no: number | null;
}

export interface KhoanP3 {
  ma_da: string;
  ten: string;
  ma_don: string;
  nhom_p3: string;
  nhom_tu_dong: boolean;
  vai_tro: 'chinh' | 'phoi_hop';
  ty_le: number;
  phan_viec: string;
  don_gia: number;
  tien: number;
  ngay_xong: string;
  ngay_thu: string;
  ngay: string;
  so_loi: number;
  nguoi_khac: string[];
  canh_bao: string;
}

export interface Phieu3P {
  phuong_phap: '3p';
  ky: string;
  nguoi: string;
  ten: string;
  thu_nghiem: boolean;
  che_do: {
    id: string;
    cap_bac: string;
    bac: string;
    bac_goi_y: string;
    nang_bac: boolean;
    tham_nien: number | null;
    ngay_vao_lam: string;
    thu_viec: boolean;
    dong_bhxh: boolean;
    cach_thue: 'luy_tien' | 'khau_tru_10' | 'khong_khau_tru';
    so_npt: number;
    co_che_do: boolean;
  };
  cong: {
    chuan: number;
    ngay_cong: number;
    di_tre: number;
    so_loi_tay: number;
    so_loi_du_an: number;
    so_loi: number;
    chua_nhap: boolean;
    ghi_chu: string;
  };
  p3: KhoanP3[];
  tu_van_chot: { ma_da: string; ten: string; ma_don: string; nhom_p3: string; doanh_thu: number; tien: number; ngay_xong: string; ngay_thu: string; ngay: string }[]; // prettier-ignore
  don_le: { ma_don: string; ma_kh: string | null; ten_kh: string; ten_dv: string; doanh_thu: number; ty_le: number; tien: number; ngay_xong: string; ngay_thu: string; ngay: string }[]; // prettier-ignore
  treo: KhoanTreo[];
  chua_nhom: { ma_da: string; ten: string; chinh: string; xong: string }[];
  phu_cap: { ma: string; ten: string; muc: number; muc_chung: number; rieng: boolean; tien: number; chiu_thue: boolean; dong_bhxh: boolean }[]; // prettier-ignore
  phu_cap_tat_ca: { ma: string; ten: string; muc_chung: number; muc: number }[];
  dieu_chinh: DieuChinhLuong[];
  so_hs: number;
  tong: {
    p1: number;
    p1_muc: number;
    p2: number;
    p2_muc: number;
    phu_cap: number;
    chuyen_can: number;
    p3: number;
    chot: number;
    don_le: number;
    kpi_thuong: number;
    kpi_tru: number;
    dieu_chinh: number;
    gross: number;
    bhxh_base: number;
    bhxh: number;
    ct_bhxh: number;
    mien_thue: number;
    tnct: number;
    giam_tru: number;
    tntt: number;
    thue: number;
    net: number;
    treo: number;
    /** Lương 3P chi một đợt. */
    dot1: number;
    dot2: number;
    quy_tet: number;
  };
  keys: string[];
}

export interface ThamSo3P {
  dl: DuLieuThuLao;
  cau_hinh: readonly DongCauHinh3P[];
  cong_thang: readonly CongThang[];
  nguoi: string;
  ky: string;
  /** Bảng chạy thử song song: không nhận khoản muộn, không lấy điều chỉnh. */
  thu_nghiem?: boolean;
}

/** `l3p_compute_`. */
export function tinh_luong_3p(p: ThamSo3P): Phieu3P {
  const { dl, nguoi, ky } = p;
  const thu_nghiem = !!p.thu_nghiem;
  const rows = p.cau_hinh;
  const cfg = cau_hinh_3p(rows, ky);
  const st = moc_3p(rows);
  const cd = che_do_thang(dl.che_do, nguoi, ky);
  const cuoi_ky = ngay_cuoi_thang(ky);

  // Tháng 3P đã chốt và khoản đã trả.
  const thang_3p = new Set<string>();
  const da_tra = new Map<string, string>();
  const da_tra_cong_doan = new Set<string>();
  for (const r of dl.chot) {
    if (r.nguoi !== nguoi) continue;
    for (const k of r.keys) {
      const phan = k.split('|');
      if (/^CD\d$/.test(phan[1] ?? '')) da_tra_cong_doan.add(phan[0]!);
      if (r.phuong_phap === '3p') da_tra.set(k, r.ky);
    }
    if (r.phuong_phap === '3p') thang_3p.add(r.ky);
  }
  const thuoc = (ngay: string, key: string) => {
    if (!ngay) return false;
    const k = thang_cua(ngay);
    if (k === ky) return !da_tra.has(key) || da_tra.get(key) === ky;
    // Ghi nhận muộn vào tháng 3P đã chốt chuyển sang tháng này.
    return !thu_nghiem && k < ky && k >= st.chinh && thang_3p.has(k) && !da_tra.has(key);
  };
  const keys: string[] = [];
  const p3: KhoanP3[] = [];
  const treo: KhoanTreo[] = [];
  const chot: Phieu3P['tu_van_chot'] = [];
  const le: Phieu3P['don_le'] = [];
  let so_loi_du_an = 0;

  // Giữ cách so của hệ cũ: thiếu ngày khác "ngày sau cuối kỳ".
  const xet_treo = (x: { xong: string; thu: string }): TrangThaiTreo | null => {
    const a = x.xong ? x.xong <= cuoi_ky : null;
    const b = x.thu ? x.thu <= cuoi_ky : null;
    if (a === b) return null;
    const d0 = a ? x.xong : x.thu;
    return d0 >= st.treo ? (a ? 'xong_cho_thu' : 'thu_cho_xong') : null;
  };

  const { du_an, chua_nhom } = du_an_3p(dl, rows);
  for (const f of du_an) {
    if (f.huy) continue;
    const ky_tra = f.mo ? thang_cua(f.mo) : ky;
    const sh = ty_le_huong(dl, rows, f, ky_tra).huong[nguoi] ?? 0;
    const la_chot = f.chot === nguoi;
    if (!sh && !la_chot) continue;
    const vai = f.chinh === nguoi ? 'chinh' : 'phoi_hop';
    const ty_le = Math.round(sh * 10) / 10;
    const key = `P3|${f.ma_da}|${nguoi}`;
    const key_chot = `CH|${f.ma_da}|${nguoi}`;
    const phan =
      (f.phan[nguoi] ?? []).join(', ') ||
      (f.chia_tay ? 'Chia theo quản lý' : vai === 'chinh' ? 'Người chính' : '');
    const chung = { ma_da: f.ma_da, ten: f.ten, ma_don: f.ma_don, nhom_p3: f.nhom_p3, ngay_xong: f.xong, ngay_thu: f.thu }; // prettier-ignore
    const treo_du_an = { ma: f.ma_da, ten: f.ten, nhom_p3: f.nhom_p3, ngay_xong: f.xong, ngay_thu: f.thu, ma_don: f.ma_don, con_no: f.con_no }; // prettier-ignore
    if (sh) {
      if (f.mo && thuoc(f.mo, key)) {
        const gia = gia_nhom(cau_hinh_3p(rows, ky_tra), f.nhom_p3);
        p3.push({
          ...chung,
          nhom_tu_dong: f.nhom_tu_dong,
          vai_tro: vai,
          ty_le,
          phan_viec: phan,
          don_gia: gia,
          tien: Math.round((gia * sh) / 100),
          ngay: f.mo,
          so_loi: vai === 'chinh' ? f.so_loi : 0,
          nguoi_khac: Object.keys(f.chia).filter((x) => x !== nguoi),
          canh_bao: da_tra_cong_doan.has(f.ma_da)
            ? 'Đã tính thù lao công đoạn (cách cũ) trước đây'
            : '',
        });
        keys.push(key);
        if (vai === 'chinh') so_loi_du_an += f.so_loi;
      } else {
        const tt = xet_treo(f);
        if (tt) {
          treo.push({ ...treo_du_an, loai: 'du_an', vai_tro: vai, ty_le, phan_viec: phan, tien: Math.round((gia_nhom(cfg, f.nhom_p3) * sh) / 100), trang_thai: tt }); // prettier-ignore
        }
      }
    }
    if (la_chot) {
      if (f.mo && thuoc(f.mo, key_chot)) {
        chot.push({ ...chung, doanh_thu: f.dt, tien: thuong_chot(cau_hinh_3p(rows, ky_tra), f), ngay: f.mo }); // prettier-ignore
        keys.push(key_chot);
      } else {
        const tt = xet_treo(f);
        if (tt) {
          treo.push({ ...treo_du_an, loai: 'tu_van_chot', vai_tro: 'tu_van_chot', ty_le: 100, phan_viec: null, tien: thuong_chot(cfg, f), trang_thai: tt }); // prettier-ignore
        }
      }
    }
  }

  const dl_pt = cfg.so('DON_LE_PT', 10);
  for (const o of don_le(dl)) {
    if (o.nguoi !== nguoi) continue;
    const key = `DL|${o.ma_don}|${nguoi}`;
    const tien = Math.round((o.dt * dl_pt) / 100);
    if (o.mo && thuoc(o.mo, key) && o.mo >= st.thu) {
      le.push({ ma_don: o.ma_don, ma_kh: o.ma_kh, ten_kh: o.ten_kh, ten_dv: o.ten_dv, doanh_thu: o.dt, ty_le: dl_pt, tien, ngay_xong: o.xong, ngay_thu: o.thu, ngay: o.mo }); // prettier-ignore
      keys.push(key);
    } else {
      const tt = xet_treo(o);
      if (tt) {
        treo.push({ loai: 'don_le', ma: o.ma_don, ten: o.ten_dv, nhom_p3: null, vai_tro: 'phu_trach_don', ty_le: dl_pt, phan_viec: null, tien, trang_thai: tt, ngay_xong: o.xong, ngay_thu: o.thu, ma_don: o.ma_don, con_no: o.con_no }); // prettier-ignore
      }
    }
  }
  p3.sort((a, b) => so_sanh_chuoi(a.ngay, b.ngay) || so_sanh_chuoi(a.ma_da, b.ma_da));

  // Chấm công, thử việc, bậc P2.
  const cc = p.cong_thang.find((r) => r.ky === ky && r.nguoi === nguoi) ?? null;
  const chuan = cfg.so('NGAY_CONG', 26) || 26;
  const ngay_cong = cc?.ngay_cong ?? chuan;
  const di_tre = cc?.di_tre ?? 0;
  const so_loi_tay = cc?.so_loi ?? 0;
  const ty_cong = Math.min(ngay_cong, chuan) / chuan;
  const thu_viec = !!cd?.thu_viec_den && cd.thu_viec_den.slice(0, 10) >= `${ky}-15`;
  const tham_nien = thang_tham_nien(cd?.ngay_vao_lam ?? null, cuoi_ky);
  const goi_y =
    cfg.bac.filter((b) => tham_nien !== null && (Number(b.dieu_kien) || 0) <= tham_nien).at(-1) ??
    cfg.bac[0] ??
    null;
  const bac = cd?.bac_p2 ? (cfg.bac.find((b) => b.ma === cd.bac_p2) ?? null) : goi_y;
  const nang_bac = !!(cd?.bac_p2 && goi_y && bac && cfg.bac.indexOf(goi_y) > cfg.bac.indexOf(bac));
  const p1_muc = Math.round(
    cfg.so('P1', 5310000) * (thu_viec ? cfg.so('THU_VIEC_PT', 85) / 100 : 1),
  );
  const p2_muc = bac?.so_tien ?? 0;
  const p1 = Math.round(p1_muc * ty_cong);
  const p2 = Math.round(p2_muc * (bac?.tinh_theo_cong === false ? 1 : ty_cong));

  const rieng = doc_phu_cap_rieng(cd?.phu_cap_rieng ?? null);
  const ds_pc: Pick<DongCauHinh3P, 'ma' | 'ten' | 'so_tien' | 'tinh_theo_cong' | 'dong_bhxh' | 'chiu_thue'>[] = [...cfg.phu_cap]; // prettier-ignore
  for (const ma of Object.keys(rieng)) {
    if (!ds_pc.some((r) => r.ma === ma)) {
      ds_pc.push({ ma, ten: ma, so_tien: 0, tinh_theo_cong: true, dong_bhxh: false, chiu_thue: true }); // prettier-ignore
    }
  }
  const muc_pc = (r: (typeof ds_pc)[number]) => (Object.hasOwn(rieng, r.ma) ? rieng[r.ma]! : (r.so_tien ?? 0)); // prettier-ignore
  const phu_cap = ds_pc
    .map((r) => {
      const muc = muc_pc(r);
      return {
        ma: r.ma,
        ten: r.ten,
        muc,
        muc_chung: r.so_tien ?? 0,
        rieng: Object.hasOwn(rieng, r.ma),
        tien: Math.round(muc * (r.tinh_theo_cong === false ? 1 : ty_cong)),
        chiu_thue: r.chiu_thue !== false,
        dong_bhxh: r.dong_bhxh === true,
      };
    })
    .filter((x) => x.muc > 0);
  const pc_tong = tong_so(phu_cap, (x) => x.tien);
  const chuyen_can =
    ngay_cong >= chuan && di_tre <= cfg.so('DI_TRE_TOI_DA', 3) ? cfg.so('CHUYEN_CAN', 300000) : 0;
  const chot_tong = tong_so(chot, (x) => x.tien);
  const p3_tong = tong_so(p3, (x) => x.tien);
  const le_tong = tong_so(le, (x) => x.tien);
  const so_loi = so_loi_tay + so_loi_du_an;
  const mien = cfg.so('KPI_MIEN_LOI', 1);
  const kpi_thuong = p3.length >= 1 && so_loi <= mien ? cfg.so('KPI_THUONG', 300000) : 0;
  const kpi_tru = Math.max(0, so_loi - mien) * cfg.so('KPI_TRU', 50000);
  const dieu_chinh = thu_nghiem
    ? []
    : [...(dl.chot.find((r) => r.nguoi === nguoi && r.ky === ky)?.dieu_chinh ?? [])];
  const dc_tong = tong_so(dieu_chinh, (x) => x.so_tien);
  const gross =
    p1 + p2 + pc_tong + chuyen_can + p3_tong + chot_tong + le_tong + kpi_thuong - kpi_tru + dc_tong;

  // BHXH theo mức hợp đồng: P1 + P2 và phụ cấp đánh dấu đóng.
  const dong_bhxh = cd?.dong_bhxh ?? !thu_viec;
  const bhxh_base = dong_bhxh
    ? p1_muc +
      (bac?.dong_bhxh === false ? 0 : p2_muc) +
      tong_so(
        phu_cap.filter((x) => x.dong_bhxh),
        (x) => x.muc,
      )
    : 0;
  const bhxh = Math.round((bhxh_base * cfg.so('BHXH_NV_PT', 10.5)) / 100);
  const ct_bhxh = Math.round(
    (bhxh_base * (cfg.so('BHXH_CT_PT', 21.5) + cfg.so('KPCD_PT', 2))) / 100,
  );

  // Thuế TNCN.
  const mien_thue = tong_so(
    phu_cap.filter((x) => !x.chiu_thue),
    (x) => x.tien,
  );
  const tnct = Math.max(0, gross - mien_thue);
  const cach_thue = cd?.cach_thue ?? (thu_viec ? 'khau_tru_10' : 'luy_tien');
  const so_npt = cd?.so_npt ?? 0;
  const giam_tru = cfg.so('GIAM_TRU_BT', 15500000) + so_npt * cfg.so('GIAM_TRU_NPT', 6200000);
  let tntt = 0;
  let thue = 0;
  if (cach_thue === 'luy_tien') {
    tntt = Math.max(0, tnct - bhxh - giam_tru);
    thue = thue_luy_tien(tntt, cfg.chu('BIEU_THUE', BIEU_THUE_MAC_DINH));
  } else if (cach_thue === 'khau_tru_10') {
    tntt = tnct;
    thue = tnct >= cfg.so('THUE_10_NGUONG', 2000000) ? Math.round(tnct * 0.1) : 0;
  }
  const net = gross - bhxh - thue;

  return {
    phuong_phap: '3p',
    ky,
    nguoi,
    ten: tim_nguoi(dl, nguoi)?.ten || nguoi,
    thu_nghiem,
    che_do: {
      id: cd?.id ?? '',
      cap_bac: bac ? `${bac.ma} – ${bac.ten}` : '',
      bac: bac?.ma ?? '',
      bac_goi_y: goi_y?.ma ?? '',
      nang_bac,
      tham_nien,
      ngay_vao_lam: cd?.ngay_vao_lam ?? '',
      thu_viec,
      dong_bhxh,
      cach_thue,
      so_npt,
      co_che_do: !!cd,
    },
    cong: {
      chuan,
      ngay_cong,
      di_tre,
      so_loi_tay,
      so_loi_du_an,
      so_loi,
      chua_nhap: !cc,
      ghi_chu: cc?.ghi_chu ?? '',
    },
    p3,
    tu_van_chot: chot,
    don_le: le,
    treo,
    chua_nhom: chua_nhom.filter((x) => x.chinh === nguoi && thang_cua(x.xong) === ky),
    phu_cap,
    phu_cap_tat_ca: ds_pc.map((r) => ({ ma: r.ma, ten: r.ten, muc_chung: r.so_tien ?? 0, muc: muc_pc(r) })), // prettier-ignore
    dieu_chinh,
    so_hs: p3.length,
    tong: {
      p1,
      p1_muc,
      p2,
      p2_muc,
      phu_cap: pc_tong,
      chuyen_can,
      p3: p3_tong,
      chot: chot_tong,
      don_le: le_tong,
      kpi_thuong,
      kpi_tru,
      dieu_chinh: dc_tong,
      gross,
      bhxh_base,
      bhxh,
      ct_bhxh,
      mien_thue,
      tnct,
      giam_tru: cach_thue === 'luy_tien' ? giam_tru : 0,
      tntt,
      thue,
      net,
      treo: tong_so(treo, (x) => x.tien),
      dot1: net,
      dot2: 0,
      quy_tet: 0,
    },
    keys,
  };
}

/** `l3p_staffIds_`: người có thể hưởng lương 3P trong tháng hiện tại. */
export function nguoi_huong_3p(dl: DuLieuThuLao, rows: readonly DongCauHinh3P[]): string[] {
  const ky = thang_cua(dl.hom_nay);
  const st = moc_3p(rows);
  if (ky < st.thu && ky < st.chinh) return [];
  const ids = new Set<string>();
  for (const f of du_an_3p(dl, rows).du_an) {
    for (const u of [f.chinh, ...Object.keys(f.chia), f.chot]) if (u) ids.add(u);
  }
  for (const o of don_le(dl)) if (o.mo && o.mo >= st.thu) ids.add(o.nguoi);
  return [...ids].filter((id) => che_do_ap_dung(dl, rows, id, ky) !== null);
}

export type PhieuLuong = Phieu3P | (PhieuCongDoan & { thu_3p?: Phieu3P });

/**
 * `kpi_compute_`: tháng chính thức → phiếu 3P; còn lại phiếu công đoạn, kèm bảng 3P chạy thử song song
 * (không giữ `keys` của bảng thử).
 */
export function tinh_phieu_luong(
  p: ThamSoCongDoan & Pick<ThamSo3P, 'cau_hinh' | 'cong_thang'>,
): PhieuLuong {
  const mode = che_do_ap_dung(p.dl, p.cau_hinh, p.nguoi, p.ky);
  if (mode === 'chinh') return tinh_luong_3p(p);
  const cd = tinh_thu_lao_cong_doan(p);
  if (mode !== 'thu') return cd;
  return { ...cd, thu_3p: { ...tinh_luong_3p({ ...p, thu_nghiem: true }), keys: [] } };
}
