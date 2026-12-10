/**
 * Sinh việc định kỳ, viết lại `Tasks.js:kh_activeServices_`, `tpl_match_`, `tpl_period_`, `task_plan_`,
 * `task_generate_`, `cv_guessCat_`, `Manage.js:ct_ruleOk_`, `ct_typesFor_`,
 * `BangViec.js:bv_kyOk_`, `bv_stepsFor_`, `bv_checklistFor_`, `bv_skipTpl_`, `pm_stepQt_`.
 * Thuần, không I/O. Ngày `yyyy-MM-dd`; mã theo `ENUM_NGHIEP_VU`.
 */
import { cong_thang, ngay_lam_viec_ke_tiep } from './lich-lam-viec.js';
import { ngay_trong_thang } from './ky.js';
import { tach_checklist } from './cong-viec.js';
import { ENUM_NGHIEP_VU } from './enum-nghiep-vu.js';

export type ChuKyMau = 'thang' | 'quy' | 'nam' | 'su_vu';

/** Một dòng `CH_MauCongViec`. */
export interface MauViec {
  ma: string;
  ten_viec: string;
  loai_bc: string | null;
  ap_dung_dich_vu: readonly string[];
  ap_dung_ky_ke_khai: string | null;
  ap_dung_linh_vuc: readonly string[];
  chi_khi_co_lao_dong: boolean;
  chu_ky: ChuKyMau | null;
  thang_sinh: number | null;
  ngay_sinh: number | null;
  han_ngay: number | null;
  han_cong_thang: number | null;
  uu_tien: string | null;
  kich_hoat: boolean;
  danh_muc: string | null;
  checklist: readonly string[];
}

export interface KhachSinhViec {
  ma: string;
  trang_thai: string | null;
  ngay_bat_dau: string | null;
  ky_ke_khai_thue: string | null;
  co_lao_dong: boolean | null;
  co_xnk: boolean | null;
  linh_vuc: string | null;
  nv_phu_trach: string | null;
  nv_phap_ly?: string | null;
  /** `KhachHang.BoChungTu`: chỉnh riêng loại chứng từ. */
  bo_chung_tu?: ThemBo | null;
  /** `KhachHang.NhapLieuRieng`: chỉnh riêng bước nhập liệu. */
  nhap_lieu_rieng?: ThemBo | null;
  ky_ket_xuat?: string | null;
  ky_kiem_ke?: string | null;
}

export interface ThemBo {
  them?: readonly string[];
  bo?: readonly string[];
}

export interface DichVuCuaKhach {
  ma_dv: string;
  trang_thai: string | null;
  tu_ngay: string | null;
  den_ngay: string | null;
}

/* ======================= Kỳ và hạn (G1) ======================= */

export interface KyCuaMau {
  /** `YYYY-MM`, `YYYY-Qn` hoặc `YYYY`. */
  ky: string;
  /** Ngày cuối của kỳ, dùng để xét điều kiện áp dụng. */
  cuoi_ky: string;
  han: string;
}

const hai_so = (n: number) => String(n).padStart(2, '0');

/**
 * Hạn của một kỳ. Mốc cộng `han_cong_thang` là **tháng sinh việc đúng lịch** của kỳ (tháng: tháng sau kỳ;
 * quý: tháng đầu quý sau; năm: `thang_sinh` của năm sau), trùng với `tpl_period_` vì hệ cũ luôn suy kỳ từ
 * tháng chạy (quyết định Q2, ADR-008 mục 2). Hạn trống hoặc 0 → ngày 28; vượt cuối tháng thì kẹp, sau đó
 * lùi sang ngày làm việc kế tiếp.
 */
export function han_cua_ky(
  mau: Pick<MauViec, 'thang_sinh' | 'han_ngay' | 'han_cong_thang'>,
  ky: string,
  ngay_le: ReadonlySet<string>,
): string {
  const nam = Number(ky.slice(0, 4));
  let moc: string;
  if (/^\d{4}-\d{2}$/.test(ky)) moc = cong_thang(`${ky}-01`, 1);
  else if (/^\d{4}-Q[1-4]$/.test(ky)) moc = cong_thang(`${nam}-${hai_so(Number(ky[6]) * 3)}-01`, 1);
  else moc = `${nam + 1}-${hai_so(mau.thang_sinh || 1)}-01`;
  const thang_han = cong_thang(moc, mau.han_cong_thang || 0);
  return ngay_lam_viec_ke_tiep(
    ngay_trong_thang(
      Number(thang_han.slice(0, 4)),
      Number(thang_han.slice(5, 7)),
      mau.han_ngay || 28,
    ),
    ngay_le,
  );
}

/**
 * `tpl_period_`: kỳ và hạn của mẫu khi chạy ngày `ngay_chay`; null = hôm nay không sinh.
 * `ep` bỏ qua "ngày sinh việc" trong tháng nhưng vẫn giữ tháng của kỳ quý / năm.
 */
export function ky_va_han_cua_mau(
  mau: Pick<MauViec, 'chu_ky' | 'thang_sinh' | 'ngay_sinh' | 'han_ngay' | 'han_cong_thang'>,
  ngay_chay: string,
  ngay_le: ReadonlySet<string>,
  ep = false,
): KyCuaMau | null {
  const [y, m, d] = ngay_chay.split('-').map(Number) as [number, number, number];
  if (d < (mau.ngay_sinh || 1) && !ep) return null;
  let ky: string;
  let cuoi_ky: string;
  if (mau.chu_ky === 'thang') {
    const [py, pm] = m === 1 ? [y - 1, 12] : [y, m - 1];
    ky = `${py}-${hai_so(pm)}`;
    cuoi_ky = ngay_trong_thang(py, pm, 31);
  } else if (mau.chu_ky === 'quy') {
    if (![1, 4, 7, 10].includes(m)) return null;
    const [qy, q] = m === 1 ? [y - 1, 4] : [y, (m - 1) / 3];
    ky = `${qy}-Q${q}`;
    cuoi_ky = ngay_trong_thang(qy, q * 3, 31);
  } else if (mau.chu_ky === 'nam') {
    if (m !== (mau.thang_sinh || 1)) return null;
    ky = String(y - 1);
    cuoi_ky = `${y - 1}-12-31`;
  } else return null;
  return { ky, cuoi_ky, han: han_cua_ky(mau, ky, ngay_le) };
}

/* ======================= Điều kiện áp dụng (G2, G3) ======================= */

/**
 * `kh_activeServices_`: dịch vụ hiệu lực tại `ngay`. Chỉ loại trạng thái Tạm dừng. `den_ngay` so với
 * **ngày 01** của tháng tham chiếu, nghĩa là dịch vụ kết thúc giữa tháng vẫn tính trọn tháng (Q3, chốt tạm).
 */
export function dich_vu_dang_hieu_luc<T extends DichVuCuaKhach>(
  dich_vu: readonly T[],
  ngay: string,
): T[] {
  const dau_thang = `${ngay.slice(0, 8)}01`;
  return dich_vu.filter(
    (s) =>
      s.trang_thai !== 'tam_dung' &&
      (!s.tu_ngay || s.tu_ngay <= ngay) &&
      (!s.den_ngay || s.den_ngay >= dau_thang),
  );
}

/** `tpl_match_`. `dich_vu` là dịch vụ của đúng khách đó. */
export function mau_ap_dung_cho(
  mau: Pick<
    MauViec,
    'ap_dung_ky_ke_khai' | 'chi_khi_co_lao_dong' | 'ap_dung_linh_vuc' | 'ap_dung_dich_vu'
  >,
  khach: KhachSinhViec,
  dich_vu: readonly DichVuCuaKhach[],
  cuoi_ky: string,
): boolean {
  if (khach.trang_thai !== 'dang_hop_tac') return false;
  if (khach.ngay_bat_dau && khach.ngay_bat_dau > cuoi_ky) return false;
  if (mau.ap_dung_ky_ke_khai && mau.ap_dung_ky_ke_khai !== khach.ky_ke_khai_thue) return false;
  if (mau.chi_khi_co_lao_dong && khach.co_lao_dong !== true) return false;
  if (mau.ap_dung_linh_vuc.length && !mau.ap_dung_linh_vuc.includes(khach.linh_vuc ?? ''))
    return false;
  if (!mau.ap_dung_dich_vu.length) return true;
  return dich_vu_dang_hieu_luc(dich_vu, cuoi_ky).some((s) => mau.ap_dung_dich_vu.includes(s.ma_dv));
}

/* ======================= Quy tắc theo lĩnh vực (chứng từ, bước) ======================= */

export interface QuyTacApDung {
  /** Mã lĩnh vực áp dụng; trống = mọi lĩnh vực. */
  lv: readonly string[];
  /** `''` · `ld` (có lao động) · `xnk` (có xuất nhập khẩu). */
  dk: string;
}

/** `ct_ruleOk_`. Khách chưa ghi lĩnh vực thì áp dụng đủ bộ. */
export function quy_tac_ap_dung(
  quy_tac: QuyTacApDung | null | undefined,
  khach: Pick<KhachSinhViec, 'linh_vuc' | 'co_xnk' | 'co_lao_dong'>,
): boolean {
  if (!quy_tac || !khach.linh_vuc) return true;
  const trong_ds = quy_tac.lv.includes(khach.linh_vuc);
  if (quy_tac.dk === 'xnk') {
    return khach.co_xnk === true || khach.linh_vuc === 'thuong_mai_co_xnk' || trong_ds;
  }
  if (quy_tac.dk === 'ld' && khach.co_lao_dong === false) return false;
  return !quy_tac.lv.length || trong_ds;
}

/** `Manage.js:CT_MD`; khóa là tên loại chứng từ trong danh mục. */
export const QUY_TAC_CHUNG_TU_MAC_DINH: Readonly<Record<string, QuyTacApDung>> = {
  'Bảng chấm công': { lv: [], dk: 'ld' },
  'Bảng lương': { lv: [], dk: 'ld' },
  'Định mức nguyên vật liệu': {
    lv: ['san_xuat', 'gia_cong', 'xay_dung', 'thi_cong', 'an_uong'],
    dk: '',
  },
  'Biên bản nghiệm thu/bàn giao': { lv: ['dich_vu', 'xay_dung', 'thi_cong', 'gia_cong'], dk: '' },
  'Tờ khai hải quan': { lv: [], dk: 'xnk' },
  'Phiếu nhập/xuất kho': {
    lv: ['thuong_mai_khong_xnk', 'thuong_mai_co_xnk', 'san_xuat', 'gia_cong', 'an_uong'],
    dk: '',
  },
};

/**
 * `ct_rules_`: quy tắc mặc định, ghi đè theo cài đặt `BoChungTu` (JSON `{ loai: { lv: [nhãn], dk: 'LD'|'XNK' } }`).
 * Cài đặt trống hoặc hỏng thì dùng mặc định.
 */
export function doc_quy_tac_chung_tu(
  cai_dat: string | null | undefined,
): Record<string, QuyTacApDung> {
  const out: Record<string, QuyTacApDung> = { ...QUY_TAC_CHUNG_TU_MAC_DINH };
  let o: unknown;
  try {
    o = JSON.parse(cai_dat || '{}');
  } catch {
    return out;
  }
  if (!o || typeof o !== 'object') return out;
  for (const [loai, v] of Object.entries(o)) {
    if (!v || typeof v !== 'object') continue;
    const { lv, dk } = v as { lv?: unknown; dk?: unknown };
    out[loai] = {
      lv: (Array.isArray(lv) ? lv : [])
        .filter(Boolean)
        .map((x) => ENUM_NGHIEP_VU.LINH_VUC.ma_cua_nhan[String(x)] ?? String(x)),
      dk: String(dk || '').toLowerCase(),
    };
  }
  return out;
}

/** `ct_typesFor_`: loại chứng từ phải thu của khách; chỉnh riêng "bỏ" thắng "thêm". */
export function loai_chung_tu_cua_khach(
  khach: KhachSinhViec,
  tat_ca: readonly string[],
  quy_tac: Readonly<Record<string, QuyTacApDung>> = QUY_TAC_CHUNG_TU_MAC_DINH,
): string[] {
  const bo = khach.bo_chung_tu?.bo ?? [];
  const them = khach.bo_chung_tu?.them ?? [];
  return tat_ca.filter((l) => {
    if (bo.includes(l)) return false;
    return them.includes(l) || quy_tac_ap_dung(quy_tac[l], khach);
  });
}

/* ======================= Bước nhập liệu (G14) ======================= */

export interface BuocNhapLieu extends QuyTacApDung {
  t: string;
  /** `''` hằng tháng · `kiemke` theo kỳ kiểm kê kho · `ketxuat` theo kỳ kết xuất sổ sách. */
  ky: string;
  bat: boolean;
}

const SAN_XUAT = ['san_xuat', 'gia_cong', 'xay_dung', 'thi_cong'];
const CO_KHO = ['thuong_mai_khong_xnk', 'thuong_mai_co_xnk', 'san_xuat', 'gia_cong', 'an_uong'];

const buoc = (t: string, lv: readonly string[] = [], dk = '', ky = ''): BuocNhapLieu => ({
  t,
  lv,
  dk,
  ky,
  bat: true,
});

/** `BangViec.js:BV_BUOC_MD` – 14 bước mặc định. */
export const BUOC_NHAP_LIEU_MAC_DINH: readonly BuocNhapLieu[] = [
  buoc('Hạch toán hóa đơn đầu vào'),
  buoc('Hạch toán hóa đơn đầu ra'),
  buoc('Hạch toán sổ phụ ngân hàng'),
  buoc('Định mức nguyên vật liệu', [...SAN_XUAT, 'an_uong']),
  buoc('Tính giá thành', SAN_XUAT),
  buoc('Lương nhân viên', [], 'ld'),
  buoc('Chi phí bảo hiểm theo lương', [], 'ld'),
  buoc('Khấu hao tài sản cố định'),
  buoc('Phân bổ công cụ dụng cụ'),
  buoc('Kiểm kê kho', CO_KHO, '', 'kiemke'),
  buoc('Công nợ phải thu (TK 131)'),
  buoc('Công nợ phải trả (TK 331)'),
  buoc('Kết chuyển cuối kỳ', [], '', 'ketxuat'),
  buoc('Kết xuất sổ sách', [], '', 'ketxuat'),
];

/** `PM_BUOC_TK`: bước gắn tài khoản (theo tên bước). */
export const TAI_KHOAN_CUA_BUOC: Readonly<Record<string, readonly string[]>> = {
  'Hạch toán hóa đơn đầu vào': ['133', '331'],
  'Hạch toán hóa đơn đầu ra': ['511', '131', '3331'],
  'Hạch toán sổ phụ ngân hàng': ['112'],
  'Định mức nguyên vật liệu': ['152', '621'],
  'Tính giá thành': ['154', '155', '631'],
  'Lương nhân viên': ['334'],
  'Chi phí bảo hiểm theo lương': ['3383', '3384', '3386', '338'],
  'Khấu hao tài sản cố định': ['211', '214'],
  'Phân bổ công cụ dụng cụ': ['242'],
  'Kiểm kê kho': ['152', '153', '155', '156'],
  'Công nợ phải thu (TK 131)': ['131'],
  'Công nợ phải trả (TK 331)': ['331'],
};

/** `pm_tkList_`: chuỗi số hiệu phân tách bởi khoảng trắng, `,`, `;` → danh sách không trùng. */
export function tach_tai_khoan(chuoi: string | null | undefined): string[] {
  const ds = (chuoi ?? '')
    .split(/[\s,;]+/)
    .map((x) => x.replace(/[^\dA-Za-z\-_.]/g, ''))
    .filter(Boolean);
  return [...new Set(ds)];
}

/** `pm_tkHas_`: khớp tiền tố hai chiều (dùng 1111 thì có 111, dùng 133 thì có 1331). */
export function co_tai_khoan(dang_dung: readonly string[], can: readonly string[]): boolean {
  return dang_dung.some((u) => can.some((p) => u.startsWith(p) || p.startsWith(u)));
}

const thang_cua = (ky: string) => Number(ky.slice(5, 7)) || 0;

/** `bv_kyOk_`: bước theo kỳ có phải làm ở tháng `ky` không. */
function dung_ky(loai: string, khach: KhachSinhViec, ky: string): boolean {
  if (!loai) return true;
  const k =
    loai === 'kiemke'
      ? khach.ky_kiem_ke || 'quy'
      : khach.ky_ket_xuat || khach.ky_ke_khai_thue || 'thang';
  if (k === 'theo_yeu_cau') return false;
  if (k === 'quy') return thang_cua(ky) % 3 === 0;
  if (k === 'nam') return thang_cua(ky) === 12;
  return true;
}

export interface BuocCuaKhach {
  t: string;
  /** Quy tắc suy từ tài khoản khách khai báo (null = theo lĩnh vực / lao động). */
  theo_tai_khoan: boolean;
  theo_quy_tac: boolean;
  ap_dung: boolean;
  rieng: 'them' | 'bo' | null;
  ky: string;
  ky_nay: boolean;
}

/** `bv_stepsFor_(kh, ky, true)`: mọi bước đang bật kèm lý do áp dụng. */
export function xet_buoc_nhap_lieu(p: {
  buoc: readonly BuocNhapLieu[];
  khach: KhachSinhViec;
  ky: string | null;
  tai_khoan?: readonly string[];
}): BuocCuaKhach[] {
  const them = p.khach.nhap_lieu_rieng?.them ?? [];
  const bo = p.khach.nhap_lieu_rieng?.bo ?? [];
  const dang_dung = p.tai_khoan ?? [];
  return p.buoc
    .filter((s) => s.bat)
    .map((s) => {
      const can = TAI_KHOAN_CUA_BUOC[s.t];
      const theo_tk = can && dang_dung.length ? co_tai_khoan(dang_dung, can) : null;
      const theo_quy_tac = theo_tk ?? quy_tac_ap_dung(s, p.khach);
      return {
        t: s.t,
        theo_tai_khoan: theo_tk !== null,
        theo_quy_tac,
        ap_dung: bo.includes(s.t) ? false : them.includes(s.t) ? true : theo_quy_tac,
        rieng: them.includes(s.t) ? 'them' : bo.includes(s.t) ? 'bo' : null,
        ky: s.ky,
        ky_nay: p.ky ? dung_ky(s.ky, p.khach, p.ky) : true,
      };
    });
}

/** `bv_stepsFor_`: tên các bước khách phải làm ở tháng `ky`. */
export function buoc_cua_viec(p: Parameters<typeof xet_buoc_nhap_lieu>[0]): string[] {
  return xet_buoc_nhap_lieu(p)
    .filter((s) => s.ap_dung && s.ky_nay)
    .map((s) => s.t);
}

/* ======================= Kế hoạch sinh việc (G4) ======================= */

/** `cv_guessCat_`: đoán danh mục công việc khi mẫu chưa khai báo. */
export function doan_danh_muc(x: {
  loai_bc: string | null;
  ten_viec: string;
  ma_mau?: string | null;
}): string {
  const s = `${x.loai_bc ?? ''} ${x.ten_viec}`.toLowerCase();
  const co = (...tu: string[]) => tu.some((t) => s.includes(t));
  if (x.ma_mau === 'CKS' || co('chữ ký số')) return 'Chữ ký số';
  if (x.ma_mau === 'HDDT' || co('hóa đơn')) return 'Hóa đơn';
  if (co('bhxh', 'bảo hiểm', 'lao động')) return 'Bảo hiểm';
  if (co('thuế')) return 'Thuế';
  if (co('tài chính', 'chứng từ', 'sổ sách', 'kế toán')) return 'Kế toán';
  if (co('giấy phép', 'đăng ký', 'pháp lý')) return 'Pháp lý – ĐKKD';
  return '';
}

/** Phần cấu hình Bảng việc ảnh hưởng tới việc sinh. */
export interface CauHinhSinhViec {
  pmkt_mau: string;
  /** Việc nhập liệu chỉ sinh từ tháng này. */
  pmkt_tu: string;
  /** Q6: đầu việc chỉ áp dụng cho khách được chọn tay (mã mẫu → mã khách). */
  chi_khach: Readonly<Record<string, readonly string[]>>;
  buoc: readonly BuocNhapLieu[];
}

export interface ViecDuKien {
  ma_kh: string;
  ma_mau: string;
  ky: string;
  tieu_de: string;
  ngay_tao: string;
  han: string;
  nguoi_thuc_hien: string | null;
  uu_tien: string;
  danh_muc: string;
  checklist: string[];
  /** Phiếu báo cáo `nhap` sinh kèm; null khi mẫu không có loại báo cáo. */
  bao_cao: {
    loai_bc: string;
    nguoi_lap: string | null;
    ngay_lap: string;
    han_nop: string;
    tinh_trang_ps: 'co_phat_sinh';
    trang_thai: 'nhap';
  } | null;
}

export interface KeHoachSinhViec {
  viec: ViecDuKien[];
  chung_tu: { ma_kh: string; ky: string; loai: string }[];
  bo_qua: { da_co: number; khong_khop: number; chua_toi_ngay: number };
}

/**
 * `task_plan_` + phần dựng phiếu của `task_generate_`. Chống trùng theo `(khách, mẫu, kỳ)` trên **mọi** việc
 * đã có, kể cả đã hủy (Q5), nên chạy lại không sinh thêm.
 */
export function lap_ke_hoach_viec_dinh_ky(p: {
  ngay_chay: string;
  ngay_le: ReadonlySet<string>;
  ep?: boolean;
  mau: readonly MauViec[];
  khach: readonly KhachSinhViec[];
  dich_vu: readonly (DichVuCuaKhach & { ma_kh: string })[];
  viec_da_co: readonly { ma_kh: string; ma_mau: string | null; ky: string | null }[];
  chung_tu_da_co: readonly { ma_kh: string; ky: string; loai: string }[];
  loai_chung_tu: readonly string[];
  quy_tac_chung_tu?: Readonly<Record<string, QuyTacApDung>>;
  /** Cài đặt `MauSinhChecklist`: chỉ mẫu này sinh dòng hồ sơ chứng từ. */
  mau_sinh_chung_tu?: string;
  cau_hinh: CauHinhSinhViec;
  /** Mã khách → tài khoản khách đang dùng (`PMKT_ThongTin.TaiKhoan`). */
  tai_khoan?: Readonly<Record<string, readonly string[]>>;
  loc?: { mau?: readonly string[]; khach?: readonly string[]; nhan_vien?: string };
}): KeHoachSinhViec {
  const loc_mau = p.loc?.mau ?? [];
  const loc_khach = p.loc?.khach ?? [];
  const nv = p.loc?.nhan_vien;
  const ds_mau = p.mau.filter((t) => t.kich_hoat && (!loc_mau.length || loc_mau.includes(t.ma)));
  const ds_khach = p.khach.filter(
    (k) =>
      (!loc_khach.length || loc_khach.includes(k.ma)) &&
      (!nv || k.nv_phu_trach === nv || k.nv_phap_ly === nv),
  );
  const dv_theo_khach = new Map<string, DichVuCuaKhach[]>();
  for (const s of p.dich_vu) {
    const ds = dv_theo_khach.get(s.ma_kh);
    if (ds) ds.push(s);
    else dv_theo_khach.set(s.ma_kh, [s]);
  }
  const khoa = (...x: (string | null)[]) => x.join('|');
  const da_co = new Set(
    p.viec_da_co.filter((c) => c.ma_mau).map((c) => khoa(c.ma_kh, c.ma_mau, c.ky)),
  );
  const ct_da_co = new Set(p.chung_tu_da_co.map((c) => khoa(c.ma_kh, c.ky, c.loai)));
  const mau_ct = p.mau_sinh_chung_tu || 'M01';
  const out: KeHoachSinhViec = {
    viec: [],
    chung_tu: [],
    bo_qua: { da_co: 0, khong_khop: 0, chua_toi_ngay: 0 },
  };
  const { pmkt_mau, pmkt_tu, chi_khach } = p.cau_hinh;

  for (const mau of ds_mau) {
    const ky = ky_va_han_cua_mau(mau, p.ngay_chay, p.ngay_le, p.ep);
    if (!ky) {
      out.bo_qua.chua_toi_ngay++;
      continue;
    }
    const la_pmkt = !!pmkt_mau && mau.ma === pmkt_mau && /^\d{4}-\d{2}$/.test(ky.ky);
    const chi = chi_khach[mau.ma] ?? [];
    for (const kh of ds_khach) {
      const k = khoa(kh.ma, mau.ma, ky.ky);
      if (da_co.has(k)) {
        if (kh.trang_thai === 'dang_hop_tac') out.bo_qua.da_co++;
        continue;
      }
      if (!mau_ap_dung_cho(mau, kh, dv_theo_khach.get(kh.ma) ?? [], ky.cuoi_ky)) {
        if (loc_khach.length || kh.trang_thai === 'dang_hop_tac') out.bo_qua.khong_khop++;
        continue;
      }
      if ((la_pmkt && pmkt_tu && ky.ky < pmkt_tu) || (chi.length && !chi.includes(kh.ma))) {
        out.bo_qua.khong_khop++;
        continue;
      }
      da_co.add(k);
      const buoc_rieng = la_pmkt
        ? buoc_cua_viec({
            buoc: p.cau_hinh.buoc,
            khach: kh,
            ky: ky.ky,
            tai_khoan: p.tai_khoan?.[kh.ma],
          })
        : [];
      out.viec.push({
        ma_kh: kh.ma,
        ma_mau: mau.ma,
        ky: ky.ky,
        tieu_de: `${mau.ten_viec} – ${ky.ky}`,
        ngay_tao: p.ngay_chay,
        han: ky.han,
        nguoi_thuc_hien: kh.nv_phu_trach,
        uu_tien: mau.uu_tien || 'trung_binh',
        danh_muc:
          mau.danh_muc ||
          doan_danh_muc({ loai_bc: mau.loai_bc, ten_viec: mau.ten_viec, ma_mau: mau.ma }),
        checklist: buoc_rieng.length ? buoc_rieng : tach_checklist(mau.checklist),
        bao_cao: mau.loai_bc
          ? {
              loai_bc: mau.loai_bc,
              nguoi_lap: kh.nv_phu_trach,
              ngay_lap: p.ngay_chay,
              han_nop: ky.han,
              tinh_trang_ps: 'co_phat_sinh',
              trang_thai: 'nhap',
            }
          : null,
      });
      if (mau.ma !== mau_ct) continue;
      for (const loai of loai_chung_tu_cua_khach(kh, p.loai_chung_tu, p.quy_tac_chung_tu)) {
        const kct = khoa(kh.ma, ky.ky, loai);
        if (ct_da_co.has(kct)) continue;
        ct_da_co.add(kct);
        out.chung_tu.push({ ma_kh: kh.ma, ky: ky.ky, loai });
      }
    }
  }
  return out;
}
