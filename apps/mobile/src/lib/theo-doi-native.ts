/** Khởi tạo Sentry (S6b lát 5). Chỉ file này import SDK. Không có DSN hợp lệ thì không làm gì. */
import * as Sentry from '@sentry/react-native';
import type { ComponentType } from 'react';
import { taoCauHinhSentry } from './theo-doi';

// Expo chỉ thay giá trị khi viết đủ `process.env.EXPO_PUBLIC_*`.
const cauHinh = taoCauHinhSentry({
  EXPO_PUBLIC_SENTRY_DSN: process.env.EXPO_PUBLIC_SENTRY_DSN,
  EXPO_PUBLIC_SENTRY_ENVIRONMENT: process.env.EXPO_PUBLIC_SENTRY_ENVIRONMENT,
  EXPO_PUBLIC_SENTRY_RELEASE: process.env.EXPO_PUBLIC_SENTRY_RELEASE,
});

if (cauHinh) Sentry.init(cauHinh as never);

export const theoDoiBat = cauHinh !== null;
/** Bọc component gốc khi Sentry bật; tắt thì giữ nguyên. */
export function boc<T extends ComponentType<never>>(c: T): T {
  return cauHinh ? (Sentry.wrap(c as never) as unknown as T) : c;
}
