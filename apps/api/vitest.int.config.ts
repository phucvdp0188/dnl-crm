import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';

// Test tích hợp: cần `pnpm db:up` (hoặc service Postgres/Redis trên CI).
// Mỗi file tạo một database riêng nên chạy song song được.
export default defineConfig({
  oxc: false,
  plugins: [swc.vite({ module: { type: 'es6' } })],
  test: {
    include: ['test/**/*.int.test.ts'],
    globalSetup: ['test/support/global-setup.ts'],
    testTimeout: 30_000,
    hookTimeout: 60_000,
  },
});
