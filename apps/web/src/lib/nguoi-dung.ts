/** Logic thuần của màn hình quản lý người dùng (S5f). */
import { LoiApi } from './api';
import { hoacNull } from './dinh-dang';
import type { S } from './kieu';

export type VaiTro = S['UserAccount']['vai_tro'];
export type Mang = S['MangNguoiDung'];

export const VAI_TRO_TAO: { ma: S['VaiTroNhanVien']; nhan: string }[] = [
  { ma: 'NV', nhan: 'Nhân viên' },
  { ma: 'TN', nhan: 'Trưởng nhóm' },
  { ma: 'QL', nhan: 'Quản lý' },
  { ma: 'AD', nhan: 'Admin' },
];

export const VAI_TRO_LOC: { ma: VaiTro; nhan: string }[] = [
  ...VAI_TRO_TAO,
  { ma: 'KH', nhan: 'Khách hàng' },
  { ma: 'NCC', nhan: 'Nhà cung cấp' },
];

export const MANG: { ma: Mang; nhan: string }[] = [
  { ma: 'tat_ca', nhan: 'Tất cả' },
  { ma: 'ke_toan', nhan: 'Kế toán' },
  { ma: 'phap_ly', nhan: 'Pháp lý' },
];

export const nhanVaiTro = (ma: string) => VAI_TRO_LOC.find((v) => v.ma === ma)?.nhan ?? ma;
export const nhanMang = (ma: string) => MANG.find((m) => m.ma === ma)?.nhan ?? ma;

/** Tài khoản khách, nhà cung cấp chỉ sửa họ tên, SĐT, email. */
export const suaDuocDayDu = (vai_tro: VaiTro) => vai_tro !== 'KH' && vai_tro !== 'NCC';

const LOI_PHAN_QUYEN: Record<string, string> = {
  chi_admin: 'Chỉ Admin được thao tác trên tài khoản Admin hoặc gán vai trò Admin.',
  tu_doi_vai_tro: 'Bạn không tự đổi vai trò của chính mình được. Nhờ một Admin làm giúp.',
  vuot_quyen:
    'Vai trò này có quyền rộng hơn quyền của bạn nên bạn không tạo, sửa, khóa hay đặt lại mật khẩu được.',
  ngoai_mang:
    'Bạn chỉ có một mảng nên không thao tác được ngoài mảng của mình. Khi tạo hoặc đổi, hãy chọn đúng mảng của bạn.',
};

/** Lỗi 403 phân quyền → câu tiếng Việt dễ hiểu; lỗi khác giữ nguyên. */
export function viLoi<E extends Error | null | undefined>(loi: E): E | Error {
  if (loi instanceof LoiApi && loi.status === 403) {
    const cau = LOI_PHAN_QUYEN[loi.code];
    if (cau) return new LoiApi(loi.status, loi.code, cau);
  }
  return loi;
}

export interface FormTao {
  username: string;
  ho_ten: string;
  sdt: string;
  email: string;
  vai_tro: S['VaiTroNhanVien'];
  mang: Mang;
  quan_ly: string;
}

/** Mảng mặc định: đúng mảng của người tạo (người chỉ có một mảng bị chặn nếu chọn khác). */
export const gocFormTao = (mangCuaToi: Mang): FormTao => ({
  username: '',
  ho_ten: '',
  sdt: '',
  email: '',
  vai_tro: 'NV',
  mang: mangCuaToi,
  quan_ly: '',
});

export function thanhBodyTao(v: FormTao): S['UserAccountCreate'] {
  return {
    username: v.username.trim(),
    ho_ten: v.ho_ten.trim(),
    sdt: hoacNull(v.sdt),
    email: hoacNull(v.email),
    vai_tro: v.vai_tro,
    // Admin luôn mảng tất cả.
    mang: v.vai_tro === 'AD' ? 'tat_ca' : v.mang,
    quan_ly_truc_tiep: v.quan_ly || null,
  };
}

export interface FormSua {
  ho_ten: string;
  sdt: string;
  email: string;
  vai_tro: VaiTro;
  mang: Mang;
  quan_ly: string;
}

export const gocFormSua = (u: S['UserAccount']): FormSua => ({
  ho_ten: u.ho_ten,
  sdt: u.sdt ?? '',
  email: u.email ?? '',
  vai_tro: u.vai_tro,
  mang: u.mang,
  quan_ly: u.quan_ly_truc_tiep ?? '',
});

/** Body PATCH chỉ chứa trường đã đổi; KH, NCC chỉ có họ tên, SĐT, email. */
export function thanhBodySua(moi: FormSua, goc: FormSua): S['UserAccountUpdate'] {
  const day = suaDuocDayDu(goc.vai_tro);
  const chuan = (v: FormSua): Record<string, unknown> => ({
    ho_ten: v.ho_ten.trim(),
    sdt: hoacNull(v.sdt),
    email: hoacNull(v.email),
    ...(day
      ? {
          vai_tro: v.vai_tro,
          mang: v.vai_tro === 'AD' ? 'tat_ca' : v.mang,
          quan_ly_truc_tiep: v.quan_ly || null,
        }
      : {}),
  });
  const a = chuan(moi);
  const b = chuan(goc);
  return Object.fromEntries(
    Object.entries(a).filter(([k, v]) => JSON.stringify(v) !== JSON.stringify(b[k])),
  ) as S['UserAccountUpdate'];
}

export type MatKhauTam = { loai: 'moi'; mat_khau: string } | { loai: 'gui_lai' };

/** `mat_khau_tam: null` nghĩa là bản gửi lại của lần ghi trước: không còn mật khẩu để hiện. */
export const docMatKhauTam = (kq: S['UserAccountSecret']): MatKhauTam =>
  kq.mat_khau_tam ? { loai: 'moi', mat_khau: kq.mat_khau_tam } : { loai: 'gui_lai' };
