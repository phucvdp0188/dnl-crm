import { defineConfig, devices } from '@playwright/test';

// E2E chạy trên API thật. Cần `pnpm db:up` và `pnpm build`; lệnh gốc `pnpm e2e` lo phần build.
export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: 0,
  timeout: 240_000,
  expect: { timeout: 20_000 },
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : [['list']],
  use: {
    baseURL: 'http://localhost:3000',
    locale: 'vi-VN',
    timezoneId: 'Asia/Ho_Chi_Minh',
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: [
    {
      command: 'node e2e/api-server.mjs',
      url: 'http://localhost:3001/v1/health',
      timeout: 300_000,
      reuseExistingServer: false,
      stdout: 'pipe',
    },
    {
      command: 'pnpm start',
      url: 'http://localhost:3000/login',
      timeout: 120_000,
      reuseExistingServer: false,
    },
  ],
});
