/**
 * Báo giá, viết lại `Business.js:quote_price_`, `quote_save_`, `Billing.js:bestMatch_`, `priceFixed_`,
 * `vatRate_`, `Manage.js:qo_linkApi_`, `qo_publicData_`, `qo_decideCore_`, `Business.js:contract_refresh_`
 * (phần báo giá). Mã trạng thái theo `ENUM_NGHIEP_VU.TT_BG`.
 */
import { cong_ngay } from './ky.js';
import { LoiNghiepVu } from './loi.js';

export type TrangThaiBaoGia =
  'nhap' | 'da_gui' | 'khach_dong_y' | 'yeu_cau_sua' | 'chap_nhan' | 'tu_choi' | 'het_hieu_luc';

/** `quote_save_`: hiệu lực mặc định kể từ ngày lập. */
export const HIEU_LUC_BAO_GIA_NGAY = 30;
/** Cài đặt `BG_HanLinkNgay` mặc định. */
export const HAN_LINK_NGAY = 30;
export const THUE_VAT_MAC_DINH = 'vat_8';

const thuoc = (ds: readonly TrangThaiBaoGia[], tt: string | null) =>
  (ds as readonly string[]).includes(tt ?? '');

/** Được sửa nội dung. */
export const bao_gia_sua_duoc = (tt: string | null) => thuoc(['nhap', 'da_gui', 'yeu_cau_sua'], tt);

/** Được tạo link gửi khách (`qo_linkApi_`). */
export const bao_gia_gui_duoc = (tt: string | null) =>
  thuoc(['nhap', 'da_gui', 'yeu_cau_sua', 'khach_dong_y'], tt);

/** Nhân viên đánh dấu Từ chối. */
export const bao_gia_tu_choi_duoc = (tt: string | null) =>
  thuoc(['nhap', 'da_gui', 'yeu_cau_sua', 'khach_dong_y'], tt);

/** `qo_linkApi_`: Nháp, Yêu cầu sửa thành Đã gửi; trạng thái khác giữ nguyên. */
export function trang_thai_sau_gui(tt: string | null): TrangThaiBaoGia {
  return tt === 'nhap' || tt === 'yeu_cau_sua' ? 'da_gui' : (tt as TrangThaiBaoGia);
}

// ── Giá gợi ý ─────────────────────────────────────────────────────────

export interface DongGia {
  khach_hang_id: string | null;
  linh_vuc: string | null;
  don_gia: number | null;
  kich_hoat: boolean;
}

/** `bestMatch_`: dòng giá riêng của khách, rồi theo lĩnh vực, rồi dòng chung. */
export function chon_dong_gia<T extends Pick<DongGia, 'khach_hang_id' | 'linh_vuc'>>(
  dong: readonly T[],
  khach: { id: string | null; linh_vuc: string | null },
): T[] {
  const rieng = dong.filter((r) => r.khach_hang_id && r.khach_hang_id === khach.id);
  if (rieng.length) return rieng;
  const theoLv = dong.filter(
    (r) => !r.khach_hang_id && r.linh_vuc && r.linh_vuc === khach.linh_vuc,
  );
  if (theoLv.length) return theoLv;
  return dong.filter((r) => !r.khach_hang_id && !r.linh_vuc);
}

/** `priceFixed_`: chỉ xét dòng đang kích hoạt; không có thì 0. */
export function gia_co_dinh(
  dong: readonly DongGia[],
  khach: { id: string | null; linh_vuc: string | null },
): number {
  const m = chon_dong_gia(
    dong.filter((r) => r.kich_hoat),
    khach,
  )[0];
  return m?.don_gia ?? 0;
}

// ── Tính tiền ─────────────────────────────────────────────────────────

/** `vatRate_`: mã `vat_N` → N; KCT, KKKNT, trống → 0. */
export function ti_le_vat(ma: string | null | undefined): number {
  const m = /^vat_(\d+)$/.exec(ma ?? '');
  return m ? Number(m[1]) : 0;
}

/** `money_`. */
export const lam_tron_tien = (n: number) => Math.round(n || 0);

export interface DongBaoGiaNhap {
  don_gia: number;
  so_luong: number | null;
  tuy_chon: boolean;
  /** "Giới thiệu – NCC thu trực tiếp". */
  ncc_thu: boolean;
  /** Thuế suất người dùng ghi trên dòng. */
  thue_vat: string | null;
  /** `CH_DichVu.ThueVAT_Ban`. */
  thue_vat_danh_muc: string | null;
}

export interface DongBaoGiaTinh {
  so_luong: number;
  don_gia: number;
  thanh_tien: number;
  tuy_chon: boolean;
  /** Dòng thường không khai thuế riêng thì null: dùng thuế của báo giá. */
  thue_vat: string | null;
  tien_vat: number;
  /** Chỉ dòng NCC thu trực tiếp: số tiền khách trả cho NCC. */
  gia_ncc: number | null;
}

export interface TongBaoGia {
  dong: DongBaoGiaTinh[];
  thue_vat: string;
  tong_truoc_thue: number;
  tien_vat: number;
  tong_tien: number;
  gia_tri_gt: number;
}

/**
 * `quote_save_`: thành tiền và VAT làm tròn theo từng dòng. Dòng NCC thu trực tiếp và dòng tùy
 * chọn không cộng vào tổng. Không có chiết khấu.
 */
export function tinh_bao_gia(
  dong: readonly DongBaoGiaNhap[],
  p: { thue_vat: string | null; thue_vat_mac_dinh?: string | null },
): TongBaoGia {
  const thue = p.thue_vat || p.thue_vat_mac_dinh || THUE_VAT_MAC_DINH;
  let tong = 0;
  let vat = 0;
  let gt = 0;
  const out = dong.map((d): DongBaoGiaTinh => {
    const so_luong = d.so_luong || 1;
    const don_gia = d.don_gia || 0;
    const thanh_tien = lam_tron_tien(don_gia * so_luong);
    const chung = { so_luong, don_gia, thanh_tien };
    if (d.ncc_thu) {
      const thue_vat = d.thue_vat || d.thue_vat_danh_muc || thue;
      const tien_vat = lam_tron_tien((thanh_tien * ti_le_vat(thue_vat)) / 100);
      gt += thanh_tien + tien_vat;
      return { ...chung, tuy_chon: false, thue_vat, tien_vat, gia_ncc: thanh_tien + tien_vat };
    }
    const thue_vat = d.thue_vat || d.thue_vat_danh_muc || null;
    const tien_vat = lam_tron_tien((thanh_tien * ti_le_vat(thue_vat || thue)) / 100);
    if (!d.tuy_chon) {
      tong += thanh_tien;
      vat += tien_vat;
    }
    return { ...chung, tuy_chon: d.tuy_chon, thue_vat, tien_vat, gia_ncc: null };
  });
  return {
    dong: out,
    thue_vat: thue,
    tong_truoc_thue: tong,
    tien_vat: vat,
    tong_tien: tong + vat,
    gia_tri_gt: gt,
  };
}

/** Hoa hồng NCC ghi dạng "10%" hoặc số tiền (`quote_save_`). */
export function hoa_hong_ncc_hop_le(muc: string): boolean {
  return /^(\d+(\.\d+)?\s*%|\d{1,15})$/.test(muc.trim());
}

// ── Link công khai ────────────────────────────────────────────────────

/** `qo_linkApi_`: hạn link là ngày hiệu lực nếu chưa qua, không thì hôm nay + N ngày. */
export function han_link(
  hieu_luc_den: string | null,
  hom_nay: string,
  so_ngay = HAN_LINK_NGAY,
): string {
  return hieu_luc_den && hieu_luc_den >= hom_nay
    ? hieu_luc_den
    : cong_ngay(hom_nay, so_ngay || HAN_LINK_NGAY);
}

/** `qo_publicData_`: trạng thái khách nhìn thấy và có được phản hồi không. */
export function trang_thai_cong_khai(p: {
  trang_thai: string | null;
  hieu_luc_den: string | null;
  han_link: string;
  hom_nay: string;
}): { trang_thai: string | null; cho_phep_phan_hoi: boolean } {
  const mo = thuoc(['nhap', 'da_gui', 'yeu_cau_sua'], p.trang_thai);
  const het = mo && (p.han_link < p.hom_nay || (!!p.hieu_luc_den && p.hieu_luc_den < p.hom_nay));
  return {
    trang_thai: het ? 'het_hieu_luc' : p.trang_thai,
    cho_phep_phan_hoi: !het && p.trang_thai === 'da_gui',
  };
}

export type QuyetDinhKhach = 'dong_y' | 'yeu_cau_sua' | 'tu_choi';

/** `qo_decideCore_`: đồng ý phải ghi tên; yêu cầu sửa và từ chối phải ghi lý do. */
export function quyet_dinh_khach(p: {
  quyet_dinh: QuyetDinhKhach;
  ten?: string | null;
  y_kien?: string | null;
}): { trang_thai: TrangThaiBaoGia; ten: string; y_kien: string } {
  const ten = (p.ten ?? '').trim().slice(0, 120);
  const y_kien = (p.y_kien ?? '').trim().slice(0, 2000);
  if (p.quyet_dinh === 'dong_y' && !ten) {
    throw new LoiNghiepVu('ten_bat_buoc', 'Vui lòng ghi họ tên người xác nhận đồng ý.');
  }
  if (p.quyet_dinh !== 'dong_y' && !y_kien) {
    throw new LoiNghiepVu('y_kien_bat_buoc', 'Vui lòng ghi nội dung cần điều chỉnh hoặc lý do.');
  }
  const trang_thai = p.quyet_dinh === 'dong_y' ? 'khach_dong_y' : p.quyet_dinh;
  return { trang_thai, ten, y_kien };
}

/** `contract_refresh_`: Nháp, Đã gửi quá hạn thì Hết hiệu lực. */
export function bao_gia_qua_han(
  trang_thai: string | null,
  hieu_luc_den: string | null,
  hom_nay: string,
): boolean {
  return thuoc(['nhap', 'da_gui'], trang_thai) && !!hieu_luc_den && hieu_luc_den < hom_nay;
}

/**
 * Phiên bản báo giá (S55, quyết định C8): báo giá đã gửi (hoặc khách yêu cầu sửa) không sửa đè mà tạo
 * phiên bản mới; bản cũ thành `thay_the` và chỉ đọc. Nháp sửa tại chỗ.
 */
export const bao_gia_tao_phien_ban_duoc = (tt: string | null) =>
  thuoc(['da_gui', 'yeu_cau_sua'], tt);

/** Báo giá ở phiên bản nào cũng chấp nhận được trừ bản đã bị thay. */
export const bao_gia_da_bi_thay = (tt: string | null) => tt === 'thay_the';

/** Mã phiên bản: bản 1 giữ mã gốc, bản n ≥ 2 thêm hậu tố `-vN`. */
export const ma_phien_ban_bao_gia = (ma_goc: string, phien_ban: number) =>
  phien_ban <= 1 ? ma_goc : `${ma_goc}-v${phien_ban}`;
