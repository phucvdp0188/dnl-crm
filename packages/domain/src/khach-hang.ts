/** Quy tắc gán phụ trách và tạo khách, viết lại `Business.js:kh_save_`, `Leads.js:ch_convert_`. */
import { LoiNghiepVu } from './loi.js';
import type { MangRieng } from './mang.js';
import type { MaVaiTro } from './phan-quyen.js';

export interface NhanVien {
  id: string;
  ho_ten: string;
  vai_tro: MaVaiTro;
  /** null = không giới hạn (gồm Admin, như `Auth.js:mang_`). */
  mang: MangRieng | null;
  quan_ly: string | null;
}

export interface PhuTrachKhach {
  nv_phu_trach?: string | null;
  nv_phap_ly?: string | null;
}

/**
 * Gán phụ trách khi tạo khách (`kh_save_`):
 * - người tạo mảng Pháp lý: là NV pháp lý; NV kế toán mặc định là quản lý trực tiếp;
 * - còn lại: Nhân viên luôn tự phụ trách; người khác mặc định là mình.
 */
export function phu_trach_khi_tao(
  nguoi_tao: NhanVien,
  yeu_cau: PhuTrachKhach,
): { nv_phu_trach: string; nv_phap_ly: string | null } {
  let nv_phu_trach = yeu_cau.nv_phu_trach ?? null;
  let nv_phap_ly = yeu_cau.nv_phap_ly ?? null;
  if (nguoi_tao.mang === 'phap_ly') {
    nv_phap_ly = nguoi_tao.id;
    if (!nv_phu_trach || nguoi_tao.vai_tro === 'NV') {
      nv_phu_trach = nguoi_tao.quan_ly ?? nguoi_tao.id;
    }
  } else if (nguoi_tao.vai_tro === 'NV') {
    nv_phu_trach = nguoi_tao.id;
  }
  return { nv_phu_trach: nv_phu_trach ?? nguoi_tao.id, nv_phap_ly };
}

/** Trưởng nhóm mặc định: quản lý của NV phụ trách; không phải Nhân viên thì chính họ. */
export function truong_nhom_mac_dinh(nv_phu_trach: NhanVien): string | null {
  return nv_phu_trach.vai_tro === 'NV' ? nv_phu_trach.quan_ly : nv_phu_trach.id;
}

/** `kh_checkStaff_`: NV kế toán không được là người chỉ làm pháp lý và ngược lại. */
export function kiem_mang_phu_trach(nv: NhanVien, vi_tri: 'nv_phu_trach' | 'nv_phap_ly'): void {
  const cam = vi_tri === 'nv_phu_trach' ? 'phap_ly' : 'ke_toan';
  if (nv.mang !== cam) return;
  const ten_mang = cam === 'phap_ly' ? 'Pháp lý' : 'Kế toán';
  const vai = vi_tri === 'nv_phu_trach' ? 'NV phụ trách (kế toán)' : 'NV pháp lý phụ trách';
  throw new LoiNghiepVu(
    'sai_mang_phu_trach',
    `${nv.ho_ten} thuộc mảng ${ten_mang}, không chọn làm ${vai}.`,
  );
}

/** Phụ trách khi chuyển cơ hội thành khách (`ch_convert_`), trước khi áp `phu_trach_khi_tao`. */
export function phu_trach_khi_chuyen(
  chu_co_hoi: NhanVien,
  tat_ca_dich_vu_phap_ly: boolean,
): PhuTrachKhach {
  if (chu_co_hoi.mang === 'phap_ly' || tat_ca_dich_vu_phap_ly) {
    return {
      // Giữ đúng hệ cũ: chủ cơ hội mảng Kế toán thì không làm NV pháp lý.
      nv_phap_ly: chu_co_hoi.mang === 'ke_toan' ? null : chu_co_hoi.id,
      nv_phu_trach: chu_co_hoi.mang === 'phap_ly' ? chu_co_hoi.quan_ly : chu_co_hoi.id,
    };
  }
  return { nv_phu_trach: chu_co_hoi.id };
}

export type LoaiKhach = 'doanh_nghiep' | 'ho_kinh_doanh' | 'ca_nhan';

/** Loại khách và loại hình khi chuyển cơ hội (`ch_convert_`). */
export function loai_khach_khi_chuyen(
  yeu_cau: LoaiKhach | undefined,
  co_ten_dn: boolean,
): { loai_kh: LoaiKhach; loai_hinh: 'ho_kinh_doanh' | 'khac' | null } {
  const loai_kh = yeu_cau ?? (co_ten_dn ? 'doanh_nghiep' : 'ca_nhan');
  const loai_hinh =
    loai_kh === 'ho_kinh_doanh' ? 'ho_kinh_doanh' : loai_kh === 'ca_nhan' ? 'khac' : null;
  return { loai_kh, loai_hinh };
}
