/**
 * Mảng nghiệp vụ (Kế toán / Pháp lý). Bảng gán mặc định chép từ `Auth.js:mang_macDinh_`;
 * sheet CH_MangNghiepVu thật chưa chuyển (S4a). Quy tắc (`mang_ok_`): giá trị chưa gán mảng nào
 * thì dùng chung. Mã giá trị theo `ENUM_NGHIEP_VU`; `LoaiDA` và `DanhMucCV` là danh mục chữ.
 */

export type MangRieng = 'ke_toan' | 'phap_ly';
export type LoaiDuLieuMang = 'NhomDV' | 'LoaiHD' | 'LoaiDA' | 'DanhMucCV';
/**
 * Loại dữ liệu lưu được trong cấu hình (S53). Ba loại cuối của hệ cũ (loại báo cáo, loại tài khoản, bảng)
 * chỉ lưu, chưa có mã nào đọc: không có gì đổi khi sửa.
 */
export const LOAI_DU_LIEU_MANG = [
  'DanhMucCV',
  'NhomDV',
  'LoaiHD',
  'LoaiDA',
  'LoaiBC',
  'LoaiTK',
  'Bang',
] as const;
export type LoaiLuuMang = (typeof LOAI_DU_LIEU_MANG)[number];
export type CauHinhMang = Record<LoaiDuLieuMang, Record<MangRieng, readonly string[]>>;

export const MANG_MAC_DINH: CauHinhMang = {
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

let hien_hanh: CauHinhMang = MANG_MAC_DINH;

/** Cấu hình đang dùng: mặc định, hoặc bản nạp từ `sys.mang_nghiep_vu` (`dat_cau_hinh_mang`). */
export function cau_hinh_mang(): CauHinhMang {
  return hien_hanh;
}

/**
 * Đặt cấu hình đang dùng cho tiến trình. `null` = mặc định. Bảng có dòng thì dùng đúng các dòng đó
 * (loại không có dòng nào là dùng chung, như `Auth.js:mang_map_`).
 */
export function dat_cau_hinh_mang(
  dong: readonly { mang: string; loai_du_lieu: string; gia_tri: readonly string[] }[] | null,
): void {
  if (dong === null || dong.length === 0) {
    hien_hanh = MANG_MAC_DINH;
    return;
  }
  const ra: CauHinhMang = {
    DanhMucCV: { ke_toan: [], phap_ly: [] },
    NhomDV: { ke_toan: [], phap_ly: [] },
    LoaiHD: { ke_toan: [], phap_ly: [] },
    LoaiDA: { ke_toan: [], phap_ly: [] },
  };
  for (const d of dong) {
    const loai = d.loai_du_lieu as LoaiDuLieuMang;
    const mang = d.mang as MangRieng;
    if (!(loai in ra) || (mang !== 'ke_toan' && mang !== 'phap_ly')) continue;
    ra[loai][mang] = [
      ...new Set([...ra[loai][mang], ...d.gia_tri.map((v) => v.trim()).filter(Boolean)]),
    ];
  }
  hien_hanh = ra;
}

/** `mang_only_`: giá trị thuộc riêng một mảng; dùng chung hoặc chưa gán → null. */
export function chi_thuoc_mang(loai: LoaiDuLieuMang, gia_tri: string | null): MangRieng | null {
  const v = (gia_tri ?? '').trim();
  const cau_hinh = cau_hinh_mang();
  const ds = (['ke_toan', 'phap_ly'] as const).filter((m) => cau_hinh[loai][m].includes(v));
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
