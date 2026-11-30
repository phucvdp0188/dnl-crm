import path from 'node:path';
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

export default nextConfig;
