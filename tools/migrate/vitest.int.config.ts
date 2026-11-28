import { defineConfig } from 'vitest/config';

// Test tích hợp: cần Postgres (`pnpm db:up` hoặc service trên CI) và `@dnl/api` đã build
// (turbo build trước vì @dnl/api là devDependency).
export default defineConfig({
  test: {
    include: ['test/**/*.int.test.ts'],
    testTimeout: 120_000,
    hookTimeout: 300_000,
  },
});
