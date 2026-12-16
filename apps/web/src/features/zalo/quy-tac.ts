/** Quy tắc hiển thị thuần của các màn Zalo. Cách tính cửa sổ và liên kết nằm ở API. */
import type { MauNhan } from '../../components/ui';
import { thoiDiem } from '../../lib/dinh-dang';
import type { S } from '../../lib/kieu';

export const CHE_DO: Record<S['ZaloStatus']['che_do'], string> = {
  tat: 'Đang tắt',
  gia: 'Giả (chỉ dùng khi phát triển, không gọi Zalo)',
  that: 'Thật',
};

/** Refresh token còn dưới số ngày này thì cảnh báo (bình thường được gia hạn mỗi ngày). */
export const NGAY_CANH_BAO = 7;

export interface HanToken {
  mau: MauNhan;
  nhan: string;
}

export function hanToken(han: string | null, now: number, loai: 'access' | 'refresh'): HanToken {
  if (!han) return { mau: 'thuong', nhan: 'Chưa có' };
  const con = new Date(han).getTime() - now;
  if (con <= 0) {
    return loai === 'access'
      ? { mau: 'canh', nhan: `Đã hết hạn ${thoiDiem(han)}, hệ thống tự làm mới khi cần` }
      : { mau: 'xau', nhan: `Đã hết hạn ${thoiDiem(han)}, cần kết nối lại` };
  }
  if (loai === 'refresh' && con < NGAY_CANH_BAO * 86_400_000) {
    return { mau: 'canh', nhan: `Sắp hết hạn: ${thoiDiem(han)}` };
  }
  return { mau: 'tot', nhan: `Đến ${thoiDiem(han)}` };
}

export function moTaCuaSo(c: S['ZaloWindow']): string {
  if (!c.da_lien_ket) return 'Chưa liên kết';
  if (!c.mo) return 'Đã đóng (khách cần nhắn lại vào OA)';
  if (c.con_gio === null || !c.het_luc) return 'Đang mở';
  return `Đang mở, còn ${c.con_gio} giờ (đến ${thoiDiem(c.het_luc)})`;
}
