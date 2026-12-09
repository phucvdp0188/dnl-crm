/* eslint-disable @typescript-eslint/no-require-imports -- Metro đọc file này bằng CommonJS */
// Metro cho monorepo pnpm; `getSentryExpoConfig` bọc mặc định của Expo (thêm Debug ID cho source map).
const { getSentryExpoConfig } = require('@sentry/react-native/metro');

module.exports = getSentryExpoConfig(__dirname);
