/** Quyết định màn hình theo phiên và quyền: thuần, không import react-native. */
import type { Me, TrangThaiPhien } from './phien';

export type ManHinhGoc =
  'tai' | 'loi_khoi_dong' | 'dang_nhap' | 'doi_mat_khau' | 'chi_nhan_vien' | 'tabs';

export function manHinhGoc(p: TrangThaiPhien): ManHinhGoc {
  switch (p.trang_thai) {
    case 'dang_tai':
      return 'tai';
    case 'loi_khoi_dong':
      return 'loi_khoi_dong';
    case 'khach':
      return 'dang_nhap';
    case 'da_dang_nhap':
      // v1 chỉ cho nhân viên; kiểm trước để tài khoản khác không bị bắt đổi mật khẩu rồi mới thấy chặn.
      if (p.me.actor_type !== 'staff') return 'chi_nhan_vien';
      return p.me.must_change_password ? 'doi_mat_khau' : 'tabs';
  }
}

export type TenTab = 'viec' | 'co-hoi' | 'khach' | 'thong-bao' | 'toi';

/** Mã quyền cần cho từng tab; `null` là ai đăng nhập cũng thấy. */
const QUYEN_TAB: Record<TenTab, string | null> = {
  viec: 'KH_XEM',
  'co-hoi': 'CO_HOI',
  khach: 'KH_XEM',
  'thong-bao': null,
  toi: null,
};

export const THU_TU_TAB: TenTab[] = ['viec', 'co-hoi', 'khach', 'thong-bao', 'toi'];

export function tabHienThi(me: Pick<Me, 'permissions'>): Record<TenTab, boolean> {
  const co = new Set<string>(me.permissions);
  const kq = {} as Record<TenTab, boolean>;
  for (const t of THU_TU_TAB) {
    const q = QUYEN_TAB[t];
    kq[t] = q === null || co.has(q);
  }
  return kq;
}
