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
  // Màn khóa sổ cũ nay là tab Tháng của Nhập liệu PMKT; `?ky=` được giữ nguyên.
  redirects: async () => [
    { source: '/period-locks', destination: '/accounting-entry', permanent: false },
    // Callback OAuth của API trỏ về đường dẫn này (ADR-010 mục 4); `?ket-qua=` được giữ nguyên.
    { source: '/cai-dat/zalo', destination: '/settings/zalo', permanent: false },
  ],
};

// Sentry chỉ chạy khi có DSN (instrumentation*.ts). Ở đây tắt upload source map và telemetry của plugin:
// build không cần SENTRY_AUTH_TOKEN và không gọi mạng ngoài. Stack trace phía client sẽ bị nén (chấp nhận ở pilot).
export default withSentryConfig(nextConfig, {
  silent: true,
  telemetry: false,
  sourcemaps: { disable: true },
});
