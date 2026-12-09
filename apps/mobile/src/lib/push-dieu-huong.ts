/**
 * Dịch `data` của push (API: `{ loai, link }`, xem `apps/api/src/notifications/expo-client.ts`) thành màn hình đích.
 * Thuần, không import react-native. `data` là đầu vào không tin cậy: chỉ nhận đường dẫn qua danh sách trắng,
 * không bao giờ ghép chuỗi từ payload vào đường dẫn ngoài id đã kiểm.
 */
export type DichPush = { ten: 'viec'; id: string } | { ten: 'thong-bao' };

const LINK = /^([a-z-]{1,30})\/([0-9a-f-]{36})$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** `null` khi `data` không phải payload của app (không điều hướng). Link lạ hoặc không có màn riêng → tab Thông báo. */
export function dichDen(data: unknown): DichPush | null {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return null;
  const { loai, link } = data as Record<string, unknown>;
  if (typeof loai !== 'string') return null;
  if (typeof link === 'string') {
    const m = LINK.exec(link);
    if (m && m[1] === 'tasks' && UUID.test(m[2]!)) return { ten: 'viec', id: m[2]! };
  }
  return { ten: 'thong-bao' };
}

export function duongDan(d: DichPush): string {
  return d.ten === 'viec' ? `/viec/${d.id}` : '/(tabs)/thong-bao';
}

/**
 * Giữ đích khi chạm thông báo lúc chưa vào được app (chưa đăng nhập, đang bị buộc đổi mật khẩu, đang tải).
 * Mỗi phản hồi (theo id) chỉ xử lý một lần; ra khỏi phiên thì bỏ đích đang chờ.
 */
export function taoBoDieuHuong(chuyen: (d: DichPush) => void) {
  let cho: DichPush | null = null;
  let daXuLy: string | null = null;
  let sanSang = false;
  return {
    nhan(id: string, data: unknown): void {
      if (id === daXuLy) return;
      daXuLy = id;
      const d = dichDen(data);
      if (!d) return;
      if (sanSang) chuyen(d);
      else cho = d;
    },
    datSanSang(s: boolean): void {
      sanSang = s;
      if (!s) {
        cho = null;
        return;
      }
      if (cho) {
        const d = cho;
        cho = null;
        chuyen(d);
      }
    },
  };
}
