/** Quy tắc hiển thị thuần của tab Trao đổi. Chọn kênh và người nhận nằm ở API. */
import type { MauNhan } from '../../components/ui';
import type { S } from '../../lib/kieu';

export const KENH_TRAO_DOI: Record<S['Conversation']['kenh'], string> = {
  zalo: 'Zalo',
  cong_khach: 'Cổng khách',
  email: 'Email',
};

export const TRANG_THAI_GUI: Record<
  NonNullable<S['Conversation']['gui']>['trang_thai'],
  { nhan: string; mau: MauNhan }
> = {
  dang_gui: { nhan: 'Đang gửi', mau: 'thuong' },
  da_gui: { nhan: 'Đã gửi', mau: 'tot' },
  loi: { nhan: 'Gửi lỗi', mau: 'xau' },
  khong_ro: { nhan: 'Chưa rõ đã gửi', mau: 'canh' },
};

export const TOI_DA_TIN = 2000;

export const NOI_DUNG_DA_XOA = 'Nội dung đã xóa sau 90 ngày.';

/** Chỉ gửi khi có chữ thật và không quá giới hạn của API. */
export function gui_duoc(noi_dung: string): boolean {
  const n = noi_dung.trim().length;
  return n > 0 && noi_dung.length <= TOI_DA_TIN;
}

/** Tóm tắt kết quả xếp hàng bằng một câu cho người dùng. */
export function tomTatKetQua(
  r: Pick<S['ConversationReplyResult'], 'tin_zalo' | 'zns' | 'email' | 'khong_gui_zalo'>,
): string {
  const phan: string[] = [];
  if (r.tin_zalo > 0) phan.push(`${r.tin_zalo} tin Zalo`);
  if (r.zns) phan.push('thông báo ZNS');
  if (r.email > 0) phan.push(`${r.email} email`);
  let s = phan.length ? `Đã xếp hàng gửi: ${phan.join(', ')}.` : 'Đã ghi nhận.';
  if (r.khong_gui_zalo.length) {
    s += ` Không gửi được Zalo cho ${r.khong_gui_zalo.join(', ')} vì cửa sổ tư vấn đã đóng.`;
  }
  return s;
}
