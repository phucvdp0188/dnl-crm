/**
 * Ai được xem, điều chỉnh, chốt, xác nhận, chi, mở lại bảng KPI & thù lao (K25, menu 20, 21). Viết lại phần
 * quy tắc của `Kpi.js:kpi_canSee_`, `kpi_adjust_`, `kpi_close_`, `kpi_reopen_`, `kpi_confirm_`, `kpi_pay_` và
 * `Manage.js:kk_close_`, `kk_reopen_`, `kk_mucSave_`. Thuần: người gọi đọc và ghi.
 */
import type { MucThuong } from './kpi-ke-toan.js';
import { LoiNghiepVu } from './loi.js';
import { lam_tron_dong, viet_tien } from './tien.js';
import type { DieuChinhLuong } from './thu-lao-cong-doan.js';

/** `E.TT_KPI`; `da_chot` cũng là trạng thái duy nhất của bảng kế toán. */
export const TT_CHOT_LUONG = {
  da_chot: 'Đã chốt',
  nv_xac_nhan: 'NV đã xác nhận',
  da_chi_dot_1: 'Đã chi đợt 1',
  da_chi_du: 'Đã chi đủ',
} as const;
export type TrangThaiChotLuong = keyof typeof TT_CHOT_LUONG;

export interface NguoiThaoTacKpi {
  id: string;
  la_admin: boolean;
  /** Quyền `KPI_XEM`, `KPI_CHOT`, `CAIDAT` (đã tính cấp thêm / thu hồi). */
  kpi_xem: boolean;
  kpi_chot: boolean;
  cai_dat: boolean;
  /** `scopeUsers_`. */
  pham_vi: ReadonlySet<string>;
}

const chot_duoc = (u: NguoiThaoTacKpi) => u.la_admin || u.kpi_chot;

/** `kpi_canSee_`: của mình, Admin, hoặc người trong nhóm khi có quyền xem / chốt. */
export function duoc_xem_phieu(u: NguoiThaoTacKpi, nguoi: string): boolean {
  if (u.id === nguoi || u.la_admin) return true;
  return (u.kpi_xem || u.kpi_chot) && u.pham_vi.has(nguoi);
}

/** Xem bảng của cả nhóm (`kpi_team_`, `kk_team_`). */
export const duoc_xem_nhom = (u: NguoiThaoTacKpi) => u.la_admin || u.kpi_xem || u.kpi_chot;

const la_ky_thang = (ky: string) => /^\d{4}-\d{2}$/.test(ky);

function doi_quyen_chot(u: NguoiThaoTacKpi, viec: string): void {
  if (!chot_duoc(u)) throw new LoiNghiepVu('khong_co_quyen', `Bạn không có quyền ${viec}.`);
}

/** Kiểm trước khi chốt. `cho_thang_nay`: chỉ bảng pháp lý / 3P cho phép chốt tháng chưa hết. */
export function kiem_chot_thang(
  u: NguoiThaoTacKpi,
  p: { ky: string; hom_nay: string; loai: 'phap_ly' | 'ke_toan'; cho_thang_nay?: boolean },
): void {
  doi_quyen_chot(u, p.loai === 'ke_toan' ? 'chốt KPI' : 'chốt bảng KPI');
  if (!la_ky_thang(p.ky)) throw new LoiNghiepVu('thieu_thang', 'Chọn tháng cần chốt.');
  const chua_het = p.ky >= p.hom_nay.slice(0, 7);
  if (chua_het && !(p.loai === 'phap_ly' && p.cho_thang_nay)) {
    const chi_tiet = p.loai === 'phap_ly' ? ` (tháng ${p.ky} chưa hết)` : '';
    throw new LoiNghiepVu('thang_chua_het', `Chỉ chốt tháng đã kết thúc${chi_tiet}.`);
  }
}

/**
 * Trong một lần chốt, người này có được chốt không (không được thì bỏ qua, không báo lỗi). `tinh_lai`: tính
 * lại bảng đã chốt (sau điều chỉnh, chấm công). Bảng kế toán: chốt cả nhóm bỏ qua người đã chốt, chốt riêng
 * thì tính lại.
 */
export function chot_nguoi_nay(
  u: NguoiThaoTacKpi,
  p: {
    nguoi: string;
    loai: 'phap_ly' | 'ke_toan';
    da_chot: TrangThaiChotLuong | null;
    ca_nhom: boolean;
    tinh_lai?: boolean;
  },
): boolean {
  if (!duoc_xem_phieu(u, p.nguoi) || (p.nguoi === u.id && !u.la_admin)) return false;
  if (!p.da_chot) return true;
  if (p.loai === 'ke_toan') return !p.ca_nhom;
  return p.da_chot === 'da_chot' || !!p.tinh_lai;
}

/** `kpi_adjust_`: điều chỉnh gắn với bảng đã chốt và chưa được xác nhận. Trả danh sách đã làm sạch. */
export function kiem_dieu_chinh(
  u: NguoiThaoTacKpi,
  p: {
    nguoi: string;
    ky: string;
    da_chot: TrangThaiChotLuong | null;
    dong: readonly { ten?: string; so_tien?: unknown; dot?: unknown; ly_do?: string }[];
    luc: string;
  },
): DieuChinhLuong[] {
  doi_quyen_chot(u, 'điều chỉnh bảng KPI');
  if (!la_ky_thang(p.ky) || !duoc_xem_phieu(u, p.nguoi)) {
    throw new LoiNghiepVu('thieu_thang', 'Thiếu tháng hoặc nhân viên.');
  }
  const dong = p.dong
    .map((x): DieuChinhLuong => ({
      ten: (x.ten ?? '').trim().slice(0, 120),
      so_tien: lam_tron_dong(Number(String(x.so_tien).replace(/[^\d-]/g, '')) || 0),
      dot: Number(x.dot) === 2 ? 2 : 1,
      ly_do: (x.ly_do ?? '').trim().slice(0, 300),
      boi: u.id,
      luc: p.luc,
    }))
    .filter((x) => x.ten && x.so_tien);
  if (!p.da_chot) {
    throw new LoiNghiepVu(
      'chua_chot',
      'Hãy chốt tháng trước rồi mới thêm điều chỉnh (điều chỉnh gắn với bảng đã chốt).',
    );
  }
  if (p.da_chot !== 'da_chot') {
    throw new LoiNghiepVu(
      'da_xac_nhan',
      'Bảng đã được nhân viên xác nhận / đã chi, không sửa được. Admin mở chốt nếu cần.',
    );
  }
  return dong;
}

/** `kpi_reopen_`, `kk_reopen_`: chỉ Admin; bảng đã chi tiền thì không mở lại. */
export function kiem_mo_chot(
  u: NguoiThaoTacKpi,
  p: { da_chot: TrangThaiChotLuong | null; phieu_chi: readonly (string | null)[] },
): void {
  if (!u.la_admin) throw new LoiNghiepVu('khong_co_quyen', 'Chỉ Admin mở lại bảng đã chốt.');
  if (!p.da_chot) throw new LoiNghiepVu('chua_chot', 'Bảng chưa chốt.');
  const da_chi = p.phieu_chi.filter(Boolean);
  if (da_chi.length) {
    throw new LoiNghiepVu('da_chi', `Bảng đã chi tiền (${da_chi.join(', ')}), không mở lại được.`);
  }
}

/** `kpi_confirm_`: nhân viên xác nhận bảng của chính mình. */
export function kiem_xac_nhan(
  u: Pick<NguoiThaoTacKpi, 'id'>,
  p: { nguoi: string; da_chot: TrangThaiChotLuong | null },
): 'nv_xac_nhan' {
  if (u.id !== p.nguoi || p.da_chot !== 'da_chot') {
    throw new LoiNghiepVu('khong_xac_nhan', 'Bảng tháng này chưa chốt hoặc đã xác nhận.');
  }
  return 'nv_xac_nhan';
}

export interface BangDaChot {
  trang_thai: TrangThaiChotLuong;
  dot1: number;
  dot2: number;
  /** Mã phiếu chi (hoặc dấu "đã chi ngoài sổ"); `null` = chưa chi. */
  phieu_chi_1: string | null;
  phieu_chi_2: string | null;
}

export interface KetQuaChi {
  dot: 1 | 2;
  so_tien: number;
  /** Ghi phiếu chi vào sổ thu chi (đối tượng Nhân viên). */
  ghi_phieu: boolean;
  trang_thai: TrangThaiChotLuong;
  dien_giai: string;
}

/** `kpi_pay_`. */
export function chi_luong(
  u: NguoiThaoTacKpi,
  p: {
    bang: BangDaChot | null;
    dot: unknown;
    ghi_so_quy?: boolean;
    ky: string;
    ten_nguoi: string;
  },
): KetQuaChi {
  doi_quyen_chot(u, 'xác nhận chi lương');
  const cl = p.bang;
  if (!cl) throw new LoiNghiepVu('chua_chot', 'Chưa chốt bảng tháng này.');
  const dot = Number(p.dot) === 2 ? 2 : 1;
  const da = dot === 1 ? cl.phieu_chi_1 : cl.phieu_chi_2;
  if (da) throw new LoiNghiepVu('da_chi', `Đợt ${dot} đã chi (${da}).`);
  const so_tien = lam_tron_dong(dot === 1 ? cl.dot1 : cl.dot2);
  const xong1 = dot === 1 || !!cl.phieu_chi_1 || !(cl.dot1 > 0);
  const xong2 = dot === 2 || !!cl.phieu_chi_2 || !(cl.dot2 > 0);
  return {
    dot,
    so_tien,
    ghi_phieu: so_tien > 0 && p.ghi_so_quy !== false,
    trang_thai: xong1 && xong2 ? 'da_chi_du' : xong1 ? 'da_chi_dot_1' : cl.trang_thai,
    dien_giai: `Chi lương & thù lao đợt ${dot} tháng ${p.ky} – ${p.ten_nguoi}`,
  };
}

/** Nội dung thông báo khi chốt (`kpi_close_`). */
export const thong_bao_chot = (ky: string, net: number) => ({
  tieu_de: `Bảng KPI & thù lao tháng ${ky.slice(5)}/${ky.slice(0, 4)} đã chốt`,
  noi_dung: `Thực lĩnh ${viet_tien(net)} đ. Vào mục KPI & thù lao để xem và xác nhận.`,
});

/** Chặt hơn hệ cũ (chủ dự án chốt 2026-12-26): có `CAIDAT`, và không đặt mức của chính mình (Admin: được). */
export const duoc_dat_muc_thuong = (u: NguoiThaoTacKpi, nguoi: string) =>
  u.la_admin || (u.cai_dat && nguoi !== u.id);

/**
 * `kk_mucSave_`: đặt mức thưởng chuẩn riêng từ tháng `tu`; `muc` rỗng = bỏ mức riêng từ tháng đó. Trả lịch sử
 * mức mới của người đó.
 */
export function doi_muc_thuong(
  u: NguoiThaoTacKpi,
  p: {
    nguoi: string;
    tu: string;
    muc: unknown;
    lich_su: readonly MucThuong[];
    /** Tháng đã chốt KPI kế toán của người này. */
    thang_da_chot: readonly string[];
  },
): MucThuong[] {
  if (!u.cai_dat) throw new LoiNghiepVu('khong_co_quyen', 'Bạn không có quyền đổi mức thưởng.');
  if (!duoc_dat_muc_thuong(u, p.nguoi)) {
    throw new LoiNghiepVu('khong_co_quyen', 'Bạn không tự đặt được mức thưởng của chính mình.');
  }
  if (!la_ky_thang(p.tu)) throw new LoiNghiepVu('thieu_thang', 'Chọn tháng áp dụng.');
  const vuong = p.thang_da_chot.filter((k) => k >= p.tu).sort()[0];
  if (vuong) {
    throw new LoiNghiepVu(
      'thang_da_chot',
      `Tháng ${vuong} đã chốt KPI – chọn tháng áp dụng sau tháng đã chốt.`,
    );
  }
  const out = p.lich_su.filter((x) => x.nguoi === p.nguoi && x.tu !== p.tu);
  const nhap = String(p.muc ?? '').trim();
  if (nhap) {
    const muc = Math.max(0, lam_tron_dong(Number(nhap.replace(/[^\d]/g, '')) || 0));
    out.push({ nguoi: p.nguoi, tu: p.tu, muc });
  }
  return out;
}
