/** Nối `expo-notifications` và API với `taoPush`. Chỉ file này import module push native. */
import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import type { QueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { Platform } from 'react-native';
import { api, phien } from './he-thong';
import { lay } from './loi-api';
import { taoPush } from './push';
import { duongDan, taoBoDieuHuong } from './push-dieu-huong';

function projectId(): string | undefined {
  const extra = Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined;
  return extra?.eas?.projectId ?? Constants.easConfig?.projectId;
}

export const push = taoPush({
  async xinQuyen() {
    if (Platform.OS === 'android') {
      // Android 13+ chỉ hiện hộp xin quyền khi đã có kênh thông báo.
      await Notifications.setNotificationChannelAsync('default', {
        name: 'Mặc định',
        importance: Notifications.AndroidImportance.DEFAULT,
      });
    }
    const hien = await Notifications.getPermissionsAsync();
    if (hien.granted) return true;
    if (!hien.canAskAgain) return false;
    return (await Notifications.requestPermissionsAsync()).granted;
  },
  async layToken() {
    const id = projectId();
    // Chưa có projectId (chưa `eas init`) hoặc Expo Go Android: không có token, app vẫn dùng bình thường.
    if (!id) return null;
    return (await Notifications.getExpoPushTokenAsync({ projectId: id })).data;
  },
  async guiToken(token) {
    await lay(
      api.POST('/v1/me/push-tokens', {
        body: {
          token,
          platform: Platform.OS === 'ios' ? 'ios' : 'android',
          app_version: Constants.expoConfig?.version ?? null,
        },
      }),
    );
  },
  async xoaToken(token) {
    await api.DELETE('/v1/me/push-tokens', { params: { query: { token } } });
  },
});

// ---- Nhận push và điều hướng khi cham (S6b lát 4) ----

// App đang mở thì vẫn hiện banner và âm; không đếm badge.
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

const hienTai = () => {
  const p = phien.doc();
  return p.trang_thai === 'da_dang_nhap' ? p.me : null;
};
const boDieuHuong = taoBoDieuHuong((d) =>
  router.push(duongDan(d, hienTai()?.permissions ?? []) as never),
);
const datSanSang = boDieuHuong.datSanSang;
export { datSanSang as datSanSangDieuHuongPush };

/** Gọi một lần ở layout gốc. Push chỉ mang loại + id; màn đích tự lấy dữ liệu qua API. */
export function khoiDongNhanPush(qc: QueryClient): () => void {
  const lamMoi = () => void qc.invalidateQueries({ queryKey: ['thong-bao'] });
  const nhan = Notifications.addNotificationReceivedListener(lamMoi);
  const cham = Notifications.addNotificationResponseReceivedListener((r) => {
    lamMoi();
    boDieuHuong.nhan(
      r.notification.request.identifier,
      r.notification.request.content.data,
      hienTai()?.id ?? null,
    );
  });
  // App tắt hẳn rồi mở từ thông báo: phản hồi cuối nằm sẵn ở đây.
  const cuoi = Notifications.getLastNotificationResponse();
  if (cuoi) {
    boDieuHuong.nhan(
      cuoi.notification.request.identifier,
      cuoi.notification.request.content.data,
      hienTai()?.id ?? null,
    );
  }
  return () => {
    nhan.remove();
    cham.remove();
  };
}
