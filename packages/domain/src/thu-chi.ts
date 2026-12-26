/**
 * Sổ thu chi. Viết lại `Sales.js:tc_source_`, `tc_get_`, `tc_party_`, `tc_save_`, `tc_fix_`, `tc_cnUndo_`,
 * `tc_cnApply_`, `tc_delete_` (bản 3.16.26, chưa đối chiếu 3.16.28/29).
 * Enum nhận mã của hệ mới (`thu`, `chi`, `khach_hang`…).
 */
import { KHOAN_MUC_HOA_HONG_GT } from './don-hang.js';
import { LoiNghiepVu } from './loi.js';

/** `AppSales.html:TC_KM` – gợi ý khoản mục; người dùng vẫn gõ được khoản mục khác. */
export const KHOAN_MUC_GOI_Y = [
  'Chi phí văn phòng',
  'Thuê văn phòng',
  'Lương & phụ cấp',
  'Phí chuyển phát',
  'Phí ngân hàng',
  'Thuế, lệ phí',
  'Mua sắm thiết bị',
  'Tiếp khách',
  'Marketing',
  'Thu khác',
  'Hoàn ứng',
] as const;

export const KHOAN_MUC_DAI_TOI_DA = 80;

const TU_VE_LUONG = /\b(luong|thuong|thu lao|phu cap|bhxh)\b/;
const khong_dau = (s: string) =>
  s.normalize('NFD').replace(/\p{M}/gu, '').replace(/[đĐ]/g, 'd').toLowerCase();

/**
 * Phiếu sổ thu chi có thể lộ lương của một người, để ẩn danh thay số tiền (ADR-005, ADR-004 bổ sung S107):
 * phiếu không gắn chứng từ gốc mà đối tượng là nhân viên, hoặc khoản mục, ghi chú nói về lương. Cố ý nhận
 * rộng ("thương" cũng khớp): nhận thừa chỉ làm một số tiền trong bộ ẩn danh thành số giả.
 */
export function la_phieu_lien_quan_luong(p: {
  co_chung_tu: boolean;
  la_nhan_vien: boolean;
  khoan_muc: string;
  ghi_chu: string;
}): boolean {
  if (p.co_chung_tu) return false;
  return p.la_nhan_vien || TU_VE_LUONG.test(khong_dau(`${p.khoan_muc} ${p.ghi_chu}`));
}
export const TEN_DOI_TUONG_DAI_TOI_DA = 150;

export type NguonPhieu =
  'don_hang' | 'cong_no' | 'hoa_hong_ncc' | 'de_xuat' | 'kpi' | 'hoa_hong_ngt' | 'doi_tac';

/** `loai` của `tc_source_`; cũng là tên khoản chi khi phiếu không ghi khoản mục. */
export const NHAN_NGUON_PHIEU: Readonly<Record<NguonPhieu, string>> = {
  don_hang: 'Đơn hàng',
  cong_no: 'Công nợ phí dịch vụ',
  hoa_hong_ncc: 'Hoa hồng giới thiệu NCC',
  de_xuat: 'Đề xuất nội bộ',
  kpi: 'Chi KPI & thù lao',
  hoa_hong_ngt: 'Chi hoa hồng người giới thiệu',
  doi_tac: 'Thanh toán công nợ đối tác',
};

export interface PhieuNguon {
  co_don: boolean;
  co_phan_bo: boolean;
  khoan_muc: string | null;
  doi_tuong: string | null;
  ghi_chu: string | null;
  /** Phiếu của đề xuất nội bộ (cả hệ mới) hoặc chốt KPI chuyển từ hệ cũ (`thanh_toan.nguon_cu`). */
  nguon_cu: string | null;
  /** Là phiếu chi của một bảng hoa hồng người giới thiệu. */
  la_chi_hoa_hong: boolean;
}

/**
 * `tc_source_`: chứng từ gốc của phiếu; null = phiếu khác. Hoa hồng NCC xét trước đơn hàng (hệ cũ xét đơn
 * trước, rồi so trần đơn với tiền khách nên sai số): phiếu này chỉ sửa ghi chú.
 */
export function nguon_phieu(p: PhieuNguon): NguonPhieu | null {
  if (p.khoan_muc === KHOAN_MUC_HOA_HONG_GT) return 'hoa_hong_ncc';
  if (p.co_don) return 'don_hang';
  if (p.co_phan_bo) return 'cong_no';
  if (p.nguon_cu === 'de_xuat') return 'de_xuat';
  if (p.nguon_cu === 'kpi') return 'kpi';
  if (p.la_chi_hoa_hong) return 'hoa_hong_ngt';
  if (
    p.doi_tuong === 'doi_tac' &&
    !p.khoan_muc &&
    /công nợ|Thanh toán cho/i.test(p.ghi_chu ?? '')
  ) {
    return 'doi_tac';
  }
  return null;
}

/** `du`: sửa mọi trường. `tien`: số tiền, ngày và thông tin phụ. `ghi_chu`: chỉ thông tin phụ. */
export type MucSuaPhieu = 'du' | 'tien' | 'ghi_chu';

/**
 * `tc_get_`, `tc_delete_`: được sửa gì, được hủy không, hủy có cần lý do không. Phiếu chi trả đối tác sửa được
 * nhưng không hủy được (như hệ cũ).
 */
export function quyen_tren_phieu(
  nguon: NguonPhieu | null,
  co_don: boolean,
): { muc_sua: MucSuaPhieu; duoc_huy: boolean; can_ly_do: boolean } {
  const goc = nguon === 'don_hang' || nguon === 'cong_no';
  const hhCuaDon = nguon === 'hoa_hong_ncc' && co_don;
  return {
    muc_sua: goc ? 'tien' : nguon && nguon !== 'doi_tac' ? 'ghi_chu' : 'du',
    duoc_huy: !nguon || goc || hhCuaDon,
    can_ly_do: goc || hhCuaDon,
  };
}

/** `tc_save_`: khoản mục. Khoản mục hoa hồng NCC chỉ giữ được ở phiếu vốn đã mang nó. */
export function chuan_khoan_muc(moi: string | null, cu: string | null = null): string | null {
  const km = (moi ?? '').trim().slice(0, KHOAN_MUC_DAI_TOI_DA);
  if (km === KHOAN_MUC_HOA_HONG_GT && cu !== KHOAN_MUC_HOA_HONG_GT) {
    throw new LoiNghiepVu(
      'khoan_muc_danh_rieng',
      `Khoản mục "${KHOAN_MUC_HOA_HONG_GT}" dùng cho phiếu nhận hoa hồng từ NCC (trang Đối tác).`,
    );
  }
  return km || null;
}

export interface DoiTuongPhieu {
  doi_tuong: 'khach_hang' | 'doi_tac' | 'nguoi_gioi_thieu' | 'nhan_vien' | 'khac';
  /** Mã khách, đối tác, người giới thiệu, nhân viên; `khac` thì null. */
  ma_doi_tuong: string | null;
  ten_doi_tuong: string | null;
}

/** `tc_party_`: để trống đối tượng là "Khác"; đối tượng khác bắt buộc có mã. API kiểm mã tồn tại. */
export function chuan_doi_tuong(p: {
  doi_tuong?: string | null;
  ma_doi_tuong?: string | null;
  ten_doi_tuong?: string | null;
}): DoiTuongPhieu {
  const dt = (p.doi_tuong || 'khac') as DoiTuongPhieu['doi_tuong'];
  if (dt === 'khac') {
    const ten = (p.ten_doi_tuong ?? '').trim().slice(0, TEN_DOI_TUONG_DAI_TOI_DA);
    return { doi_tuong: dt, ma_doi_tuong: null, ten_doi_tuong: ten || null };
  }
  const ma = (p.ma_doi_tuong ?? '').trim();
  if (!ma) {
    throw new LoiNghiepVu('thieu_doi_tuong', 'Chọn đối tượng, hoặc để trống đối tượng.');
  }
  return { doi_tuong: dt, ma_doi_tuong: ma, ten_doi_tuong: null };
}

/** Tiền đã thu của đơn sau khi đổi (hoặc hủy, `moi` = 0) một phiếu khách. `tc_fix_`, `tc_delete_`. */
export function kiem_sua_phieu_don(p: {
  loai: 'thu' | 'chi';
  da_thu: number;
  tong_tien: number;
  cu: number;
  moi: number;
}): void {
  const dau = p.loai === 'chi' ? -1 : 1;
  const khac = p.da_thu - dau * p.cu;
  const sau = khac + dau * p.moi;
  if (p.loai === 'thu' && p.moi > 0 && sau > p.tong_tien) {
    throw new LoiNghiepVu(
      'thu_vuot_don',
      `Số tiền mới làm đơn thu vượt tổng tiền đơn. Tối đa: ${vnd(Math.max(0, p.tong_tien - khac))}đ.`,
    );
  }
  if (sau < 0) {
    throw new LoiNghiepVu(
      'hoan_vuot_da_thu',
      p.moi > 0
        ? 'Số hoàn tiền vượt số khách đã trả.'
        : 'Đơn đã có phiếu hoàn tiền lớn hơn số còn lại sau khi hủy. Hủy hoặc sửa phiếu hoàn tiền trước.',
    );
  }
}

/**
 * `tc_fix_` phần công nợ: hoàn phân bổ cũ rồi phân bổ số mới vào đúng các dòng của phiếu, theo thứ tự cũ.
 * `con_lai` là số còn phải thu hiện tại (đã trừ phiếu này). Dòng không được phân bổ thì bỏ khỏi phiếu.
 */
export function phan_bo_lai(
  dong: readonly { id: string; tien_cu: number; con_lai: number }[],
  so_tien: number,
): { id: string; so_tien: number }[] {
  const toiDa = dong.reduce((a, d) => a + Math.max(0, d.con_lai) + d.tien_cu, 0);
  const loi = () =>
    new LoiNghiepVu(
      'thu_vuot_cong_no',
      `Số tiền mới vượt số còn phải thu của các dòng công nợ trong phiếu (tối đa ${vnd(toiDa)}đ). Phần dư thu thêm bằng phiếu mới.`,
    );
  if (so_tien > toiDa) throw loi();
  let con = so_tien;
  const ra: { id: string; so_tien: number }[] = [];
  for (const d of dong) {
    const tra = Math.min(con, Math.max(0, d.con_lai + d.tien_cu));
    if (tra <= 0) continue;
    con -= tra;
    ra.push({ id: d.id, so_tien: tra });
  }
  if (con > 0) throw loi();
  return ra;
}

const vnd = (n: number) => n.toLocaleString('vi-VN');

/** `tc_fix_`: đổi số tiền hoặc ngày phải có lý do và để lại vết trong ghi chú. */
export function ghi_chu_sua_phieu(p: {
  ghi_chu: string | null;
  /** `yyyy-MM-dd HH:mm`, giờ Việt Nam. */
  luc: string;
  nguoi: string;
  tien_cu: number;
  tien_moi: number;
  ngay_cu: string | null;
  ngay_moi: string | null;
  ly_do: string | null;
}): string | null {
  const doiTien = p.tien_moi !== p.tien_cu;
  const doiNgay = p.ngay_moi !== p.ngay_cu;
  if (!doiTien && !doiNgay) return p.ghi_chu;
  const lyDo = chuan_ly_do(p.ly_do);
  const thay = [
    doiTien ? `${vnd(p.tien_cu)} → ${vnd(p.tien_moi)}đ` : null,
    doiNgay ? `ngày ${p.ngay_cu ?? ''} → ${p.ngay_moi ?? ''}` : null,
  ]
    .filter(Boolean)
    .join(', ');
  return `${p.ghi_chu ?? ''} [Sửa ${p.luc} ${p.nguoi}: ${thay} – ${lyDo}]`;
}

/** `tc_lyDo_`. */
export function chuan_ly_do(ly_do: string | null | undefined): string {
  const l = (ly_do ?? '').trim();
  if (!l) {
    throw new LoiNghiepVu('thieu_ly_do', 'Ghi lý do sửa hoặc hủy phiếu (VD: nhập nhầm số tiền).');
  }
  return l.slice(0, 300);
}
