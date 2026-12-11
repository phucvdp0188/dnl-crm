/**
 * Cột bị ẩn theo người xem. Nguồn: `Config.js:HIDDEN_FOR_CUSTOMER`, `Config.js:HIDDEN_NO_COST`, `Auth.js:sanitize_`.
 * Giữ nguyên tên cũ (PascalCase) làm nguồn, rồi suy ra tên bảng và cột snake_case của hệ mới.
 * S3 trở đi nếu đổi tên cột khác quy tắc này thì sửa ở `DOI_TEN_RIENG`.
 */

/** Cột khách hàng không được xem (dữ liệu nội bộ). */
const HIDDEN_FOR_CUSTOMER: Record<string, readonly string[]> = {
  CongViec: ['GhiChu', 'NguoiGiao', 'MaMau', 'NguoiPhoiHop', 'NguoiGiamSat', 'Checklist'],
  KhachHang: [
    'GhiChu',
    'ThuMucDrive',
    'PhuThuXNK',
    'ZaloNhacGiuLuc',
    'BoChungTu',
    'NhapLieuRieng',
    'TamNgungNo',
    'ChuyenTuCaNhan',
  ],
  BaoCao: ['GhiChu', 'NguoiDuyetC1', 'NguoiDuyetC2', 'NguoiXacNhan'],
  DoiChieuCN: ['Token', 'XuLy', 'NhacLan'],
  KhaoSat: ['Token', 'XuLy', 'NguoiXuLy', 'NgayXuLy'],
  BaoGia: ['KH_Token', 'NguoiLap'],
  NhacNo: ['KetQua', 'GhiChu', 'NguoiThucHien', 'HenTra'],
};

/** Cột chỉ người có quyền GIA_NHAP mới thấy (giá nhập, lợi nhuận, hoa hồng). */
const HIDDEN_NO_COST: Record<string, readonly string[]> = {
  DonHang: [
    'TongGiaNhap',
    'HoaHong',
    'LoiNhuan',
    'TyLeHH',
    'HoaHongNCC',
    'HHNCCDaXN',
    'HHNCCDaNhan',
    'TTHoaHongNCC',
    'HHNGT_GT',
    'HHNGT_GT_Tay',
  ],
  ChiTietDon: ['DonGiaNhap', 'ThanhTienNhap', 'MaDT', 'HHNCC_Muc', 'HHNCC'],
  CH_DichVu: ['DonGiaNhap', 'MaDT', 'HHGioiThieu'],
  DichVuCoHan: ['MaDT'],
  // Hệ cũ xóa HHNCC_Muc trong JSON BaoGia.ChiTiet (`Auth.js:sanitize_`); hệ mới tách thành bảng dòng báo giá.
  BaoGia_Dong: ['HHNCC_Muc'],
};

/** Cột luôn bỏ với mọi người xem (`Auth.js:sanitize_` bỏ `_row`, `MatKhauHash`, `Salt`, `KH_Token`). */
export const COT_BI_MAT = [
  'password_hash',
  'password_salt',
  'token_hash',
  'kh_token',
  'mat_khau_hash',
  'salt',
] as const;

/** Tên cũ mà quy tắc tự động cho kết quả không như mong muốn. */
const DOI_TEN_RIENG: Record<string, string> = {
  BaoGia_Dong: 'bao_gia_dong',
  CH_DichVu: 'dich_vu',
};

/** Cột đổi tên khi chuyển (`docs/migration-mapping.md`), theo bảng cũ. */
const DOI_TEN_COT: Record<string, Record<string, string>> = {
  CH_DichVu: { MaDT: 'doi_tac_code' },
  ChiTietDon: { MaDT: 'doi_tac_code' },
  DichVuCoHan: { MaDT: 'doi_tac_code' },
  CongViec: { MaMau: 'mau_cong_viec_code' },
};

/** `KhachHang` → `khach_hang`, `HHNCCDaXN` → `hhncc_da_xn`, `KH_Token` → `kh_token`. */
export function ten_moi(ten_cu: string): string {
  const rieng = DOI_TEN_RIENG[ten_cu];
  if (rieng) return rieng;
  return ten_cu
    .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1_$2')
    .replace(/_+/g, '_')
    .toLowerCase();
}

function doi_ten(nguon: Record<string, readonly string[]>): Record<string, readonly string[]> {
  return Object.fromEntries(
    Object.entries(nguon).map(([bang, cot]) => [
      ten_moi(bang),
      cot.map((c) => DOI_TEN_COT[bang]?.[c] ?? ten_moi(c)),
    ]),
  );
}

/**
 * Cột mới của hệ mới mà khách cũng không được xem (ADR-008, ADR-009). **Chặt hơn hệ cũ có chủ đích**: lịch sử
 * duyệt, số lần trả lại, người duyệt và đối chiếu tài khoản là dữ liệu chấm điểm nội bộ.
 */
const AN_THEM_CHO_KHACH: Record<string, readonly string[]> = {
  cong_viec: [
    'mau_cong_viec_id',
    'nguoi_thuc_hien',
    'lich_su_duyet',
    'so_lan_tra_lai',
    'nguoi_duyet',
    'doi_chieu_tk',
  ],
  ho_so_chung_tu: ['nguoi_cap_nhat'],
};

function gop(
  a: Record<string, readonly string[]>,
  b: Record<string, readonly string[]>,
): Record<string, readonly string[]> {
  const out = { ...a };
  for (const [bang, cot] of Object.entries(b)) out[bang] = [...(out[bang] ?? []), ...cot];
  return out;
}

/** Theo tên bảng snake_case của hệ mới. */
export const AN_COT_KHACH_HANG: Readonly<Record<string, readonly string[]>> = gop(
  doi_ten(HIDDEN_FOR_CUSTOMER),
  AN_THEM_CHO_KHACH,
);
export const AN_COT_GIA_NHAP: Readonly<Record<string, readonly string[]>> = doi_ten(HIDDEN_NO_COST);
