/**
 * Dịch `data` của push (API: `{ loai, link }`, xem `apps/api/src/notifications/expo-client.ts`) thành màn hình đích.
 * Thuần, không import react-native. `data` là đầu vào không tin cậy: chỉ nhận đường dẫn qua danh sách trắng,
 * không bao giờ ghép chuỗi từ payload vào đường dẫn ngoài id đã kiểm.
 */
export type DichPush =
  | { ten: 'viec'; id: string }
  | { ten: 'co-hoi'; id: string }
  | { ten: 'tab-co-hoi' }
  | { ten: 'thong-bao' };

const LINK = /^([a-z-]{1,30})\/([0-9a-f-]{36})$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** Đích chờ chỉ sống ngắn: chạm thông báo rồi đăng nhập ngay. Quá hạn thì bỏ, tránh mở nhầm cho người khác. */
export const HAN_CHO_MS = 5 * 60 * 1000;

/**
 * `null` khi `data` không phải payload của app (không điều hướng). Link lạ hoặc không có màn riêng → tab Thông báo.
 * Cơ hội: API hiện ghi link `leads` (không id, nên bị bỏ) cho nhắc hẹn → loại `ch` mở tab Cơ hội;
 * link `leads/<uuid>` (nếu API thêm sau này) mở thẳng cơ hội.
 */
export function dichDen(data: unknown): DichPush | null {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return null;
  const { loai, link } = data as Record<string, unknown>;
  if (typeof loai !== 'string') return null;
  if (typeof link === 'string') {
    const m = LINK.exec(link);
    if (m && UUID.test(m[2]!)) {
      if (m[1] === 'tasks') return { ten: 'viec', id: m[2]! };
      if (m[1] === 'leads') return { ten: 'co-hoi', id: m[2]! };
    }
  }
  if (loai === 'ch') return { ten: 'tab-co-hoi' };
  return { ten: 'thong-bao' };
}

/** Màn Cơ hội cần quyền `CO_HOI` (như tab); không có quyền thì về Thông báo. */
export function duongDan(d: DichPush, quyen: readonly string[] = ['CO_HOI']): string {
  const coCoHoi = quyen.includes('CO_HOI');
  switch (d.ten) {
    case 'viec':
      return `/viec/${d.id}`;
    case 'co-hoi':
      return coCoHoi ? `/co-hoi/${d.id}` : '/(tabs)/thong-bao';
    case 'tab-co-hoi':
      return coCoHoi ? '/(tabs)/co-hoi' : '/(tabs)/thong-bao';
    default:
      return '/(tabs)/thong-bao';
  }
}

/**
 * Giữ đích khi chạm thông báo lúc chưa vào được app (chưa đăng nhập, đang bị buộc đổi mật khẩu, đang tải).
 * Mỗi phản hồi (theo id) chỉ xử lý một lần. Đích chờ hết hạn sau `HAN_CHO_MS`; nếu lúc nhận đã biết người dùng
 * thì chỉ phát cho đúng người đó; ra khỏi phiên hoặc đổi người dùng thì bỏ đích đang chờ.
 */
export function taoBoDieuHuong(chuyen: (d: DichPush) => void, bayGio: () => number = Date.now) {
  let cho: { d: DichPush; nguoi: string | null; luc: number } | null = null;
  let daXuLy: string | null = null;
  let sanSang = false;
  let nguoiCuoi: string | null = null;
  return {
    /** `nguoi`: id người đang đăng nhập lúc nhận (null nếu chưa đăng nhập). */
    nhan(id: string, data: unknown, nguoi: string | null = null): void {
      if (id === daXuLy) return;
      daXuLy = id;
      const d = dichDen(data);
      if (!d) return;
      if (sanSang) chuyen(d);
      else cho = { d, nguoi, luc: bayGio() };
    },
    /** `nguoi`: id người dùng hiện tại (null khi chưa đăng nhập). */
    datSanSang(s: boolean, nguoi: string | null = null): void {
      sanSang = s;
      if (nguoi !== nguoiCuoi) {
        // Đăng xuất hoặc đổi người dùng: đích chờ của người trước không còn hợp lệ.
        if (nguoiCuoi !== null) cho = null;
        nguoiCuoi = nguoi;
      }
      if (!s) return;
      if (!cho) return;
      const c = cho;
      cho = null;
      if (bayGio() - c.luc > HAN_CHO_MS) return;
      if (c.nguoi && c.nguoi !== nguoi) return;
      chuyen(c.d);
    },
  };
}
