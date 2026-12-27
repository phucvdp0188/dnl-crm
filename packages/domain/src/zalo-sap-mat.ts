/**
 * "Khách sắp mất Zalo" (menu 06): ai cần được nhắc riêng trước khi cửa sổ tương tác Zalo đóng.
 *
 * Nguồn: `ZaloKB.js:zlkb_sapDong_`, `zlkb_tick_`; lời nhắn soạn sẵn ở `AppWorkflow.html` route `zalo-kh` (3.16.30).
 * Quyết định 2026-12-26: **một dòng mỗi người liên hệ**, liệt kê các doanh nghiệp (hệ cũ: một dòng mỗi cặp
 * người liên hệ–doanh nghiệp). Câu chữ bỏ "bấm 1 nút" vì tin giữ kết nối của hệ mới không có nút.
 *
 * Hàm thuần: thời điểm và cấu hình là tham số. Phạm vi và trạng thái khách do nơi gọi lọc trước.
 */
import { CUA_SO_MAC_DINH, cua_so_zalo, trong_gio_gui } from './kenh-gui.js';
import type { CauHinhCuaSo, LienKetZalo } from './kenh-gui.js';

const NGAY = 86_400_000;

/** Còn mở và còn từ chừng này giờ trở xuống là "sắp đóng". */
export const SAP_DONG_GIO = 48;
/** Cửa sổ đã đóng chỉ còn được liệt kê khi lần nhắn OA gần nhất trong chừng này ngày. */
export const DONG_GAN_DAY_NGAY = 14;

export interface NguoiSapMat extends LienKetZalo {
  readonly zalo_uu_tien_email: boolean;
  /** Số tin giữ kết nối chưa được phản hồi. */
  readonly zalo_khong_ph: number | null;
}

export interface TinhTrangSapMat {
  readonly mo: boolean;
  readonly con_gio: number | null;
}

/** null = không thuộc danh sách. */
export function tinh_trang_sap_mat(
  nguoi: NguoiSapMat,
  now: Date,
  ch: CauHinhCuaSo = CUA_SO_MAC_DINH,
): TinhTrangSapMat | null {
  const w = cua_so_zalo(nguoi, now, ch);
  if (!w.da_lien_ket) return null;
  const sap_dong = w.mo && w.con_gio! <= SAP_DONG_GIO;
  const cuoi = nguoi.zalo_tuong_tac_cuoi;
  const dong_gan_day =
    !w.mo && !!cuoi && cuoi.getTime() >= now.getTime() - DONG_GAN_DAY_NGAY * NGAY;
  if (!sap_dong && !dong_gan_day && !nguoi.zalo_uu_tien_email) return null;
  return { mo: w.mo, con_gio: w.con_gio };
}

/** Còn mở trước, rồi giờ còn lại tăng dần (chưa từng nhắn tính là 0). */
export function so_sanh_sap_mat(a: TinhTrangSapMat, b: TinhTrangSapMat): number {
  return Number(b.mo) - Number(a.mo) || (a.con_gio ?? 0) - (b.con_gio ?? 0);
}

/** Số đầu trang. `sap_dong` không gồm người còn mở trên 48 giờ (chỉ vào danh sách vì ưu tiên email). */
export function dem_sap_mat(ds: readonly TinhTrangSapMat[]): {
  sap_dong: number;
  da_dong: number;
} {
  return {
    sap_dong: ds.filter((x) => x.mo && x.con_gio! <= SAP_DONG_GIO).length,
    da_dong: ds.filter((x) => !x.mo).length,
  };
}

/** `zlkb_tick_`: chỉ báo người đã được nhắc ít nhất một lần, còn mở và còn ≤ 48 giờ. */
export function can_bao_sap_mat(
  nguoi: NguoiSapMat,
  now: Date,
  ch: CauHinhCuaSo = CUA_SO_MAC_DINH,
): boolean {
  if (!((nguoi.zalo_khong_ph ?? 0) >= 1)) return false;
  const w = cua_so_zalo(nguoi, now, ch);
  return w.mo && w.con_gio! <= SAP_DONG_GIO;
}

/** Khung giờ Việt Nam gửi thông báo: [09:00, 12:00). */
export function trong_khung_bao_sap_mat(now: Date): boolean {
  return trong_gio_gui(now, '09:00', '12:00');
}

/** Lời nhắn nhân viên chép để gửi qua Zalo cá nhân hoặc đọc khi gọi điện. */
export function loi_nhan_sap_mat(p: {
  ho_ten: string;
  vai_tro: readonly string[];
  ten_oa: string | null;
  ten_viet_tat: string | null;
}): string {
  const goi = p.vai_tro.some((v) => /giám đốc/i.test(v.normalize('NFC'))) ? 'Anh/chị' : 'Chị/anh';
  const ten = p.ho_ten.trim().split(/\s+/).pop() ?? '';
  return (
    `${ten ? `${goi} ${ten}` : goi} ơi, anh/chị nhắn giúp em 1 tin (ví dụ “OK”) vào Zalo OA “${p.ten_oa || 'OA'}” ` +
    `để ${p.ten_viet_tat || 'Công ty'} tiếp tục gửi thông báo dịch vụ qua Zalo nhé. Cảm ơn anh/chị!`
  );
}
