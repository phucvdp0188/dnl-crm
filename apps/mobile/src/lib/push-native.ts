/** Nối `expo-notifications` và API với `taoPush`. Chỉ file này import module push native. */
import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { api } from './he-thong';
import { lay } from './loi-api';
import { taoPush } from './push';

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
