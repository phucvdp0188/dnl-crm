/**
 * Bảng việc tháng, viết lại `BangViec.js`: cấu hình (`bv_cfg_`, `bv_cfgSave_`), ngữ cảnh và ô (`bv_ctx_`,
 * `bv_*Cell_`), đơn vị và điểm (`bv_compute_`, `bv_score_`, `bv_quality_`, `bv_reviewScore_`, `bv_kpi_`),
 * duyệt (`bv_needReview_`, `bv_reviewer_`, `bv_canReview_`, `bv_onStatus_`, `bv_review_`, `bv_hanDuyet_`),
 * đối chiếu tài khoản (`pm_dcList_`, `pm_dcAssert_`, `pm_tick_`).
 * Điểm đi vào lương nên giữ nguyên thứ tự làm tròn của hệ cũ (Q14). Không so tên vai trò (ADR-004).
 */
import {
  phieu_dong_duoc_qua_bang_viec,
  type CoQuyTrinh,
  type QuyTrinhDuyet,
  type TrangThaiBaoCao,
} from './bao-cao-thue.js';
import { tien_do_checklist } from './cong-viec.js';
import { HANH_DONG_TRA_VE } from './enum-viec-dinh-ky.js';
import { ENUM_NGHIEP_VU } from './enum-nghiep-vu.js';
import { kiem_chua_khoa_so, type BanGhiKhoa } from './khoa-so.js';
import { cong_ngay, ngay_trong_thang, so_ngay_giua } from './ky.js';
import { ngay_lam_viec_ke_tiep } from './lich-lam-viec.js';
import { LoiNghiepVu } from './loi.js';
import {
  BUOC_NHAP_LIEU_MAC_DINH,
  co_tai_khoan,
  dich_vu_dang_hieu_luc,
  tach_tai_khoan,
  type BuocNhapLieu,
  type DichVuCuaKhach,
} from './viec-dinh-ky.js';

/* ======================= Cấu hình ======================= */

export interface SoCauHinh {
  w_cl: number;
  ql_rieng: number;
  ql_nhom: number;
  ql_duyet: number;
  han_duyet: number;
  han_duyet_ngay: number;
  han_pmkt: number;
  tra_ve_toi_da: number;
  ngay_ct: number;
}

/** `BV_CFG_MD`; khóa cũ ở cột thứ hai. */
const KHOA_SO: readonly [keyof SoCauHinh, string, number][] = [
  ['w_cl', 'wCL', 15],
  ['ql_rieng', 'qlRieng', 40],
  ['ql_nhom', 'qlNhom', 40],
  ['ql_duyet', 'qlDuyet', 20],
  ['han_duyet', 'hanDuyet', 3],
  ['han_duyet_ngay', 'hanDuyetNgay', 20],
  ['han_pmkt', 'hanPMKT', 15],
  ['tra_ve_toi_da', 'traVeToiDa', 5],
  ['ngay_ct', 'ngayCT', 10],
];

export interface NhomDiem {
  id: string;
  ten: string;
  w: number;
  bat: boolean;
}

export type LoaiCot = 'ct' | 'hd' | 'phi' | 'tb' | 'ps' | 'mau';

export interface CotBangViec {
  id: string;
  ten: string;
  nhom: string;
  loai: LoaiCot;
  bat: boolean;
  kpi: boolean;
  duyet: boolean;
  mau: string[];
}

/** Cấu hình **đã mở rộng**: lưu nguyên theo `tu_ky` để điểm tháng cũ tái lập được (Q11). */
export interface CauHinhBangViec {
  so: SoCauHinh;
  nhom: NhomDiem[];
  cot: CotBangViec[];
  buoc: BuocNhapLieu[];
  duyet_muc: string[];
  pmkt_mau: string;
  pmkt_tu: string;
  chi_khach: Record<string, string[]>;
}

export const NHOM_DIEM_MAC_DINH: readonly NhomDiem[] = (
  [
    ['thue', 'Thuế & báo cáo', 25],
    ['bhxh', 'BHXH', 10],
    ['ct', 'Chứng từ & hóa đơn', 10],
    ['pmkt', 'Nhập liệu PMKT', 20],
    ['phi', 'Thu phí dịch vụ', 10],
    ['tb', 'Thông báo nộp', 5],
    ['ps', 'Việc phát sinh', 5],
  ] as const
).map(([id, ten, w]) => ({ id, ten, w, bat: true }));

const COT_CO_SAN: readonly [string, string, string][] = [
  ['ct', 'Chứng từ', 'ct'],
  ['hd', 'Hóa đơn tháng', 'ct'],
  ['phi', 'Phí dịch vụ', 'phi'],
  ['tb', 'Thông báo nợ', 'tb'],
  ['ps', 'Việc phát sinh', 'ps'],
];

export const MUC_DUYET_MAC_DINH: readonly string[] = [
  'Doanh thu, thuế GTGT trên sổ khớp tờ khai / bảng kê hóa đơn của kỳ',
  'Số dư tiền gửi khớp sổ phụ ngân hàng; tiền mặt không âm',
  'Công nợ 131 / 331 không có số dư bất thường; tồn kho không âm',
  'Lương, bảo hiểm, khấu hao, phân bổ đã hạch toán đủ (nếu có)',
  'Kết chuyển xong, lãi/lỗ trong kỳ hợp lý',
];

/** Mẫu công việc, phần cần để dựng cột. `chu_ky` null = mẫu không chu kỳ (bỏ qua khi tự gom). */
export interface MauChoBang {
  ma: string;
  ten_viec: string;
  loai_bc: string | null;
  danh_muc: string | null;
  chu_ky: string | null;
  kich_hoat: boolean;
  ap_dung_ky_ke_khai?: string | null;
  han_ngay?: number | null;
  han_cong_thang?: number | null;
}

/** Cấu hình cũ (`BangViec_CauHinh`), giữ nguyên khóa và nhãn của Sheet. */
export interface CauHinhBangViecCu {
  [k: string]: unknown;
  nhom?: { id?: unknown; ten?: unknown; w?: unknown; bat?: boolean }[];
  cot?: {
    id?: string;
    ten?: string;
    nhom?: string;
    bat?: boolean;
    kpi?: boolean;
    duyet?: boolean;
    mau?: string[];
  }[];
  buoc?: { t?: unknown; lv?: string[]; dk?: string; ky?: string; bat?: boolean }[];
  duyetMuc?: unknown[];
  pmktMau?: string;
  pmktTu?: string;
  chiKhach?: Record<string, string[]>;
}

/** `bv_findPmkt_`: mẫu nhập liệu PMKT. */
export function tim_mau_pmkt(mau: readonly MauChoBang[], ma?: string | null): MauChoBang | null {
  const khai = ma ? mau.find((t) => t.ma === ma) : undefined;
  if (khai) return khai;
  const theo_ten = mau.filter(
    (t) => t.chu_ky === 'thang' && /nhập liệu/i.test(`${t.ten_viec} ${t.loai_bc ?? ''}`),
  );
  return theo_ten.sort((a, b) => Number(!a.kich_hoat) - Number(!b.kich_hoat))[0] ?? null;
}

/** `bv_norm_`: tên cột từ tên mẫu (bỏ ngoặc và chữ chỉ chu kỳ). */
export function ten_cot_tu_mau(ten: string): string {
  return ten
    .replace(/\(.*?\)/g, ' ')
    .replace(/(^|\s)(theo\s+)?(tháng|quý|năm|hằng tháng|hàng tháng)(?=\s|$|,)/gi, ' ')
    .replace(/[–-]\s*$/, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** `bv_guess_`: đoán nhóm điểm của mẫu; chuỗi rỗng = không lên bảng. */
function doan_nhom(t: MauChoBang, pmkt: string, mau_ct: string): string {
  if (t.ma === pmkt) return 'pmkt';
  if (t.ma === mau_ct) return 'ct';
  const s = `${t.ten_viec} ${t.loai_bc ?? ''} ${t.danh_muc ?? ''}`.toLowerCase();
  if (t.chu_ky === 'su_vu') return /bhxh|tăng\/giảm lao động/.test(s) ? 'bhxh' : '';
  if (/chứng từ/.test(s)) return 'ct';
  if (/nhập liệu|hạch toán/.test(s)) return 'pmkt';
  if (/nợ thuế|nợ bhxh|nộp thuế|nộp bảo hiểm/.test(s)) return 'tb';
  if (/bhxh|bảo hiểm|lao động/.test(s)) return 'bhxh';
  if (/thu phí|phí dịch vụ/.test(s)) return 'phi';
  if (/thuế|tờ khai|tài chính|quyết toán|bctc|báo cáo/.test(s) || t.loai_bc) return 'thue';
  return 'ps';
}

/** `Bosung.js:bs_noTpl_`: mẫu thông báo nộp thuế / BHXH không thành cột riêng. */
function mau_thong_bao(mau: readonly MauChoBang[]): Set<string> {
  const loai = (ten: string) => {
    if (!/thông báo/i.test(ten)) return '';
    if (/bảo hiểm|bhxh|bhyt|công đoàn|kpcđ/i.test(ten)) return 'NB';
    return /thuế/i.test(ten) ? 'NT' : '';
  };
  const out = new Set<string>();
  for (const l of ['NT', 'NB']) {
    const ds = mau.filter((t) => t.kich_hoat && loai(t.ten_viec) === l);
    const chon = ds.find((t) => t.chu_ky === 'su_vu') ?? ds[0];
    if (chon) out.add(chon.ma);
  }
  return out;
}

const ma_linh_vuc = (nhan: string) => ENUM_NGHIEP_VU.LINH_VUC.ma_cua_nhan[nhan] ?? nhan;

/**
 * `bv_cfg_`: cấu hình cũ + danh sách mẫu → cấu hình đầy đủ. Mẫu chưa xếp cột được tự gom theo tên và nhóm
 * đoán; nhóm và cột gốc luôn có mặt. Dùng khi chuyển dữ liệu và khi lưu cấu hình mới.
 */
export function chuan_hoa_cau_hinh(
  raw: CauHinhBangViecCu,
  mau: readonly MauChoBang[],
  mau_sinh_chung_tu = 'M01',
): CauHinhBangViec {
  const so = {} as SoCauHinh;
  for (const [k, cu, md] of KHOA_SO) {
    const v = raw[cu];
    so[k] = v !== undefined && v !== '' && !Number.isNaN(Number(v)) ? Number(v) : md;
  }
  const mac_dinh = (id: string) => NHOM_DIEM_MAC_DINH.find((g) => g.id === id);
  const nhom: NhomDiem[] = (raw.nhom?.length ? raw.nhom : NHOM_DIEM_MAC_DINH).map((g) => {
    const id = String(g.id);
    const md = mac_dinh(id);
    return {
      id,
      ten: String(g.ten || md?.ten || id),
      w: g.w === undefined || g.w === '' ? (md?.w ?? 0) : Number(g.w) || 0,
      bat: g.bat !== false,
    };
  });
  for (const g of NHOM_DIEM_MAC_DINH) if (!nhom.some((x) => x.id === g.id)) nhom.push({ ...g });

  const theo_ma = new Map(mau.map((t) => [t.ma, t]));
  const pmkt = tim_mau_pmkt(mau, raw.pmktMau)?.ma ?? '';
  const cot: (CotBangViec & { tu_dong?: boolean })[] = [];
  const da_dung = new Set<string>();
  const co_san = (id: string, ten: string, nh: string, bat = true, kpi = true): CotBangViec => ({
    id,
    ten,
    nhom: nh,
    loai: id as LoaiCot,
    bat,
    kpi,
    duyet: false,
    mau: [],
  });
  for (const x of raw.cot ?? []) {
    const goc = COT_CO_SAN.find(([id]) => id === x.id);
    if (goc) {
      cot.push(co_san(goc[0], x.ten || goc[1], x.nhom || goc[2], x.bat !== false, x.kpi !== false));
      continue;
    }
    const ds = (x.mau ?? []).filter((m) => theo_ma.has(m) && !da_dung.has(m));
    if (!ds.length) continue;
    for (const m of ds) da_dung.add(m);
    cot.push({
      id: x.id || `mau:${ds[0]}`,
      ten: x.ten || ten_cot_tu_mau(theo_ma.get(ds[0]!)!.ten_viec),
      nhom: x.nhom || 'ps',
      loai: 'mau',
      mau: ds,
      bat: x.bat !== false,
      kpi: x.kpi !== false,
      duyet: !!x.duyet,
    });
  }
  for (const [id, ten, nh] of COT_CO_SAN) {
    if (!cot.some((x) => x.id === id)) cot.push(co_san(id, ten, nh));
  }
  const bo_qua = mau_thong_bao(mau);
  for (const t of mau) {
    if (da_dung.has(t.ma) || bo_qua.has(t.ma) || !t.chu_ky) continue;
    const g = doan_nhom(t, pmkt, mau_sinh_chung_tu);
    if (!g) continue;
    let ten = ten_cot_tu_mau(t.ten_viec);
    if (ten.length > 28 && ten.indexOf(',') > 8) ten = ten.split(',')[0]!.trim();
    const cung = cot.find(
      (x) => x.tu_dong && x.nhom === g && x.ten.toLowerCase() === ten.toLowerCase(),
    );
    da_dung.add(t.ma);
    if (cung) {
      cung.mau.push(t.ma);
      continue;
    }
    cot.push({
      id: `mau:${t.ma}`,
      ten: t.ma === pmkt ? 'Nhập liệu PMKT' : t.ma === mau_sinh_chung_tu ? 'Nhận chứng từ' : ten,
      nhom: g,
      loai: 'mau',
      mau: [t.ma],
      bat: t.kich_hoat || t.ma === pmkt,
      kpi: true,
      duyet: t.ma === pmkt,
      tu_dong: true,
    });
  }
  const thu_tu = new Map(nhom.map((g, i) => [g.id, i]));
  for (const x of cot) if (!thu_tu.has(x.nhom)) x.nhom = 'ps';
  if (!raw.cot) cot.sort((a, b) => thu_tu.get(a.nhom)! - thu_tu.get(b.nhom)!);

  const buoc: BuocNhapLieu[] = raw.buoc?.length
    ? raw.buoc
        .map((s) => ({
          t: String(s.t || '').slice(0, 200),
          lv: (s.lv ?? []).filter(Boolean).map(ma_linh_vuc),
          dk: (s.dk || '').toLowerCase(),
          ky: s.ky || '',
          bat: s.bat !== false,
        }))
        .filter((s) => s.t)
    : BUOC_NHAP_LIEU_MAC_DINH.map((s) => ({ ...s }));

  return {
    so,
    nhom,
    cot: cot.map((x) => ({
      id: x.id,
      ten: x.ten,
      nhom: x.nhom,
      loai: x.loai,
      bat: x.bat,
      kpi: x.kpi,
      duyet: x.duyet,
      mau: x.mau,
    })),
    buoc,
    duyet_muc: (raw.duyetMuc?.length ? raw.duyetMuc : MUC_DUYET_MAC_DINH)
      .map(String)
      .filter(Boolean),
    pmkt_mau: pmkt,
    pmkt_tu: raw.pmktTu || '',
    chi_khach: raw.chiKhach ?? {},
  };
}

/** `bv_cfgSave_`: ràng buộc khi lưu cấu hình. */
export function kiem_cau_hinh(cfg: {
  nhom: readonly Pick<NhomDiem, 'id' | 'ten' | 'w' | 'bat'>[];
  so: Pick<SoCauHinh, 'w_cl' | 'ql_rieng' | 'ql_nhom' | 'ql_duyet'>;
}): void {
  const ids = new Set<string>();
  for (const g of cfg.nhom) {
    if (ids.has(g.id)) throw new LoiNghiepVu('trung_ma_nhom', `Trùng mã nhóm ${g.id}`);
    ids.add(g.id);
    if (!g.ten.trim()) throw new LoiNghiepVu('thieu_ten_nhom', 'Nhập tên nhóm.');
  }
  const { ql_rieng, ql_nhom, ql_duyet, w_cl } = cfg.so;
  if (ql_rieng + ql_nhom + ql_duyet !== 100) {
    throw new LoiNghiepVu(
      'ty_le_quan_ly',
      'Tỷ lệ điểm quản lý (khách riêng + trung bình nhóm + kiểm tra) phải cộng đủ 100%.',
    );
  }
  const tong = cfg.nhom.filter((g) => g.bat).reduce((a, g) => a + g.w, 0) + w_cl;
  if (Math.round(tong) !== 100) {
    throw new LoiNghiepVu(
      'tong_trong_so',
      `Tổng trọng số các nhóm đang bật + Chất lượng là ${tong}%, cần đúng 100%.`,
    );
  }
}

/** Phần cấu hình sửa được ở màn cài đặt: nhóm điểm, cột và trọng số Chất lượng. */
export interface SuaCauHinhBangViec {
  nhom: readonly NhomDiem[];
  cot: readonly Omit<CotBangViec, 'loai'>[];
  w_cl: number;
}

/**
 * `bv_cfgSave_` phần nhóm và cột: trả cấu hình mới, phần còn lại (bước, mục duyệt, hạn, tỷ lệ điểm quản lý,
 * PMKT) giữ theo `hien_tai`. Chặt hơn hệ cũ: dữ liệu sai thì báo lỗi, không âm thầm bỏ hay tự sửa.
 * `ma_mau` là mã các mẫu việc đang có; mẫu đã nằm trong `hien_tai` vẫn giữ được dù mẫu đã xóa.
 */
export function sua_cau_hinh(
  hien_tai: CauHinhBangViec,
  sua: SuaCauHinhBangViec,
  ma_mau: ReadonlySet<string>,
): CauHinhBangViec {
  const nhom = sua.nhom.map((g) => ({ id: g.id, ten: g.ten.trim(), w: g.w, bat: g.bat }));
  const id_nhom = new Set(nhom.map((g) => g.id));
  for (const g of NHOM_DIEM_MAC_DINH) {
    if (!id_nhom.has(g.id)) {
      throw new LoiNghiepVu('thieu_nhom_goc', `Không xóa được nhóm "${g.ten}", chỉ tắt.`);
    }
  }
  const so = { ...hien_tai.so, w_cl: sua.w_cl };
  kiem_cau_hinh({ nhom, so });

  const mau_cu = new Set(hien_tai.cot.flatMap((x) => x.mau));
  const id_cot = new Set<string>();
  const da_xep = new Set<string>();
  const cot = sua.cot.map((x): CotBangViec => {
    const ten = x.ten.trim();
    if (id_cot.has(x.id)) throw new LoiNghiepVu('trung_ma_cot', `Trùng mã cột ${x.id}`);
    id_cot.add(x.id);
    if (!ten) throw new LoiNghiepVu('thieu_ten_cot', 'Nhập tên cột.');
    if (!id_nhom.has(x.nhom)) {
      throw new LoiNghiepVu('nhom_khong_ton_tai', `Cột "${ten}" thuộc nhóm không có.`);
    }
    const chung = { id: x.id, ten, nhom: x.nhom, bat: x.bat, kpi: x.kpi };
    if (COT_CO_SAN.some(([id]) => id === x.id)) {
      if (x.mau.length) {
        throw new LoiNghiepVu('cot_goc_co_mau', `Cột gốc "${ten}" không gắn mẫu việc.`);
      }
      return { ...chung, loai: x.id as LoaiCot, duyet: false, mau: [] };
    }
    if (!x.mau.length) {
      throw new LoiNghiepVu('cot_thieu_mau', `Cột "${ten}" cần ít nhất một mẫu việc.`);
    }
    for (const m of x.mau) {
      if (!ma_mau.has(m) && !mau_cu.has(m)) {
        throw new LoiNghiepVu('mau_khong_ton_tai', `Không có mẫu việc ${m}.`);
      }
      if (da_xep.has(m)) {
        throw new LoiNghiepVu('mau_trung_cot', `Mẫu việc ${m} chỉ nằm được ở một cột.`);
      }
      da_xep.add(m);
    }
    return { ...chung, loai: 'mau', duyet: x.duyet, mau: [...x.mau] };
  });
  for (const [id, ten] of COT_CO_SAN) {
    if (!id_cot.has(id)) {
      throw new LoiNghiepVu('thieu_cot_goc', `Không xóa được cột "${ten}", chỉ tắt.`);
    }
  }
  return { ...hien_tai, so, nhom, cot };
}

/** `c.mauCot`: mẫu → cột (kể cả cột đang tắt). */
export function cot_cua_mau(
  cfg: Pick<CauHinhBangViec, 'cot'>,
  ma_mau: string | null | undefined,
): CotBangViec | null {
  if (!ma_mau) return null;
  return [...cfg.cot].reverse().find((x) => x.mau.includes(ma_mau)) ?? null;
}

/* ======================= Việc trong tháng và ô (G8) ======================= */

export interface MucLichSuDuyet {
  hd: 'gui' | 'xn' | 'tl' | 'mo' | 'khoa' | (string & {});
  at: string;
  u: string;
  ly?: string | null;
}

export interface ViecBang {
  code: string;
  ma_kh: string | null;
  tieu_de: string;
  ma_mau: string | null;
  han: string | null;
  trang_thai: string;
  tien_do: number | null;
  checklist: readonly { xong: boolean }[];
  nguoi_thuc_hien: string | null;
  ngay_gui_duyet: string | null;
  ngay_hoan_thanh: string | null;
  lich_su_duyet: readonly MucLichSuDuyet[];
  /** Mã khoản nợ thuế / BH mà việc này thông báo. */
  khoan_no: readonly string[];
  du_an: boolean;
  bao_cao: { ngay_nop_cq: string | null; tinh_trang_ps: string | null } | null;
}

export interface ViecTrongThang {
  viec: ViecBang;
  /** Việc tồn từ tháng trước: vẫn hiện, không chấm điểm. */
  ton: boolean;
}

const ngay10 = (s: string | null | undefined) => (s ?? '').slice(0, 10);

/** `bv_doneDate_`: ngày dùng để chấm đúng hạn (gửi duyệt · nộp cơ quan · hoàn thành); rỗng = chưa xong. */
export function ngay_xong(t: ViecBang): string {
  if (t.trang_thai === 'cho_duyet' && t.ngay_gui_duyet) return ngay10(t.ngay_gui_duyet);
  if (t.trang_thai !== 'hoan_thanh') return '';
  return ngay10(t.bao_cao?.ngay_nop_cq || t.ngay_hoan_thanh);
}

const cuoi_thang = (ky: string) =>
  ngay_trong_thang(Number(ky.slice(0, 4)), Number(ky.slice(5, 7)), 31);

/** `bv_ctx_`: việc có hạn trong tháng `ky`, cộng việc tồn. Tháng tương lai không kéo việc tồn. */
export function viec_trong_thang(
  viec: readonly ViecBang[],
  ky: string,
  hom_nay: string,
): ViecTrongThang[] {
  const d0 = `${ky}-01`;
  const d1 = cuoi_thang(ky);
  const out: ViecTrongThang[] = [];
  for (const t of viec) {
    const h = t.han ?? '';
    if (t.du_an && !t.ma_kh) continue;
    const trong = h >= d0 && h <= d1;
    let ton = false;
    if (h && h < d0) {
      const xong = t.trang_thai === 'huy' ? h : ngay_xong(t);
      ton = !xong || xong >= d0;
    }
    if (!trong && (!ton || d0 > hom_nay)) continue;
    out.push({ viec: t, ton: !trong });
  }
  return out;
}

/** `bv_colOf_`. */
export function cot_cua_viec(t: ViecBang, cfg: Pick<CauHinhBangViec, 'cot'>): string {
  if (t.khoan_no.length) return 'tb';
  const x = cot_cua_mau(cfg, t.ma_mau);
  return x?.bat ? x.id : 'ps';
}

export type TrangThaiO =
  | 'over7'
  | 'over'
  | 'ret'
  | 'soon'
  | 'todo'
  | 'doing'
  | 'wait'
  | 'late'
  | 'done'
  | 'kps'
  | 'q'
  | 'na';

/** `BV_SEV`: số lớn hơn là nặng hơn. */
export const MUC_NANG: Readonly<Record<TrangThaiO, number>> = {
  over7: 11,
  over: 10,
  ret: 9,
  soon: 8,
  todo: 7,
  doing: 6,
  wait: 5,
  late: 4,
  done: 3,
  kps: 2,
  q: 1,
  na: 0,
};

/** `done` = đã làm xong; `ok` true / false là đạt / trễ, null = chưa tới hạn. */
export interface DonViKpi {
  done: boolean;
  ok: boolean | null;
  /** Đơn vị nợ phí cũ quá 30 ngày. */
  cu?: boolean;
}

export interface OBang {
  st: TrangThaiO;
  han?: string;
  /** Số ngày trễ so với hạn (đã xong hoặc đã gửi duyệt). */
  tre?: number;
  /** Việc chưa xong: số ngày còn lại (âm = quá hạn). */
  con_lai_ngay?: number;
  ngay_xong?: string;
  /** Đã có quản lý xác nhận. */
  xac_nhan?: boolean;
  /** Vì sao ở trạng thái chờ. */
  cho?: 'duyet' | 'khach';
  /** Checklist hoặc số dòng đã xong / tổng. */
  xong?: number;
  tong?: number;
  ma_viec?: string;
  ton?: boolean;
}

const khong_phat_sinh = (t: ViecBang) =>
  t.trang_thai === 'huy' || t.bao_cao?.tinh_trang_ps === 'khong_phat_sinh';

/** `bv_taskCell_`. */
export function o_cong_viec(o: ViecTrongThang, hom_nay: string): OBang {
  const t = o.viec;
  const han = t.han ?? '';
  const cell: OBang = { st: 'na', han, ma_viec: t.code, ton: o.ton };
  if (t.checklist.length) {
    cell.xong = t.checklist.filter((i) => i.xong).length;
    cell.tong = t.checklist.length;
  }
  if (khong_phat_sinh(t)) return { ...cell, st: 'kps' };
  const xong = ngay_xong(t);
  const tre = xong && han && xong > han ? so_ngay_giua(xong, han) : undefined;
  if (t.trang_thai === 'hoan_thanh') {
    return {
      ...cell,
      st: tre === undefined ? 'done' : 'late',
      tre,
      ngay_xong: xong,
      xac_nhan: t.lich_su_duyet.some((e) => e.hd === 'xn'),
    };
  }
  if (t.trang_thai === 'cho_duyet') return { ...cell, st: 'wait', cho: 'duyet', tre };
  if (t.trang_thai === 'cho_khach_bo_sung') return { ...cell, st: 'wait', cho: 'khach' };
  const d = han ? so_ngay_giua(han, hom_nay) : 99;
  cell.con_lai_ngay = d;
  if (d < 0) return { ...cell, st: -d > 7 ? 'over7' : 'over' };
  if (t.lich_su_duyet.at(-1)?.hd === 'tl') return { ...cell, st: 'ret' };
  if (d <= 3) return { ...cell, st: 'soon' };
  const dang = t.trang_thai === 'dang_lam' || (t.tien_do ?? 0) > 0;
  return { ...cell, st: dang ? 'doing' : 'todo' };
}

/** `bv_worst_`: ô nặng nhất; bằng nhau thì lấy ô đứng trước. */
export function muc_nang_nhat<T extends { st: TrangThaiO }>(cac_o: readonly T[]): T | null {
  let w: T | null = null;
  for (const c of cac_o) if (!w || MUC_NANG[c.st] > MUC_NANG[w.st]) w = c;
  return w;
}

/** `bv_taskUnit_`: null = việc không được chấm (tồn, không phát sinh, chờ khách). */
export function don_vi_cua_viec(o: ViecTrongThang, hom_nay: string): DonViKpi | null {
  const t = o.viec;
  if (o.ton || khong_phat_sinh(t) || t.trang_thai === 'cho_khach_bo_sung') return null;
  const han = t.han ?? '';
  const xong = ngay_xong(t);
  if (xong) return { done: true, ok: !han || xong <= han };
  return { done: false, ok: han && han < hom_nay ? false : null };
}

/* ======================= Ô dữ liệu (G9) ======================= */

type ODuLieu = OBang & { don_vi: DonViKpi[] };

const KHONG_CO: ODuLieu = { st: 'na', don_vi: [] };

const tre_so_voi_hom_nay = (han: string, hom_nay: string) => so_ngay_giua(han, hom_nay);

/** Hạn thu chứng từ và nhập hóa đơn của kỳ trước: ngày `ngay_ct` của tháng đang xem. */
export function han_chung_tu(ky: string, ngay_ct: number): string {
  return ngay_trong_thang(Number(ky.slice(0, 4)), Number(ky.slice(5, 7)), ngay_ct || 10);
}

/** `bv_ctCell_`: `dong` là hồ sơ chứng từ kỳ trước của khách. */
export function o_chung_tu(
  dong: readonly { trang_thai: string; ngay_nhan: string | null }[],
  ky: string,
  hom_nay: string,
  ngay_ct: number,
): ODuLieu {
  if (!dong.length) return { ...KHONG_CO };
  const xong = dong.filter(
    (r) => r.trang_thai === 'da_nhan' || r.trang_thai === 'khong_phat_sinh',
  ).length;
  const han = han_chung_tu(ky, ngay_ct);
  const cell = { han, xong, tong: dong.length };
  if (xong === dong.length) {
    const cuoi = dong
      .map((r) => r.ngay_nhan ?? '')
      .sort()
      .at(-1)!;
    const tre = cuoi && cuoi > han ? so_ngay_giua(cuoi, han) : undefined;
    return {
      ...cell,
      st: tre === undefined ? 'done' : 'late',
      tre,
      don_vi: [{ done: true, ok: tre === undefined }],
    };
  }
  const d = tre_so_voi_hom_nay(han, hom_nay);
  return {
    ...cell,
    st: d < 0 ? (-d > 7 ? 'over7' : 'over') : d <= 3 ? 'soon' : 'doing',
    con_lai_ngay: d,
    don_vi: [{ done: false, ok: d < 0 ? false : null }],
  };
}

/** `bv_hdCell_`: `so_hoa_don` null = chưa nhập số hóa đơn kỳ trước. */
export function o_hoa_don(
  so_hoa_don: number | null,
  ky: string,
  hom_nay: string,
  ngay_ct: number,
): ODuLieu & { so_hoa_don?: number } {
  const han = han_chung_tu(ky, ngay_ct);
  if (so_hoa_don !== null) {
    return { st: 'done', han, so_hoa_don, don_vi: [{ done: true, ok: true }] };
  }
  const d = tre_so_voi_hom_nay(han, hom_nay);
  return {
    st: d < 0 ? (-d > 7 ? 'over7' : 'over') : d <= 3 ? 'soon' : 'todo',
    han,
    con_lai_ngay: d,
    don_vi: [{ done: false, ok: d < 0 ? false : null }],
  };
}

export interface CongNoBang {
  ky: string;
  han_tt: string | null;
  han_gia_han: string | null;
  trang_thai: string;
  tong_tien: number;
  con_lai: number;
}

export type OPhi = ODuLieu & {
  con_lai?: number;
  no_cu?: boolean;
  so_gia_han?: number;
  /** Ô quý: ngày sẽ thu. */
  thu_ngay?: string;
};

/**
 * `bv_phiCell_`: tối đa một đơn vị cho khoản đến hạn trong tháng và một đơn vị cho nợ cũ quá 30 ngày;
 * khoản đang được gia hạn sang tháng sau không tính.
 */
export function o_phi(cong_no: readonly CongNoBang[], ky: string, hom_nay: string): OPhi {
  const d0 = `${ky}-01`;
  const d1 = cuoi_thang(ky);
  const tat_ca = cong_no.filter((r) => r.trang_thai !== 'cho_so_lieu' && r.tong_tien > 0);
  const han = (r: CongNoBang) => {
    const h = r.han_tt ?? '';
    const g = r.han_gia_han ?? '';
    return g && g > h ? g : h;
  };
  const trong_thang = (d: string | null) => !!d && d >= d0 && d <= d1;
  const da_thu = (r: CongNoBang) => r.trang_thai === 'da_thu' || !(r.con_lai > 0);
  const rows = tat_ca.filter((r) => trong_thang(r.han_tt) || trong_thang(r.han_gia_han));
  const cat = hom_nay < d1 ? hom_nay : d1;
  const cu =
    d0 > hom_nay
      ? []
      : tat_ca.filter((r) => {
          const d = han(r);
          return d && d < d0 && !da_thu(r) && !rows.includes(r) && so_ngay_giua(cat, d) > 30;
        });
  const gia_han = rows.filter((r) => !da_thu(r) && r.han_gia_han && han(r) > d1);
  const con = rows.filter((r) => !da_thu(r) && !gia_han.includes(r));
  const qua = con.filter((r) => han(r) < hom_nay);
  const don_vi: DonViKpi[] = [];
  if (rows.length) {
    if (qua.length) don_vi.push({ done: false, ok: false });
    else if (con.length) don_vi.push({ done: false, ok: null });
    else if (!gia_han.length) don_vi.push({ done: true, ok: true });
  }
  if (cu.length) don_vi.push({ done: false, ok: false, cu: true });

  if (!rows.length && !cu.length) {
    const sap_thu = tat_ca
      .filter(
        (r) =>
          !da_thu(r) && (r.han_tt ?? '') > d1 && (/^\d{4}-\d{2}$/.test(r.ky) ? r.ky <= ky : true),
      )
      .map(han)
      .sort()[0];
    return sap_thu ? { st: 'q', han: sap_thu, thu_ngay: sap_thu, don_vi } : { ...KHONG_CO };
  }
  const cell = {
    han: [...rows, ...cu].map(han).sort()[0] ?? '',
    con_lai: [...con, ...cu].reduce((a, r) => a + r.con_lai, 0),
    so_gia_han: gia_han.length,
    don_vi,
  };
  if (qua.length || cu.length) {
    return { ...cell, st: cu.length ? 'over7' : 'over', no_cu: cu.length > 0 };
  }
  if (con.length) {
    const d = so_ngay_giua(con.map(han).sort()[0]!, hom_nay);
    return { ...cell, st: d <= 3 ? 'soon' : 'todo' };
  }
  return { ...cell, st: gia_han.length ? 'wait' : 'done' };
}

export interface KhoanNoBang {
  id: string;
  han_nop: string | null;
  trang_thai: string | null;
  so_phai_nop: number;
  con_no: number;
}

/** Việc / email dùng để biết khoản nợ đã được thông báo cho khách ngày nào. */
export interface ViecThongBao {
  khoan_no: readonly string[];
  trang_thai: string;
  ngay_hoan_thanh: string | null;
  /** Ngày gửi email đầu tiên gắn việc (`CV_EmailKH`). */
  ngay_email: string | null;
}

/** `bv_tbCell_`: `khoan` là nợ thuế / BH của khách. */
export function o_thong_bao(
  khoan: readonly KhoanNoBang[],
  viec: readonly ViecThongBao[],
  ky: string,
  hom_nay: string,
): ODuLieu {
  const d0 = `${ky}-01`;
  const d1 = cuoi_thang(ky);
  const rows = khoan.filter(
    (r) =>
      (r.han_nop ?? '') >= d0 &&
      (r.han_nop ?? '') <= d1 &&
      r.trang_thai !== 'da_chuyen_ky_sau' &&
      (r.so_phai_nop > 0 || r.con_no > 0),
  );
  if (!rows.length) return { ...KHONG_CO };
  const don_vi: DonViKpi[] = [];
  let da_bao = 0;
  for (const r of rows) {
    let ngay = '';
    for (const t of viec.filter((v) => v.khoan_no.includes(r.id))) {
      const xong = t.trang_thai === 'hoan_thanh' ? ngay10(t.ngay_hoan_thanh) : '';
      for (const v of [xong, ngay10(t.ngay_email)]) if (v && (!ngay || v < ngay)) ngay = v;
    }
    if (ngay) {
      da_bao++;
      don_vi.push({ done: true, ok: ngay <= r.han_nop! });
    } else if (r.trang_thai === 'da_nop_du') da_bao++;
    else don_vi.push({ done: false, ok: r.han_nop! < hom_nay ? false : null });
  }
  const han = rows.map((r) => r.han_nop!).sort()[0]!;
  const tre = don_vi.some((u) => u.ok === false);
  let st: TrangThaiO;
  if (da_bao === rows.length) st = tre ? 'late' : 'done';
  else if (tre) st = 'over';
  else st = so_ngay_giua(han, hom_nay) <= 3 ? 'soon' : 'todo';
  return { st, han, xong: da_bao, tong: rows.length, don_vi };
}

/** `bv_qCell_`: khách kê khai quý, tháng không có tờ khai quý của cột → hiện hạn quý sắp tới (chưa lùi ngày). */
export function o_quy(
  cot: CotBangViec,
  ky_ke_khai: string | null,
  mau: ReadonlyMap<string, MauChoBang>,
  ky: string,
): OBang | null {
  if (ky_ke_khai !== 'quy' || cot.loai !== 'mau') return null;
  const q = cot.mau
    .map((m) => mau.get(m))
    .find((t) => t && (t.chu_ky === 'quy' || t.ap_dung_ky_ke_khai === 'quy') && t.kich_hoat);
  if (!q) return null;
  const y = Number(ky.slice(0, 4));
  const m = Number(ky.slice(5, 7));
  if ([1, 4, 7, 10].includes(m)) return null;
  const thang = y * 12 + (m - 1) + (3 - ((m - 1) % 3)) + (q.han_cong_thang || 0);
  const han = ngay_trong_thang(Math.floor(thang / 12), (thang % 12) + 1, q.han_ngay || 31);
  return { st: 'q', han };
}

/* ======================= Bảng của một nhân viên và điểm (G11) ======================= */

export type LoaiKhachBang = 'kt' | 'ngung' | 'gp';

/** `Auth.js:NHOM_KT_MACDINH`. */
export const NHOM_DV_KHACH_KE_TOAN: readonly string[] = ['ke_toan', 'thue', 'bao_hiem'];

/**
 * `kh_keToan_` + `bv_loaiKH_`: `kt` đang dùng dịch vụ kế toán · `ngung` từng dùng · `gp` chỉ giấy phép.
 * `ngay` là ngày cuối tháng đang xem.
 */
export function loai_khach_bang_viec(
  trang_thai: string | null,
  dich_vu: readonly (DichVuCuaKhach & { nhom_dv: string | null })[],
  ngay: string,
  nhom_ke_toan: readonly string[] = NHOM_DV_KHACH_KE_TOAN,
): LoaiKhachBang {
  const kt = dich_vu.filter((s) => nhom_ke_toan.includes(s.nhom_dv ?? ''));
  if (trang_thai === 'dang_hop_tac' && dich_vu_dang_hieu_luc(kt, ngay).length) return 'kt';
  return kt.length ? 'ngung' : 'gp';
}

export interface KhachBang {
  ma: string;
  ten: string;
  trang_thai: string | null;
  nv_phu_trach: string | null;
  ky_ke_khai_thue: string | null;
  loai: LoaiKhachBang;
}

export interface DuLieuThang {
  ky: string;
  hom_nay: string;
  cau_hinh: CauHinhBangViec;
  mau: readonly MauChoBang[];
  khach: readonly KhachBang[];
  viec: readonly ViecBang[];
  chung_tu: readonly {
    ma_kh: string;
    ky: string;
    trang_thai: string;
    ngay_nhan: string | null;
  }[];
  hoa_don: readonly { ma_kh: string; ky: string; so_hoa_don: number }[];
  cong_no: readonly (CongNoBang & { ma_kh: string })[];
  khoan_no: readonly (KhoanNoBang & { ma_kh: string })[];
  thong_bao: readonly ViecThongBao[];
}

export type DonViCham = DonViKpi & { ma_kh: string | null; cot: string; ma_viec?: string };

export interface HangBang {
  ma_kh: string;
  ten: string;
  loai: LoaiKhachBang;
  o: Record<string, OBang & { so_viec?: number }>;
  xong: number;
  tong: number;
  nang_nhat: TrangThaiO;
}

export interface BangNhanVien {
  hang: HangBang[];
  /** Việc của nhân viên ở khách do người khác phụ trách. */
  khac: (OBang & { ma_kh: string | null; cot: string })[];
  don_vi: Record<string, DonViCham[]>;
}

const gom = <T>(ds: readonly T[], khoa: (x: T) => string) => {
  const m = new Map<string, T[]>();
  for (const x of ds) {
    const k = khoa(x);
    const a = m.get(k);
    if (a) a.push(x);
    else m.set(k, [x]);
  }
  return m;
};

const ky_truoc = (ky: string) => cong_ngay(`${ky}-01`, -1).slice(0, 7);

/**
 * `bv_compute_`. Ô chứng từ, hóa đơn, phí chỉ tính cho khách đang dùng kế toán; đơn vị của việc ghi cho
 * **người thực hiện**, đơn vị của ô dữ liệu ghi cho người phụ trách khách.
 */
export function bang_cua_nhan_vien(nv: string, dl: DuLieuThang): BangNhanVien {
  const { cau_hinh: cfg, ky, hom_nay } = dl;
  const cot = cfg.cot.filter((c) => c.bat);
  const mau = new Map(dl.mau.map((t) => [t.ma, t]));
  const truoc = ky_truoc(ky);
  const trong_thang = viec_trong_thang(dl.viec, ky, hom_nay);
  const viec_theo_kh = gom(trong_thang, (o) => o.viec.ma_kh ?? '');
  const ct = gom(
    dl.chung_tu.filter((r) => r.ky === truoc),
    (r) => r.ma_kh,
  );
  const hd = new Map(dl.hoa_don.filter((r) => r.ky === truoc).map((r) => [r.ma_kh, r.so_hoa_don]));
  const cn = gom(dl.cong_no, (r) => r.ma_kh);
  const no = gom(dl.khoan_no, (r) => r.ma_kh);
  const khach = dl.khach.filter((k) => k.nv_phu_trach === nv && k.trang_thai === 'dang_hop_tac');
  const cua_toi = new Set(khach.map((k) => k.ma));
  const don_vi: Record<string, DonViCham[]> = Object.fromEntries(
    cfg.nhom.map((g) => [g.id, [] as DonViCham[]]),
  );
  const them = (
    nhom: string,
    u: DonViKpi | null,
    info: Pick<DonViCham, 'ma_kh' | 'cot' | 'ma_viec'>,
  ) => {
    if (u) don_vi[nhom]?.push({ ...u, ...info });
  };

  const hang: HangBang[] = khach.map((kh) => {
    const kt = kh.loai === 'kt';
    const theo_cot = gom(viec_theo_kh.get(kh.ma) ?? [], (o) => cot_cua_viec(o.viec, cfg));
    const o: HangBang['o'] = {};
    for (const c of cot) {
      const cac_o = (theo_cot.get(c.id) ?? []).map((v) => o_cong_viec(v, hom_nay));
      let du_lieu: ODuLieu | null = null;
      if (c.loai === 'ct' || c.loai === 'hd' || c.loai === 'phi') {
        if (!kt) du_lieu = KHONG_CO;
        else if (c.loai === 'ct') {
          du_lieu = o_chung_tu(ct.get(kh.ma) ?? [], ky, hom_nay, cfg.so.ngay_ct);
        } else if (c.loai === 'hd') {
          du_lieu = o_hoa_don(hd.get(kh.ma) ?? null, ky, hom_nay, cfg.so.ngay_ct);
        } else du_lieu = o_phi(cn.get(kh.ma) ?? [], ky, hom_nay);
      } else if (c.loai === 'tb') {
        du_lieu = o_thong_bao(no.get(kh.ma) ?? [], dl.thong_bao, ky, hom_nay);
      }

      if (du_lieu) {
        const { don_vi: dv, ...cell } = du_lieu;
        if (c.kpi) for (const u of dv) them(c.nhom, u, { ma_kh: kh.ma, cot: c.id });
        const nang = c.loai === 'tb' && cell.st === 'na' ? muc_nang_nhat(cac_o) : null;
        o[c.id] = nang ? { ...nang, so_viec: cac_o.length } : cell;
      } else {
        const nang = muc_nang_nhat(cac_o);
        o[c.id] = nang
          ? { ...nang, so_viec: cac_o.length }
          : ((kt ? o_quy(c, kh.ky_ke_khai_thue, mau, ky) : null) ?? { st: 'na' });
      }
    }
    const that = cot.map((c) => o[c.id]!).filter((x) => !['na', 'q', 'kps'].includes(x.st));
    return {
      ma_kh: kh.ma,
      ten: kh.ten,
      loai: kh.loai,
      o,
      xong: that.filter((x) => x.st === 'done' || x.st === 'late').length,
      tong: that.length,
      nang_nhat: muc_nang_nhat(that)?.st ?? 'na',
    };
  });
  const gap = (h: HangBang) => Number(MUC_NANG[h.nang_nhat] >= MUC_NANG.over);
  hang.sort((a, b) => gap(b) - gap(a) || a.ten.localeCompare(b.ten));

  const khac: BangNhanVien['khac'] = [];
  for (const v of trong_thang.filter((x) => x.viec.nguoi_thuc_hien === nv)) {
    const id = cot_cua_viec(v.viec, cfg);
    const c = cfg.cot.find((x) => x.id === id);
    if (id !== 'tb' && (!c || c.kpi)) {
      them(c ? c.nhom : 'ps', don_vi_cua_viec(v, hom_nay), {
        ma_kh: v.viec.ma_kh,
        cot: id,
        ma_viec: v.viec.code,
      });
    }
    if (!cua_toi.has(v.viec.ma_kh ?? '')) {
      khac.push({ ...o_cong_viec(v, hom_nay), ma_kh: v.viec.ma_kh, cot: id });
    }
  }
  khac.sort((a, b) => MUC_NANG[b.st] - MUC_NANG[a.st]);
  return { hang, khac, don_vi };
}

/** Làm tròn 1 chữ số như hệ cũ: `round(x * 10) / 10`. */
const tron1 = (x: number) => Math.round(x * 10) / 10;
/** Tỷ lệ phần trăm 1 chữ số: `round(a / b * 1000) / 10`. */
const phan_tram = (a: number, b: number) => Math.round((a / b) * 1000) / 10;

/** `bv_unitOkFail_`. */
export function dem_don_vi(don_vi: readonly DonViKpi[]) {
  const o = { ok: 0, fail: 0, pend: 0, xong: 0, tong: 0 };
  for (const u of don_vi) {
    o.tong++;
    if (u.done) o.xong++;
    if (u.ok === true) o.ok++;
    else if (u.ok === false) o.fail++;
    else o.pend++;
  }
  return o;
}

export interface DiemNhom {
  id: string;
  ten: string;
  w: number;
  ok: number;
  fail: number;
  pend: number;
  xong: number;
  tong: number;
  diem: number | null;
  /** Nhóm có dữ liệu và đang bật: được đưa vào mẫu số. */
  tinh: boolean;
  /** Trọng số thực sau khi chia lại. */
  w_thuc: number;
}

export interface DiemBangViec {
  nhom: DiemNhom[];
  chat_luong: number;
  w_cl: number;
  w_cl_thuc: number;
  diem: number;
}

/** `bv_score_`: nhóm không có đơn vị đã đến hạn bị loại khỏi mẫu số (Q14). */
export function diem_bang_viec(
  don_vi: Readonly<Record<string, readonly DonViKpi[]>>,
  cfg: Pick<CauHinhBangViec, 'nhom' | 'so'>,
  chat_luong: number,
): DiemBangViec {
  let w_tong = 0;
  let s_tong = 0;
  const nhom = cfg.nhom.map((g): DiemNhom => {
    const u = dem_don_vi(don_vi[g.id] ?? []);
    const dem = u.ok + u.fail;
    const diem = dem ? phan_tram(u.ok, dem) : null;
    const tinh = g.bat && dem > 0;
    if (tinh) {
      w_tong += g.w;
      s_tong += g.w * diem!;
    }
    return { id: g.id, ten: g.ten, w: g.bat ? g.w : 0, ...u, diem, tinh, w_thuc: 0 };
  });
  const { w_cl } = cfg.so;
  w_tong += w_cl;
  s_tong += w_cl * chat_luong;
  for (const g of nhom) g.w_thuc = g.tinh && w_tong ? phan_tram(g.w, w_tong) : 0;
  return {
    nhom,
    chat_luong,
    w_cl,
    w_cl_thuc: w_tong ? phan_tram(w_cl, w_tong) : 0,
    diem: w_tong ? tron1(s_tong / w_tong) : 100,
  };
}

/* ======================= Chất lượng (G12) ======================= */

/** `bv_qIdx_`: số lần bị trả về trong tháng của `nv` (phiếu mình lập + việc bị quản lý trả lại). */
export function dem_bi_tra_ve(p: {
  nv: string;
  ky: string;
  lich_su_bao_cao: readonly { nguoi_lap: string | null; luc: string; hanh_dong: string }[];
  viec: readonly Pick<ViecBang, 'nguoi_thuc_hien' | 'lich_su_duyet'>[];
}): { bao_cao: number; viec: number } {
  const trong_ky = (s: string) => s.slice(0, 7) === p.ky;
  return {
    bao_cao: p.lich_su_bao_cao.filter(
      (h) => h.nguoi_lap === p.nv && trong_ky(h.luc) && HANH_DONG_TRA_VE.includes(h.hanh_dong),
    ).length,
    viec: p.viec
      .filter((t) => t.nguoi_thuc_hien === p.nv)
      .flatMap((t) => t.lich_su_duyet)
      .filter((e) => e.hd === 'tl' && trong_ky(e.at)).length,
  };
}

/**
 * `bv_quality_`: trừ dần theo số lần trả về; khảo sát hài lòng trung bình từ 4 sao thì cộng 10.
 * `khao_sat` là điểm các phiếu trả lời trong tháng của nhân viên (0 = chưa chấm, bỏ qua).
 */
export function diem_chat_luong(
  so_lan_tra_ve: number,
  khao_sat: readonly number[],
  tra_ve_toi_da: number,
): { diem: number; khao_sat_tb: number | null } {
  let diem = Math.max(0, 100 - so_lan_tra_ve * (100 / Math.max(1, tra_ve_toi_da || 5)));
  const ks = khao_sat.filter((x) => x > 0);
  const tb = ks.length ? tron1(ks.reduce((a, x) => a + x, 0) / ks.length) : null;
  if (tb !== null && tb >= 4) diem = Math.min(100, diem + 10);
  return { diem: tron1(diem), khao_sat_tb: tb };
}

/* ======================= Hạn duyệt, người duyệt (G7, G15) ======================= */

/** `bv_hanDuyet_`: N ngày làm việc sau ngày gửi, chặn trên bởi ngày `han_duyet_ngay` của tháng hạn việc. */
export function han_duyet(
  gui_luc: string,
  han_viec: string | null,
  so: Pick<SoCauHinh, 'han_duyet' | 'han_duyet_ngay'>,
  ngay_le: ReadonlySet<string>,
): string {
  const d = gui_luc.slice(0, 10);
  let d1 = d;
  for (let i = 0; i < (so.han_duyet || 3); i++) {
    d1 = ngay_lam_viec_ke_tiep(cong_ngay(d1, 1), ngay_le);
  }
  const h = han_viec ?? '';
  if (/^\d{4}-\d{2}/.test(h)) {
    const d2 = ngay_trong_thang(
      Number(h.slice(0, 4)),
      Number(h.slice(5, 7)),
      so.han_duyet_ngay || 20,
    );
    if (d2 >= d && d2 < d1) return d2;
  }
  return d1;
}

/** `bv_needReview_`: việc có phải qua quản lý xác nhận không. */
export function can_quan_ly_xac_nhan(
  ma_mau: string | null | undefined,
  cfg: Pick<CauHinhBangViec, 'cot'>,
): boolean {
  const x = cot_cua_mau(cfg, ma_mau);
  return !!(x?.duyet && x.bat);
}

/** `bv_reviewer_`: trưởng nhóm của khách, rồi quản lý trực tiếp; không bao giờ là chính người làm. */
export function nguoi_duyet_mac_dinh(
  nguoi_thuc_hien: string | null,
  truong_nhom_khach: string | null,
  quan_ly_truc_tiep: string | null,
): string | null {
  if (truong_nhom_khach && truong_nhom_khach !== nguoi_thuc_hien) return truong_nhom_khach;
  if (quan_ly_truc_tiep && quan_ly_truc_tiep !== nguoi_thuc_hien) return quan_ly_truc_tiep;
  return null;
}

/**
 * `bv_canReview_`. `co_quyen` = có `BV_DUYET`; `trong_pham_vi` = là trưởng nhóm của khách hoặc quản lý người
 * làm (quản trị toàn công ty thì luôn đúng). **Không ai tự duyệt việc của mình**, kể cả quản trị.
 * `nguoi_da_lam` (`nguoi_da_lam_viec`): khác hệ cũ có chủ đích (2026-12-10), người đã gửi duyệt hoặc đã làm
 * cũng không xác nhận được, kể cả khi người thực hiện đã đổi.
 */
export function duoc_duyet_viec(p: {
  nguoi_xem: string;
  nguoi_thuc_hien: string | null;
  co_quyen: boolean;
  trong_pham_vi: boolean;
  nguoi_da_lam?: readonly string[];
}): boolean {
  return (
    p.nguoi_xem !== p.nguoi_thuc_hien &&
    !(p.nguoi_da_lam ?? []).includes(p.nguoi_xem) &&
    p.co_quyen &&
    p.trong_pham_vi
  );
}

/**
 * Điểm kiểm soát 2 (2026-12-10): người đã góp tay vào việc = người thực hiện hiện tại, mọi người đã gửi duyệt
 * (`lich_su_duyet` `hd='gui'`), người đã tick một bước checklist, người đã tick đối chiếu tài khoản.
 * `tu_nhat_ky`: từ nhật ký kiểm toán (bền, không mất khi bỏ tick, trả lại hay khi `lich_su_duyet` bị cắt):
 * người có thao tác tick / đối chiếu / gửi duyệt (bỏ tick cũng tính).
 * Người **chỉ từng được giao** (chưa tick, chưa đối chiếu, chưa gửi duyệt) rồi đổi người thì **không** tính:
 * chủ dự án chốt 2026-12-10 nới luật này để trưởng nhóm giao lại việc vẫn duyệt được.
 */
export function nguoi_da_lam_viec(p: {
  nguoi_thuc_hien: string | null;
  lich_su_duyet: readonly MucLichSuDuyet[];
  checklist: readonly { nguoi_tick?: string | null }[];
  doi_chieu: DoiChieuTk;
  tu_nhat_ky?: readonly (string | null)[];
}): string[] {
  const out = new Set<string>();
  const them = (u: string | null | undefined) => {
    if (u) out.add(u);
  };
  them(p.nguoi_thuc_hien);
  for (const u of p.tu_nhat_ky ?? []) them(u);
  for (const e of p.lich_su_duyet) if (e.hd === 'gui') them(e.u);
  for (const b of p.checklist) them(b.nguoi_tick);
  for (const t of Object.values(p.doi_chieu)) if (t.x) them(t.u);
  return [...out];
}

/** `bv_reviewScore_`: tỷ lệ duyệt đúng hạn của `nguoi_duyet` trên các lần gửi duyệt trong tháng. */
export function diem_duyet(p: {
  nguoi_duyet: string;
  ky: string;
  hom_nay: string;
  so: Pick<SoCauHinh, 'han_duyet' | 'han_duyet_ngay'>;
  ngay_le: ReadonlySet<string>;
  viec: readonly (Pick<ViecBang, 'han' | 'lich_su_duyet'> & {
    /** Người đáng lẽ phải duyệt (`nguoi_duyet_mac_dinh`). */
    nguoi_duyet_mac_dinh: string | null;
  })[];
}): { ok: number; fail: number; pend: number; diem: number | null } {
  let ok = 0;
  let fail = 0;
  let pend = 0;
  for (const t of p.viec) {
    const h = t.lich_su_duyet;
    h.forEach((e, i) => {
      if (e.hd !== 'gui' || e.at.slice(0, 7) !== p.ky) return;
      const sau = h.slice(i + 1).find((x) => x.hd === 'xn' || x.hd === 'tl' || x.hd === 'gui');
      const quyet = sau && sau.hd !== 'gui' ? sau : null;
      const han = han_duyet(e.at, t.han, p.so, p.ngay_le);
      if (quyet) {
        if (quyet.u !== p.nguoi_duyet) return;
        if (quyet.at.slice(0, 10) <= han) ok++;
        else fail++;
      } else if (t.nguoi_duyet_mac_dinh === p.nguoi_duyet) {
        if (han < p.hom_nay) fail++;
        else pend++;
      }
    });
  }
  const dem = ok + fail;
  return { ok, fail, pend, diem: dem ? phan_tram(ok, dem) : null };
}

/* ======================= KPI tháng (G13) ======================= */

export type PhanKpi = {
  phan: 'rieng' | 'nhom' | 'duyet';
  w: number;
  diem: number;
  w_thuc: number;
};

export interface KpiThang {
  diem: number;
  xep_loai: 'A' | 'B' | 'C' | 'D';
  quan_ly: PhanKpi[] | null;
}

export const xep_loai_kpi = (diem: number): KpiThang['xep_loai'] =>
  diem >= 90 ? 'A' : diem >= 75 ? 'B' : diem >= 60 ? 'C' : 'D';

/**
 * `bv_members_`: thành viên được tính vào điểm trung bình nhóm = người trong phạm vi quản lý, còn làm việc,
 * đang phụ trách ít nhất một khách đang hợp tác.
 */
export function thanh_vien_nhom(p: {
  nv: string;
  pham_vi: readonly { id: string; dang_lam: boolean }[];
  khach: readonly { nv_phu_trach: string | null; trang_thai: string | null }[];
}): string[] {
  const co_khach = new Set(
    p.khach.filter((k) => k.trang_thai === 'dang_hop_tac').map((k) => k.nv_phu_trach),
  );
  return p.pham_vi
    .filter((m) => m.id !== p.nv && m.dang_lam && co_khach.has(m.id))
    .map((m) => m.id);
}

/**
 * `bv_kpi_`. `co_kpi_quan_ly`: vị trí được chấm phần quản lý (hệ cũ: trưởng nhóm, quản lý; không gồm quản
 * trị). Không có khách riêng thì trọng số "khách riêng" dồn vào trung bình nhóm; không có lần duyệt thì bỏ
 * phần duyệt.
 */
export function kpi_thang(p: {
  co_ban: Pick<DiemBangViec, 'diem' | 'nhom'>;
  co_kpi_quan_ly: boolean;
  diem_thanh_vien: readonly number[];
  diem_duyet: number | null;
  so: Pick<SoCauHinh, 'ql_rieng' | 'ql_nhom' | 'ql_duyet'>;
}): KpiThang {
  if (!p.co_kpi_quan_ly || !p.diem_thanh_vien.length) {
    return { diem: p.co_ban.diem, xep_loai: xep_loai_kpi(p.co_ban.diem), quan_ly: null };
  }
  const co_rieng = p.co_ban.nhom.some((g) => g.tinh);
  const tb = tron1(p.diem_thanh_vien.reduce((a, x) => a + x, 0) / p.diem_thanh_vien.length);
  const phan: PhanKpi[] = [];
  const them = (ten: PhanKpi['phan'], w: number, diem: number) =>
    phan.push({ phan: ten, w, diem, w_thuc: 0 });
  if (co_rieng) them('rieng', p.so.ql_rieng, p.co_ban.diem);
  them('nhom', p.so.ql_nhom + (co_rieng ? 0 : p.so.ql_rieng), tb);
  if (p.diem_duyet !== null) them('duyet', p.so.ql_duyet, p.diem_duyet);
  const w = phan.reduce((a, x) => a + x.w, 0) || 1;
  for (const x of phan) x.w_thuc = phan_tram(x.w, w);
  const diem = tron1(phan.reduce((a, x) => a + x.w * x.diem, 0) / w);
  return { diem, xep_loai: xep_loai_kpi(diem), quan_ly: phan };
}

/* ======================= Tổng hợp, chú ý, toàn công ty ======================= */

const O_KHONG_TINH: readonly TrangThaiO[] = ['na', 'q', 'kps'];
const O_DANG_LAM: readonly TrangThaiO[] = ['doing', 'soon', 'todo', 'ret', 'wait'];
const O_CAN_LAM_NGAY: readonly TrangThaiO[] = ['over', 'over7', 'soon', 'ret'];
const qua_han = (st: TrangThaiO) => st === 'over' || st === 'over7';

export interface ViecCanLam {
  ma_kh: string | null;
  ten_kh: string | null;
  cot: string;
  st: TrangThaiO;
  ma_viec: string | null;
}

export interface TongHopBang {
  tong: {
    viec: number;
    xong: number;
    dung_han: number;
    dang_lam: number;
    qua_han: number;
    /** % xong đúng hạn trên số đã xong; null khi chưa xong việc nào. */
    ty_le: number | null;
  };
  cot: Record<string, { xong: number; tong: number }>;
  /** Ô cần làm ngay (quá hạn, sắp tới hạn, bị trả lại), nặng trước, tối đa 60. */
  can_lam: ViecCanLam[];
}

/** `bv_board_`: số tổng đầu bảng, tổng theo cột và danh sách việc cần làm ngay. */
export function tong_hop_bang(
  bang: Pick<BangNhanVien, 'hang' | 'khac'>,
  cot: readonly Pick<CotBangViec, 'id'>[],
): TongHopBang {
  const tat_ca: OBang[] = [];
  const can_lam: ViecCanLam[] = [];
  const theo_cot: TongHopBang['cot'] = {};
  for (const c of cot) theo_cot[c.id] = { xong: 0, tong: 0 };
  for (const h of bang.hang) {
    for (const c of cot) {
      const o = h.o[c.id];
      if (!o) continue;
      if (!O_KHONG_TINH.includes(o.st)) {
        tat_ca.push(o);
        theo_cot[c.id]!.tong++;
        if (o.st === 'done' || o.st === 'late') theo_cot[c.id]!.xong++;
      }
      if (O_CAN_LAM_NGAY.includes(o.st)) {
        can_lam.push({
          ma_kh: h.ma_kh,
          ten_kh: h.ten,
          cot: c.id,
          st: o.st,
          ma_viec: o.ma_viec ?? null,
        });
      }
    }
  }
  for (const o of bang.khac) {
    if (O_CAN_LAM_NGAY.includes(o.st)) {
      can_lam.push({
        ma_kh: o.ma_kh,
        ten_kh: null,
        cot: o.cot,
        st: o.st,
        ma_viec: o.ma_viec ?? null,
      });
    }
  }
  can_lam.sort((a, b) => MUC_NANG[b.st] - MUC_NANG[a.st]);
  const xong = tat_ca.filter((o) => o.st === 'done' || o.st === 'late').length;
  const dung_han = tat_ca.filter((o) => o.st === 'done').length;
  return {
    tong: {
      viec: tat_ca.length,
      xong,
      dung_han,
      dang_lam: tat_ca.filter((o) => O_DANG_LAM.includes(o.st)).length,
      qua_han: tat_ca.filter((o) => qua_han(o.st)).length,
      ty_le: xong ? Math.round((dung_han / xong) * 100) : null,
    },
    cot: theo_cot,
    can_lam: can_lam.slice(0, 60),
  };
}

/** Hồ sơ rủi ro nợ đang mở của khách (`fin.rui_ro_no`, trạng thái khác `da_giai_quyet`). */
export interface RuiRoCuaKhach {
  muc: number;
  trang_thai: string;
}

export interface KhachCanChuY {
  ma_kh: string;
  ten: string;
  nv: string;
  ly_do: string[];
  qua_han: number;
}

/**
 * `bv_attention_`: khách có từ 2 ô quá hạn, chứng từ chưa đủ sau hạn, phí quá hạn hoặc đang ở hồ sơ rủi ro nợ.
 * Nhiều ô quá hạn trước, tối đa 80.
 */
export function khach_can_chu_y(
  bang: readonly { nv: string; hang: readonly Pick<HangBang, 'ma_kh' | 'ten' | 'o'>[] }[],
  cot: readonly Pick<CotBangViec, 'id' | 'loai'>[],
  rui_ro: ReadonlyMap<string, RuiRoCuaKhach>,
): KhachCanChuY[] {
  const out: KhachCanChuY[] = [];
  for (const b of bang) {
    for (const h of b.hang) {
      const ly: string[] = [];
      let qh = 0;
      for (const c of cot) {
        const o = h.o[c.id];
        if (!o || !qua_han(o.st)) continue;
        qh++;
        if (c.loai === 'ct') {
          ly.push(o.tong ? `chứng từ chưa đủ ${o.xong ?? 0}/${o.tong}` : 'chứng từ chưa đủ');
        }
        if (c.loai === 'phi') ly.push('phí quá hạn');
      }
      if (qh >= 2) ly.unshift(`${qh} việc quá hạn`);
      const rr = rui_ro.get(h.ma_kh);
      if (rr) {
        ly.push(
          rr.trang_thai === 'cho_gd_duyet_tam_ngung'
            ? 'rủi ro nợ mức 3 – chờ GĐ duyệt tạm ngừng'
            : `rủi ro nợ phí mức ${rr.muc}`,
        );
      }
      if (ly.length)
        out.push({ ma_kh: h.ma_kh, ten: h.ten, nv: b.nv, ly_do: [...new Set(ly)], qua_han: qh });
    }
  }
  return out.sort((a, b) => b.qua_han - a.qua_han).slice(0, 80);
}

/**
 * `bv_company_`: gom nhân viên theo nhóm. Người có thành viên (`co_thanh_vien`, theo `thanh_vien_nhom`) đứng
 * đầu nhóm của chính mình; người khác vào nhóm của quản lý trực tiếp, không có thì đứng riêng.
 */
export function nhom_toan_cong_ty(
  nhan_vien: readonly { id: string; co_thanh_vien: boolean; quan_ly_truc_tiep: string | null }[],
): Map<string, string[]> {
  const m = new Map<string, string[]>();
  for (const u of nhan_vien) {
    const truong = u.co_thanh_vien ? u.id : (u.quan_ly_truc_tiep ?? u.id);
    const a = m.get(truong);
    if (a) a.push(u.id);
    else m.set(truong, [u.id]);
  }
  return m;
}

/* ======================= Gửi duyệt, xác nhận, trả lại ======================= */

export interface TickDoiChieu {
  x?: number | boolean;
  u?: string;
  at?: string;
}

export type DoiChieuTk = Readonly<Record<string, TickDoiChieu>>;

/** `PM_DC_MAC`. */
export const TK_DOI_CHIEU_MAC_DINH: readonly string[] = [
  '111',
  '112',
  '131',
  '331',
  '133',
  '3331',
  '334',
  '152',
  '154',
  '155',
  '156',
  '211',
  '214',
  '242',
  '421',
];

/** `pm_dcList_`: tài khoản phải đối chiếu của khách (Q22). Chưa khai tài khoản đang dùng thì không có. */
export function tai_khoan_doi_chieu(
  tai_khoan: string | null | undefined,
  tk_doi_chieu: string | null | undefined,
): string[] {
  const dung = tach_tai_khoan(tai_khoan);
  if (!dung.length) return [];
  return tk_doi_chieu
    ? tach_tai_khoan(tk_doi_chieu)
    : TK_DOI_CHIEU_MAC_DINH.filter((x) => co_tai_khoan(dung, [x]));
}

export const tai_khoan_chua_doi_chieu = (can: readonly string[], da_tick: DoiChieuTk): string[] =>
  can.filter((tk) => !da_tick[tk]?.x);

/**
 * `pm_tick_`: tick / bỏ tick một tài khoản. `duoc_sua` = là người làm, hoặc thấy được khách, hoặc quản lý
 * người làm.
 */
export function tick_doi_chieu(p: {
  duoc_sua: boolean;
  /** Tháng của việc `YYYY-MM` và bản ghi khóa sổ tháng đó (nếu có). */
  ky: string;
  khoa: BanGhiKhoa | null;
  trang_thai_viec: string;
  can: readonly string[];
  hien_tai: DoiChieuTk;
  tai_khoan: string;
  xong: boolean;
  nguoi: string;
  luc: string;
}): Record<string, TickDoiChieu> {
  if (!p.duoc_sua) throw new LoiNghiepVu('khong_co_quyen', 'Bạn không có quyền sửa việc này.');
  kiem_chua_khoa_so({ la_viec_nhap_lieu: true, ky: p.ky, khoa: p.khoa });
  if (p.trang_thai_viec === 'cho_duyet' || p.trang_thai_viec === 'hoan_thanh') {
    throw new LoiNghiepVu(
      'viec_da_gui_duyet',
      'Việc đã gửi duyệt / đã xác nhận – không sửa đối chiếu.',
    );
  }
  if (!p.can.includes(p.tai_khoan)) {
    throw new LoiNghiepVu(
      'tai_khoan_ngoai_danh_sach',
      `Tài khoản ${p.tai_khoan} không nằm trong danh sách đối chiếu của khách.`,
    );
  }
  const out = { ...p.hien_tai };
  if (p.xong) out[p.tai_khoan] = { x: 1, u: p.nguoi, at: p.luc };
  else delete out[p.tai_khoan];
  return out;
}

/** Phiếu báo cáo gắn với việc, để domain tự xét Q8 và điểm kiểm soát 1. */
export interface PhieuCuaViec {
  trang_thai: TrangThaiBaoCao;
  /** Cờ đã chốt trên phiếu. */
  co: CoQuyTrinh;
  /** Quy trình hiện hành, dùng khi phiếu còn `nhap`. */
  quy_trinh: Readonly<QuyTrinhDuyet>;
  nguoi_lap: string | null;
  /** Người xác nhận có quyền duyệt báo cáo cấp 1 (`BC_DUYET1`): hoàn tất phiếu thay cho bước trưởng nhóm. */
  co_quyen_duyet_c1: boolean;
  /** Người xác nhận đã gửi duyệt hoặc sửa file của phiếu: không hoàn tất phiếu thay được (2026-12-11). */
  da_gui_hoac_sua?: boolean;
}

const NHAN_TT_BC: Readonly<Record<TrangThaiBaoCao, string>> = {
  nhap: 'Nháp',
  cho_tn_duyet: 'Chờ TN duyệt',
  cho_gd_duyet: 'Chờ GĐ duyệt',
  cho_kh_duyet: 'Chờ KH duyệt',
  tra_ve: 'Trả về',
  da_duyet: 'Đã duyệt',
  da_nop_cho_chap_nhan: 'Đã nộp – chờ chấp nhận',
  cho_ql_xac_nhan: 'Chờ QL xác nhận',
  hoan_tat: 'Hoàn tất',
};

/**
 * Mọi đường đóng việc trên Bảng việc (xác nhận, người duyệt bấm Hoàn thành) đi qua đây. Trả true khi phiếu
 * phải hoàn tất cùng việc, false khi không có phiếu hoặc phiếu đã hoàn tất.
 * - Q8: phiếu còn phải nộp cơ quan hoặc khách duyệt thì chặn.
 * - Điểm kiểm soát 1 (2026-12-10, khác hệ cũ có chủ đích): chỉ hoàn tất phiếu đang chờ trưởng nhóm duyệt mà
 *   không còn bước nào sau (giám đốc duyệt, quản lý xác nhận); phiếu Nháp, Trả về, đang chờ cấp khác thì
 *   chặn; người xác nhận phải khác người lập phiếu và có quyền duyệt cấp 1.
 */
export function phieu_khi_dong_viec(phieu: PhieuCuaViec | null, nguoi_xem: string): boolean {
  if (!phieu || phieu.trang_thai === 'hoan_tat') return false;
  if (!phieu_dong_duoc_qua_bang_viec(phieu)) {
    throw new LoiNghiepVu(
      'phai_qua_luong_bao_cao',
      'Phiếu báo cáo của việc này còn phải nộp cơ quan hoặc khách duyệt. Hoàn tất trên luồng Báo cáo, công việc sẽ tự đóng.',
    );
  }
  if (phieu.trang_thai !== 'cho_tn_duyet' || phieu.co.can_duyet_gd || phieu.co.can_xac_nhan) {
    const sau = phieu.trang_thai === 'cho_tn_duyet' ? ' và còn bước duyệt sau' : '';
    throw new LoiNghiepVu(
      'phieu_do_dang',
      `Phiếu báo cáo của việc này đang ở bước "${NHAN_TT_BC[phieu.trang_thai]}"${sau}. Hoàn tất phiếu trên luồng Báo cáo trước.`,
    );
  }
  if (phieu.nguoi_lap === nguoi_xem) {
    throw new LoiNghiepVu(
      'tu_duyet',
      'Phiếu báo cáo của việc này do chính bạn lập – người khác xác nhận.',
    );
  }
  if (phieu.da_gui_hoac_sua) {
    throw new LoiNghiepVu(
      'tu_duyet',
      'Bạn đã gửi duyệt hoặc sửa file phiếu báo cáo của việc này – người khác xác nhận.',
    );
  }
  if (!phieu.co_quyen_duyet_c1) {
    throw new LoiNghiepVu('khong_co_quyen', 'Bạn không có quyền duyệt phiếu báo cáo của việc này.');
  }
  return true;
}

/**
 * `bv_onStatus_`: nhân viên bấm Hoàn thành trên việc cần xác nhận. Người duyệt được tự bấm thì coi là xác
 * nhận luôn (bỏ qua đối chiếu như hệ cũ); đang chờ duyệt thì không đổi gì; còn lại chuyển Chờ duyệt.
 * Trạng thái muốn đặt trùng trạng thái hiện tại thì không làm gì (`task_save_` không gọi hook).
 */
export function gui_duyet_viec(p: {
  trang_thai: string;
  trang_thai_muon: 'hoan_thanh' | 'cho_duyet';
  checklist: readonly { xong: boolean }[];
  tk_chua_doi_chieu: readonly string[];
  nguoi_xem: string;
  nguoi_thuc_hien: string | null;
  /** `nguoi_da_lam_viec`: người đã làm thì bấm Hoàn thành chỉ là gửi duyệt. */
  nguoi_da_lam: readonly string[];
  co_quyen: boolean;
  trong_pham_vi: boolean;
  bao_cao: PhieuCuaViec | null;
}): 'xac_nhan_truc_tiep' | 'giu_nguyen' | 'gui_duyet' {
  if (p.trang_thai === p.trang_thai_muon) return 'giu_nguyen';
  const truc_tiep = p.trang_thai_muon === 'hoan_thanh' && duoc_duyet_viec(p);
  if (truc_tiep && p.trang_thai === 'cho_duyet') {
    // Khác hệ cũ có chủ đích (2026-12-10): việc đã chờ duyệt thì xác nhận phải tick đủ mục kiểm tra.
    throw new LoiNghiepVu(
      'dung_xac_nhan',
      'Việc đang chờ duyệt – dùng Xác nhận (tick các mục kiểm tra) hoặc Trả lại.',
    );
  }
  kiem_xong_va_doi_chieu(p.checklist, p.tk_chua_doi_chieu);
  if (truc_tiep) {
    phieu_khi_dong_viec(p.bao_cao, p.nguoi_xem);
    return 'xac_nhan_truc_tiep';
  }
  return p.trang_thai === 'cho_duyet' ? 'giu_nguyen' : 'gui_duyet';
}

/**
 * Checklist xong hết và đủ tài khoản đã đối chiếu: điều kiện để gửi duyệt và để xác nhận (kể cả người duyệt bấm
 * Hoàn thành trực tiếp: khác hệ cũ có chủ đích, hệ cũ bỏ qua đối chiếu ở nhánh này).
 */
function kiem_xong_va_doi_chieu(
  checklist: readonly { xong: boolean }[],
  tk_chua_doi_chieu: readonly string[],
): void {
  const con = checklist.filter((i) => !i.xong).length;
  if (con) {
    throw new LoiNghiepVu(
      'checklist_chua_xong',
      `Còn ${con} bước chưa xong. Tick đủ các bước trước khi gửi quản lý duyệt.`,
    );
  }
  if (tk_chua_doi_chieu.length) {
    throw new LoiNghiepVu(
      'chua_doi_chieu',
      `Chưa đối chiếu ${tk_chua_doi_chieu.length} tài khoản: ${tk_chua_doi_chieu.join(', ')}. Tick "đã đối chiếu" đủ trước khi gửi quản lý duyệt.`,
    );
  }
}

/**
 * Việc cần quản lý xác nhận đang Chờ duyệt thì không tick, không thay checklist (như đối chiếu tài khoản):
 * muốn sửa thì quản lý Trả lại. Tránh xác nhận một checklist đã đổi sau khi gửi.
 */
export function kiem_sua_checklist(p: { trang_thai: string | null; can_xac_nhan: boolean }): void {
  if (p.can_xac_nhan && p.trang_thai === 'cho_duyet') {
    throw new LoiNghiepVu(
      'viec_da_gui_duyet',
      'Việc đang chờ quản lý duyệt – không sửa checklist. Cần sửa thì nhờ quản lý Trả lại.',
    );
  }
}

/**
 * Điểm kiểm soát (chủ dự án chốt 2026-12-10): việc cần quản lý xác nhận thì chỉ **người duyệt hợp lệ**
 * (`duoc_duyet_viec`) được bớt bước checklist; người làm chỉ thêm hoặc đổi thứ tự. Bước ghép theo nội dung
 * (`Tasks.js:cl_merge_`) nên đổi tên một bước cũng là bớt bước đó (mất dấu tick). Khác hệ cũ có chủ đích:
 * xóa bước chưa làm rồi gửi duyệt là lách điều kiện "xong hết mới gửi duyệt".
 */
export function kiem_bot_buoc_checklist(p: {
  can_xac_nhan: boolean;
  cu: readonly string[];
  moi: readonly string[];
  la_nguoi_duyet: boolean;
}): void {
  if (!p.can_xac_nhan || p.la_nguoi_duyet) return;
  const con = new Set(p.moi);
  const mat = p.cu.filter((b) => !con.has(b));
  if (mat.length) {
    throw new LoiNghiepVu(
      'chi_nguoi_duyet_bot_buoc',
      `Việc cần quản lý xác nhận – chỉ người duyệt được bớt hoặc đổi tên bước checklist (${mat.length} bước: ${mat
        .slice(0, 3)
        .join('; ')}${mat.length > 3 ? '…' : ''}).`,
    );
  }
}

/**
 * Việc cần quản lý xác nhận đang Chờ duyệt chỉ rời trạng thái qua Xác nhận hoặc Trả lại; đổi trạng thái
 * thường (Đang làm, Hủy…) thì chặn. Khác `bv_onStatus_` cũ (cho rời tự do) có chủ đích: tránh rút về Đang
 * làm rồi bấm Hoàn thành để xác nhận thẳng, không tick mục kiểm tra. Chủ dự án chốt giữ 2026-12-10 (không
 * mở lại đường người làm tự rút về hay Hủy thẳng).
 */
export function kiem_roi_cho_duyet(p: { trang_thai: string | null; can_xac_nhan: boolean }): void {
  if (p.can_xac_nhan && p.trang_thai === 'cho_duyet') {
    throw new LoiNghiepVu(
      'viec_dang_cho_duyet',
      'Việc đang chờ quản lý duyệt – chỉ đổi trạng thái bằng Xác nhận hoặc Trả lại.',
    );
  }
}

/** Trả lại không truyền `nguoi_da_lam`: người đã làm vẫn trả lại được (không phải duyệt). */
function kiem_duoc_duyet(p: {
  trang_thai: string;
  nguoi_xem: string;
  nguoi_thuc_hien: string | null;
  nguoi_da_lam?: readonly string[];
  co_quyen: boolean;
  trong_pham_vi: boolean;
}): void {
  if (p.trang_thai !== 'cho_duyet') {
    throw new LoiNghiepVu('sai_trang_thai', 'Việc này không ở trạng thái chờ duyệt.');
  }
  if (!duoc_duyet_viec(p)) {
    const tu_minh = p.nguoi_xem === p.nguoi_thuc_hien;
    const da_lam = !tu_minh && (p.nguoi_da_lam ?? []).includes(p.nguoi_xem);
    throw new LoiNghiepVu(
      tu_minh || da_lam ? 'tu_duyet' : 'khong_co_quyen',
      tu_minh
        ? 'Không tự duyệt việc của mình – quản lý khác hoặc giám đốc duyệt.'
        : da_lam
          ? 'Bạn đã làm hoặc đã gửi duyệt việc này – quản lý khác hoặc giám đốc xác nhận.'
          : 'Bạn không có quyền duyệt việc này.',
    );
  }
}

/**
 * `bv_review_` nhánh xác nhận. Ngày hoàn thành = ngày gửi duyệt. Phiếu báo cáo gắn kèm xét bằng
 * `phieu_khi_dong_viec` (Q8, điểm kiểm soát 1); người đã làm không xác nhận (điểm 2).
 */
export function xac_nhan_viec(p: {
  trang_thai: string;
  nguoi_xem: string;
  nguoi_thuc_hien: string | null;
  nguoi_da_lam: readonly string[];
  co_quyen: boolean;
  trong_pham_vi: boolean;
  /** Xét lại lúc xác nhận: checklist xong, đối chiếu đủ (phòng dữ liệu đổi sau khi gửi hoặc dữ liệu cũ). */
  checklist: readonly { xong: boolean }[];
  tk_chua_doi_chieu: readonly string[];
  so_muc: number;
  muc_da_tick: readonly number[];
  ngay_gui_duyet: string | null;
  luc: string;
  bao_cao: PhieuCuaViec | null;
}): { trang_thai: 'hoan_thanh'; ngay_hoan_thanh: string; tien_do: 100; hoan_tat_bao_cao: boolean } {
  kiem_duoc_duyet(p);
  for (let i = 0; i < p.so_muc; i++) {
    if (!p.muc_da_tick.includes(i)) {
      throw new LoiNghiepVu(
        'thieu_muc_kiem_tra',
        `Tick đủ ${p.so_muc} mục kiểm tra trước khi xác nhận (hoặc bấm Trả lại).`,
      );
    }
  }
  kiem_xong_va_doi_chieu(p.checklist, p.tk_chua_doi_chieu);
  return {
    trang_thai: 'hoan_thanh',
    ngay_hoan_thanh: (p.ngay_gui_duyet || p.luc).slice(0, 10),
    tien_do: 100,
    hoan_tat_bao_cao: phieu_khi_dong_viec(p.bao_cao, p.nguoi_xem),
  };
}

/**
 * `bv_review_` nhánh trả lại: bắt lý do, bỏ tick bước (kèm người và giờ tick) và tài khoản sai, tính lại
 * tiến độ, tăng số lần trả lại. `tien_do` null = việc không có checklist, giữ nguyên tiến độ.
 */
export function tra_lai_viec<
  B extends { xong: boolean; nguoi_tick?: string | null; luc?: string | null },
>(p: {
  trang_thai: string;
  nguoi_xem: string;
  nguoi_thuc_hien: string | null;
  co_quyen: boolean;
  trong_pham_vi: boolean;
  ly_do: string | null;
  checklist: readonly B[];
  buoc_sai: readonly number[];
  doi_chieu: DoiChieuTk;
  tk_sai: readonly string[];
  so_lan_tra_lai: number;
}): {
  trang_thai: 'dang_lam';
  so_lan_tra_lai: number;
  checklist: B[];
  tien_do: number | null;
  doi_chieu: Record<string, TickDoiChieu>;
} {
  kiem_duoc_duyet(p);
  if (!p.ly_do?.trim()) {
    throw new LoiNghiepVu('thieu_ly_do', 'Ghi lý do trả lại để nhân viên sửa.');
  }
  const doi_chieu = { ...p.doi_chieu };
  for (const tk of p.tk_sai) delete doi_chieu[tk];
  const checklist = p.checklist.map((b, i) =>
    p.buoc_sai.includes(i) ? { ...b, xong: false, nguoi_tick: null, luc: null } : { ...b },
  );
  return {
    trang_thai: 'dang_lam',
    so_lan_tra_lai: p.so_lan_tra_lai + 1,
    checklist,
    tien_do: tien_do_checklist(checklist),
    doi_chieu,
  };
}
