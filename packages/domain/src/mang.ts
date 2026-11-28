/**
 * Mảng nghiệp vụ (Kế toán / Pháp lý). Bảng gán mặc định chép từ `Auth.js:mang_macDinh_`;
 * sheet CH_MangNghiepVu thật chưa chuyển (S4a). Quy tắc (`mang_ok_`): giá trị chưa gán mảng nào
 * thì dùng chung. Mã giá trị theo `ENUM_NGHIEP_VU`; `LoaiDA` và `DanhMucCV` là danh mục chữ.
 */

export type MangRieng = 'ke_toan' | 'phap_ly';
export type LoaiDuLieuMang = 'NhomDV' | 'LoaiHD' | 'LoaiDA' | 'DanhMucCV';

export const MANG_MAC_DINH: Record<LoaiDuLieuMang, Record<MangRieng, readonly string[]>> = {
  DanhMucCV: {
    ke_toan: ['Thuế', 'Kế toán', 'Hóa đơn', 'Bảo hiểm'],
    phap_ly: ['Pháp lý – ĐKKD'],
  },
  NhomDV: { ke_toan: ['ke_toan', 'thue', 'bao_hiem'], phap_ly: ['phap_ly'] },
  LoaiHD: { ke_toan: ['dich_vu_ke_toan'], phap_ly: ['dich_vu_phap_ly_dkkd'] },
  LoaiDA: {
    ke_toan: ['Soát xét sổ sách', 'Quyết toán thuế', 'Thanh tra / kiểm tra thuế', 'Hoàn thuế'],
    phap_ly: ['Thành lập doanh nghiệp', 'Thay đổi đăng ký kinh doanh', 'Giải thể / tạm ngừng'],
  },
};

/** `mang_only_`: giá trị thuộc riêng một mảng; dùng chung hoặc chưa gán → null. */
export function chi_thuoc_mang(loai: LoaiDuLieuMang, gia_tri: string | null): MangRieng | null {
  const v = (gia_tri ?? '').trim();
  const ds = (['ke_toan', 'phap_ly'] as const).filter((m) => MANG_MAC_DINH[loai][m].includes(v));
  return ds.length === 1 ? ds[0]! : null;
}

/** `mang_ok_`: `mang = null` là không giới hạn. */
export function thuoc_mang(
  mang: MangRieng | null,
  loai: LoaiDuLieuMang,
  gia_tri: string | null,
): boolean {
  if (!mang) return true;
  const rieng = chi_thuoc_mang(loai, gia_tri);
  return rieng === null || rieng === mang;
}

/** `Tasks.js:cv_guessCat_`: đoán danh mục khi việc không ghi danh mục. */
export function doan_danh_muc_cv(tieu_de: string | null, ma_mau: string | null): string {
  const s = (tieu_de ?? '').toLowerCase();
  if (ma_mau === 'CKS' || s.includes('chữ ký số')) return 'Chữ ký số';
  if (ma_mau === 'HDDT' || s.includes('hóa đơn')) return 'Hóa đơn';
  if (['bhxh', 'bảo hiểm', 'lao động'].some((t) => s.includes(t))) return 'Bảo hiểm';
  if (s.includes('thuế')) return 'Thuế';
  if (['tài chính', 'chứng từ', 'sổ sách', 'kế toán'].some((t) => s.includes(t))) return 'Kế toán';
  if (['giấy phép', 'đăng ký', 'pháp lý'].some((t) => s.includes(t))) return 'Pháp lý – ĐKKD';
  return '';
}
