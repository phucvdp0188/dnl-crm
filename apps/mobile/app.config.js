/**
 * Bổ sung cho `app.json`. Android chặn HTTP thường: chỉ bật `usesCleartextTraffic` khi địa chỉ API
 * (EXPO_PUBLIC_API_URL) là `http://` (máy dev, emulator). Staging và production dùng HTTPS nên tắt.
 * Sentry: plugin chỉ thêm khi có cả SENTRY_AUTH_TOKEN và SENTRY_ORG (upload source map lúc build EAS); không có thì
 * build/export không gọi mạng ngoài. Việc bật SDK lúc chạy do EXPO_PUBLIC_SENTRY_DSN quyết định.
 * FCM: GOOGLE_SERVICES_JSON là đường dẫn tới `google-services.json` (biến kiểu file trên EAS). Không có thì không đặt
 * `googleServicesFile` (máy dev, CI, export); file này không nằm trong repo.
 */
module.exports = ({ config }) => {
  const api = process.env.EXPO_PUBLIC_API_URL ?? 'http://';
  const sentry =
    process.env.SENTRY_AUTH_TOKEN && process.env.SENTRY_ORG
      ? [
          [
            '@sentry/react-native/expo',
            {
              organization: process.env.SENTRY_ORG,
              project: process.env.SENTRY_PROJECT_MOBILE ?? 'dnl-mobile',
            },
          ],
        ]
      : [];
  const googleServicesFile = process.env.GOOGLE_SERVICES_JSON;
  return {
    ...config,
    ...(googleServicesFile ? { android: { ...config.android, googleServicesFile } } : {}),
    plugins: [
      ...(config.plugins ?? []),
      ['expo-build-properties', { android: { usesCleartextTraffic: api.startsWith('http://') } }],
      ...sentry,
    ],
  };
};
