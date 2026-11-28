import { randomBytes } from 'node:crypto';
import { loadEnv, type Env } from '../../src/config/env.js';

/** Postgres quản trị dùng để tạo database test. Mặc định trỏ vào `pnpm db:up`. */
export const ADMIN_DATABASE_URL =
  process.env.TEST_DATABASE_URL ?? 'postgres://dnl:dnl_dev_only@127.0.0.1:5433/dnl_crm';
export const TEST_REDIS_URL = process.env.TEST_REDIS_URL ?? 'redis://127.0.0.1:6379';

/** Env cho test: khóa JWT sinh ngẫu nhiên, argon2 nhẹ cho nhanh, cookie không Secure. */
export function testEnv(overrides: Record<string, string> = {}): Env {
  return loadEnv({
    NODE_ENV: 'test',
    DATABASE_URL: ADMIN_DATABASE_URL,
    REDIS_URL: TEST_REDIS_URL,
    REDIS_PREFIX: `dnl-test:${randomBytes(6).toString('hex')}:`,
    JWT_ACCESS_SECRET: randomBytes(32).toString('base64url'),
    CORS_ORIGINS: 'http://localhost:3000',
    COOKIE_SECURE: 'false',
    ARGON2_MEMORY_KIB: '8192',
    ARGON2_TIME_COST: '1',
    ...overrides,
  });
}
