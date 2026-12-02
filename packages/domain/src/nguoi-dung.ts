/**
 * Quản lý người dùng (mã quyền ND_QL). Nguồn: `Api.js:user_save_`, `Api.js:api_resetPassword_`.
 * Người quản lý không phải Admin xuất hiện khi ma trận được sửa để cấp ND_QL cho vai trò khác.
 */
import { LoiNghiepVu } from './loi.js';
import type { MaQuyen, MaVaiTro } from './phan-quyen.js';

/** Vai trò tạo và gán được ở v1. Tài khoản khách và nhà cung cấp chờ cổng riêng (P7). */
export const VAI_TRO_NHAN_VIEN = ['NV', 'TN', 'QL', 'AD'] as const satisfies readonly MaVaiTro[];
export type VaiTroNhanVien = (typeof VAI_TRO_NHAN_VIEN)[number];

export type MangNguoiDung = 'tat_ca' | 'ke_toan' | 'phap_ly';

/** Áp cho tài khoản tạo mới; tài khoản cũ có tên khác mẫu vẫn dùng được. */
export const TEN_DANG_NHAP_HOP_LE = /^[a-z0-9._-]{3,64}$/;

export function kiem_ten_dang_nhap(ten: string): string {
  const t = ten.trim().toLowerCase();
  if (!TEN_DANG_NHAP_HOP_LE.test(t)) {
    throw new LoiNghiepVu(
      'ten_dang_nhap_khong_hop_le',
      'Tên đăng nhập 3-64 ký tự: chữ thường không dấu, số, dấu chấm, gạch dưới, gạch ngang.',
    );
  }
  return t;
}

/** Chỉ Admin tạo, sửa, khóa, mở, đặt lại mật khẩu tài khoản Admin, hoặc gán vai trò Admin. */
export function kiem_tai_khoan_admin(
  nguoi_lam: MaVaiTro,
  vai_tro_hien_tai: MaVaiTro | null,
  vai_tro_moi: MaVaiTro | null = null,
): void {
  if (nguoi_lam === 'AD') return;
  if (vai_tro_hien_tai === 'AD') {
    throw new LoiNghiepVu('chi_admin', 'Chỉ Admin được thao tác trên tài khoản Admin.');
  }
  if (vai_tro_moi === 'AD') {
    throw new LoiNghiepVu('chi_admin', 'Chỉ Admin tạo được tài khoản Admin.');
  }
}

export function kiem_tu_doi_vai_tro(
  nguoi_lam: MaVaiTro,
  la_chinh_minh: boolean,
  vai_tro_hien_tai: MaVaiTro,
  vai_tro_moi: MaVaiTro,
): void {
  if (la_chinh_minh && nguoi_lam !== 'AD' && vai_tro_moi !== vai_tro_hien_tai) {
    throw new LoiNghiepVu('tu_doi_vai_tro', 'Không tự đổi vai trò của chính mình.');
  }
}

/** Chặt hơn hệ cũ: đổi mật khẩu của mình thì dùng chức năng "Đổi mật khẩu". */
export function kiem_khong_tu_thao_tac(la_chinh_minh: boolean, viec: 'khoa' | 'dat_lai'): void {
  if (!la_chinh_minh) return;
  if (viec === 'khoa') {
    throw new LoiNghiepVu('tu_khoa', 'Không tự khóa tài khoản của chính mình.');
  }
  throw new LoiNghiepVu(
    'tu_dat_lai_mat_khau',
    'Không tự đặt lại mật khẩu của mình. Dùng chức năng "Đổi mật khẩu".',
  );
}

/** Gọi khi một Admin đang hoạt động sắp bị khóa hoặc đổi vai trò. */
export function kiem_con_admin(so_admin_hoat_dong_khac: number): void {
  if (so_admin_hoat_dong_khac < 1) {
    throw new LoiNghiepVu('admin_cuoi', 'Phải còn ít nhất 1 tài khoản Admin đang hoạt động.');
  }
}

/** Admin luôn thấy mọi mảng. */
export function mang_theo_vai_tro(vai_tro: MaVaiTro, mang: MangNguoiDung): MangNguoiDung {
  return vai_tro === 'AD' ? 'tat_ca' : mang;
}

/** Cột khách hàng không được còn giữ khi chuyển sang mảng riêng; null nếu không cần kiểm. */
export function cot_phu_trach_bi_cam(
  mang_cu: MangNguoiDung,
  mang_moi: MangNguoiDung,
): 'nv_phu_trach' | 'nv_phap_ly' | null {
  if (mang_moi === mang_cu || mang_moi === 'tat_ca') return null;
  return mang_moi === 'ke_toan' ? 'nv_phap_ly' : 'nv_phu_trach';
}

export function kiem_doi_mang(
  ho_ten: string,
  cot: 'nv_phu_trach' | 'nv_phap_ly',
  so_khach: number,
  ma_vi_du: string | null,
): void {
  if (so_khach === 0) return;
  const vai = cot === 'nv_phu_trach' ? 'NV phụ trách (kế toán)' : 'NV pháp lý';
  throw new LoiNghiepVu(
    'con_phu_trach_khach',
    `${ho_ten} đang là ${vai} của ${so_khach} khách (VD ${ma_vi_du}). ` +
      'Chuyển giao khách trước khi đổi mảng.',
  );
}

/**
 * `chuoi_quan_ly`: quản lý mới rồi lần lượt quản lý cấp trên của họ.
 * Có chính người đang sửa trong chuỗi thì thành vòng.
 */
export function kiem_vong_quan_ly(nguoi_id: string, chuoi_quan_ly: readonly string[]): void {
  if (chuoi_quan_ly.includes(nguoi_id)) {
    throw new LoiNghiepVu(
      'vong_quan_ly',
      'Không chọn chính người này hoặc cấp dưới của họ làm quản lý trực tiếp.',
    );
  }
}

/**
 * Chống leo thang quyền (chủ dự án chốt ở S5e, chặt hơn `user_save_`): người quản lý chỉ thao tác
 * trên vai trò mà mọi mã quyền của nó mình cũng có. Tính theo ma trận đang dùng, không viết cứng
 * tên vai trò. Admin có đủ mọi mã nên không bị ảnh hưởng.
 */
export function kiem_khong_vuot_quyen(
  quyen_nguoi_lam: ReadonlySet<MaQuyen>,
  quyen_vai_tro: ReadonlySet<MaQuyen>,
  ten_vai_tro: string,
): void {
  const thieu = [...quyen_vai_tro].filter((m) => !quyen_nguoi_lam.has(m));
  if (thieu.length > 0) {
    throw new LoiNghiepVu(
      'vuot_quyen',
      `Vai trò ${ten_vai_tro} có quyền bạn không có (${thieu.join(', ')}). Nhờ Admin thực hiện.`,
    );
  }
}

/**
 * Chống mở rộng mảng (chủ dự án chốt ở S5e): người không phải Admin mà chỉ có một mảng riêng thì
 * chỉ thao tác trên tài khoản cùng mảng, và không đưa tài khoản nào (kể cả của mình) sang mảng
 * khác hay `tat_ca`. `mang_hien_tai` là mảng đang có của tài khoản đích (null khi tạo mới),
 * `mang_moi` là mảng sau thao tác (null khi chỉ khóa, mở, đặt lại mật khẩu). Người có mảng
 * `tat_ca` và Admin không bị giới hạn.
 */
export function kiem_trong_mang(
  nguoi_lam: MaVaiTro,
  mang_nguoi_lam: MangNguoiDung,
  mang_hien_tai: MangNguoiDung | null,
  mang_moi: MangNguoiDung | null = null,
): void {
  if (nguoi_lam === 'AD' || mang_nguoi_lam === 'tat_ca') return;
  for (const m of [mang_hien_tai, mang_moi]) {
    if (m !== null && m !== mang_nguoi_lam) {
      throw new LoiNghiepVu(
        'ngoai_mang',
        'Bạn chỉ quản lý được tài khoản cùng mảng với mình. Nhờ Admin thực hiện.',
      );
    }
  }
}

/** Mã lỗi là quyết định phân quyền (API trả 403), không phải dữ liệu sai. */
export const LOI_PHAN_QUYEN_NGUOI_DUNG: ReadonlySet<string> = new Set([
  'chi_admin',
  'tu_doi_vai_tro',
  'vuot_quyen',
  'ngoai_mang',
]);
