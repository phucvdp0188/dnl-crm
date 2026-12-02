/**
 * Bổ sung cho `app.json`. Android chặn HTTP thường: chỉ bật `usesCleartextTraffic` khi địa chỉ API
 * (EXPO_PUBLIC_API_URL) là `http://` (máy dev, emulator). Staging và production dùng HTTPS nên tắt.
 */
module.exports = ({ config }) => {
  const api = process.env.EXPO_PUBLIC_API_URL ?? 'http://';
  return {
    ...config,
    plugins: [
      ...(config.plugins ?? []),
      ['expo-build-properties', { android: { usesCleartextTraffic: api.startsWith('http://') } }],
    ],
  };
};
