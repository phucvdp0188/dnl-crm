/** Quy tắc thuần của màn Cài đặt → Website. API kiểm lại mọi thứ khi lưu. */
import type { S } from '../../lib/kieu';

type TrangThaiWeb = S['WebsiteStatus'];

export function nhanKetNoi(t: Pick<TrangThaiWeb, 'co_khoa' | 'bat'>): {
  mau: 'tot' | 'xau' | 'thuong';
  nhan: string;
} {
  if (!t.co_khoa) return { mau: 'xau', nhan: 'Chưa có khóa' };
  return t.bat ? { mau: 'tot', nhan: 'Đang nhận khách' } : { mau: 'thuong', nhan: 'Đang tắt' };
}

/**
 * Câu cảnh báo về người nhận đang lưu, hoặc `null`. `nguoi_nhan_thuc_te` là người API sẽ giao khách:
 * khác người đã chọn nghĩa là người đó không còn hoạt động.
 */
export function canhBaoNguoiNhan(
  t: Pick<TrangThaiWeb, 'nguoi_nhan_id' | 'nguoi_nhan_thuc_te'>,
): string | null {
  const thuc = t.nguoi_nhan_thuc_te;
  if (!thuc) return 'Không có ai nhận khách: chọn một nhân viên đang hoạt động.';
  if (t.nguoi_nhan_id && t.nguoi_nhan_id !== thuc.id) {
    return `Người đã chọn không còn hoạt động, khách mới đang về ${thuc.ho_ten}.`;
  }
  return null;
}

/** Phần đang sửa trên form; `undefined` là chưa đụng tới. `nguoi_nhan` rỗng là theo mặc định. */
export interface SuaWeb {
  bat?: boolean;
  nguoi_nhan?: string;
}

/** Chỉ gửi trường đã đổi; không đổi gì thì `null`. */
export function bodyWebsite(
  goc: Pick<TrangThaiWeb, 'bat' | 'nguoi_nhan_id'>,
  sua: SuaWeb,
): S['WebsiteConfigPatch'] | null {
  const body: S['WebsiteConfigPatch'] = {};
  if (sua.bat !== undefined && sua.bat !== goc.bat) body.bat = sua.bat;
  if (sua.nguoi_nhan !== undefined && sua.nguoi_nhan !== (goc.nguoi_nhan_id ?? '')) {
    body.nguoi_nhan_id = sua.nguoi_nhan || null;
  }
  return Object.keys(body).length ? body : null;
}
