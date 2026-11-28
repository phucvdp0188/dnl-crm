/**
 * Chấp nhận báo giá, viết lại phần quyết định của `Business.js:quote_accept_`,
 * `Links.js:dv_dinhKy_`, `Portal.js:kt_checkNv_`, `kh_keToan_`.
 * Phần ghi (tạo khách, đơn, hợp đồng) nằm ở API, trong một transaction.
 */
import type { LoaiHopDong } from './hop-dong.js';
import { LoiNghiepVu } from './loi.js';
import { chi_thuoc_mang, type MangRieng } from './mang.js';

/** Chỉ chấp nhận báo giá còn mở. Hệ cũ cho cả Từ chối, Hết hiệu lực (chủ dự án duyệt ở S4b). */
export function kiem_chap_nhan(trang_thai: string | null): void {
  if (trang_thai === 'chap_nhan') {
    throw new LoiNghiepVu('bao_gia_da_chap_nhan', 'Báo giá đã được chấp nhận trước đó.');
  }
  if (!['nhap', 'da_gui', 'khach_dong_y'].includes(trang_thai ?? '')) {
    throw new LoiNghiepVu(
      'bao_gia_khong_chap_nhan',
      'Chỉ chấp nhận báo giá đang Nháp, Đã gửi hoặc Khách đồng ý.',
    );
  }
}

export interface DongChapNhan {
  tuy_chon: boolean;
  ncc_thu: boolean;
  cach_tinh_phi: string | null;
  /** Từ danh mục dịch vụ. */
  chu_ky_thu: string | null;
  loai_sp: string | null;
}

/**
 * `dv_dinhKy_`: thu theo tháng, quý, năm và không phải sản phẩm (hoặc tính bậc thang) → dịch vụ
 * khách dùng; còn lại vào đơn hàng. Dòng tùy chọn bỏ qua.
 */
export function tach_dong_chap_nhan<T extends DongChapNhan>(
  dong: readonly T[],
): { dinh_ky: T[]; mot_lan: T[] } {
  const dinh_ky: T[] = [];
  const mot_lan: T[] = [];
  for (const d of dong) {
    if (d.tuy_chon) continue;
    const dk =
      !d.ncc_thu &&
      ((['thang', 'quy', 'nam'].includes(d.chu_ky_thu ?? '') && !d.loai_sp) ||
        d.cach_tinh_phi === 'bac_thang');
    (dk ? dinh_ky : mot_lan).push(d);
  }
  return { dinh_ky, mot_lan };
}

/** `quote_accept_`: mức phí riêng chỉ ghi khi khác giá chuẩn; bậc thang không ghi. */
export function muc_phi_rieng(p: {
  cach_tinh_phi: string | null;
  don_gia: number;
  gia_chuan: number;
}): number | null {
  if (p.cach_tinh_phi === 'bac_thang') return null;
  return p.don_gia !== p.gia_chuan ? p.don_gia : null;
}

/** `quote_accept_`: toàn dịch vụ Pháp lý → hợp đồng pháp lý; còn lại hợp đồng kế toán. */
export function loai_hop_dong_khi_chap_nhan(nhom_dv: readonly (string | null)[]): LoaiHopDong {
  return nhom_dv.length && nhom_dv.every((n) => n === 'phap_ly')
    ? 'dich_vu_phap_ly_dkkd'
    : 'dich_vu_ke_toan';
}

/** Loại hình mặc định của khách tạo từ báo giá. */
export function loai_hinh_tu_loai_kh(loai_kh: string | null): string {
  return loai_kh === 'ho_kinh_doanh'
    ? 'ho_kinh_doanh'
    : loai_kh === 'ca_nhan'
      ? 'khac'
      : 'tnhh_1_tv';
}

/** `kt_nhom_`: nhóm dịch vụ thuộc riêng mảng Kế toán. */
export const la_dich_vu_ke_toan = (nhom_dv: string | null) =>
  chi_thuoc_mang('NhomDV', nhom_dv) === 'ke_toan';

/** `kh_activeServices_`: dịch vụ không tạm dừng, đã bắt đầu và chưa kết thúc trước tháng này. */
export function dich_vu_dang_dung(
  dv: { trang_thai: string | null; tu_ngay: string | null; den_ngay: string | null },
  hom_nay: string,
): boolean {
  return (
    dv.trang_thai !== 'tam_dung' &&
    (!dv.tu_ngay || dv.tu_ngay <= hom_nay) &&
    (!dv.den_ngay || dv.den_ngay >= `${hom_nay.slice(0, 8)}01`)
  );
}

/** `kt_checkNv_`: NV kế toán phải là nhân viên đang hoạt động, không thuộc riêng mảng Pháp lý. */
export function kiem_nv_ke_toan(
  nv: { ho_ten: string; dang_hoat_dong: boolean; mang: MangRieng | null } | null,
): void {
  if (!nv) throw new LoiNghiepVu('nv_ke_toan_bat_buoc', 'Chọn NV kế toán phụ trách.');
  if (!nv.dang_hoat_dong) throw new LoiNghiepVu('nv_ke_toan_sai', 'NV kế toán không hợp lệ.');
  if (nv.mang === 'phap_ly') {
    throw new LoiNghiepVu(
      'nv_ke_toan_sai',
      `${nv.ho_ten} thuộc mảng Pháp lý, không chọn làm NV kế toán.`,
    );
  }
}
