/**
 * Cấu hình Sentry cho mobile (S6b lát 5). Thuần, không import SDK: test được mà không cần native.
 * Không có DSN hợp lệ thì trả `null` và app không khởi tạo Sentry. Dữ liệu khách không được rời máy:
 * không header, cookie, body, query, người dùng, Session Replay, ảnh chụp màn hình; mọi chuỗi qua `an_du_lieu_su_kien`.
 */
import { an_du_lieu_su_kien, SENTRY_DATA_COLLECTION } from '@dnl/domain';

export interface EnvTheoDoi {
  EXPO_PUBLIC_SENTRY_DSN?: string;
  EXPO_PUBLIC_SENTRY_ENVIRONMENT?: string;
  EXPO_PUBLIC_SENTRY_RELEASE?: string;
}

export function dsnHopLe(dsn: string | undefined): dsn is string {
  if (!dsn) return false;
  try {
    const u = new URL(dsn.trim());
    return (
      (u.protocol === 'https:' || u.protocol === 'http:') &&
      u.username !== '' &&
      u.pathname.length > 1
    );
  } catch {
    return false;
  }
}

const loc = (x: unknown) => an_du_lieu_su_kien(x as Record<string, unknown>) as never;

export function taoCauHinhSentry(env: EnvTheoDoi, macDinhMoiTruong = 'production') {
  const dsn = env.EXPO_PUBLIC_SENTRY_DSN?.trim();
  if (!dsnHopLe(dsn)) return null;
  return {
    dsn,
    environment: env.EXPO_PUBLIC_SENTRY_ENVIRONMENT || macDinhMoiTruong,
    ...(env.EXPO_PUBLIC_SENTRY_RELEASE ? { release: env.EXPO_PUBLIC_SENTRY_RELEASE } : {}),
    dataCollection: SENTRY_DATA_COLLECTION,
    sendDefaultPii: false,
    tracesSampleRate: 0,
    attachScreenshot: false,
    attachViewHierarchy: false,
    enableUserInteractionTracing: false,
    beforeSend: loc,
    beforeBreadcrumb: loc,
  };
}
