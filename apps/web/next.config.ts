import path from 'node:path';
import { withSentryConfig } from '@sentry/nextjs/config';
import type { NextConfig } from 'next';

const goc = path.join(import.meta.dirname, '../..');

const nextConfig: NextConfig = {
  reactStrictMode: true,
  turbopack: { root: goc },
  // `standalone` để image Docker chỉ mang đúng node_modules cần chạy (apps/web/Dockerfile).
  // Trên máy dev và CI chỉ thêm thư mục `.next/standalone`, không đổi gì khác.
  output: 'standalone',
  outputFileTracingRoot: goc,
};

// Sentry chỉ chạy khi có DSN (instrumentation*.ts). Ở đây tắt upload source map và telemetry của plugin:
// build không cần SENTRY_AUTH_TOKEN và không gọi mạng ngoài. Stack trace phía client sẽ bị nén (chấp nhận ở pilot).
export default withSentryConfig(nextConfig, {
  silent: true,
  telemetry: false,
  sourcemaps: { disable: true },
});
