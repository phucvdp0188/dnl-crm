import { describe, expect, it } from 'vitest';
import { loadEnv } from './env.js';

const base = {
  DATABASE_URL: 'postgres://u:p@localhost:5433/db',
  REDIS_URL: 'redis://localhost:6379',
  JWT_ACCESS_SECRET: 'x'.repeat(32),
};

describe('loadEnv', () => {
  it('giá trị mặc định theo ADR-004', () => {
    const env = loadEnv(base);
    expect(env.ACCESS_TOKEN_TTL_SEC).toBe(900);
    expect(env.REFRESH_WEB_IDLE_SEC).toBe(6 * 3600);
    expect(env.REFRESH_WEB_MAX_SEC).toBe(7 * 86400);
    expect(env.REFRESH_MOBILE_IDLE_SEC).toBe(30 * 86400);
    expect(env.REFRESH_MOBILE_MAX_SEC).toBe(90 * 86400);
    expect(env.COOKIE_SECURE).toBe(true);
    expect(env.TRUST_PROXY_HOPS).toBe(0);
    expect(env.LOGIN_IP_THRESHOLD).toBe(20);
  });

  it('Sentry: để trống thì tắt, DSN hợp lệ thì nhận, DSN sai thì nêu cách sửa', () => {
    expect(loadEnv({ ...base, SENTRY_DSN: '' }).SENTRY_DSN).toBeUndefined();
    const dsn = 'https://khoa@o1.ingest.sentry.io/2';
    expect(loadEnv({ ...base, SENTRY_DSN: dsn }).SENTRY_DSN).toBe(dsn);
    for (const sai of ['<DSN của dnl-api>', `"${dsn}"`, 'ftp://khoa@o1/2']) {
      expect(() => loadEnv({ ...base, SENTRY_DSN: sai })).toThrow(/SENTRY_DSN: phải là DSN/);
    }
  });

  it('dừng khi thiếu hoặc khóa JWT quá ngắn', () => {
    expect(() => loadEnv({ ...base, JWT_ACCESS_SECRET: 'ngan' })).toThrow(/JWT_ACCESS_SECRET/);
    expect(() =>
      loadEnv({ REDIS_URL: base.REDIS_URL, JWT_ACCESS_SECRET: base.JWT_ACCESS_SECRET }),
    ).toThrow(/DATABASE_URL/);
    expect(() => loadEnv({ ...base, DATABASE_URL: 'http://x' })).toThrow(/DATABASE_URL/);
  });

  it('thời hạn trượt không vượt tối đa', () => {
    expect(() => loadEnv({ ...base, REFRESH_WEB_IDLE_SEC: '9999999' })).toThrow();
  });

  it('CORS_ORIGINS tách theo dấu phẩy', () => {
    expect(loadEnv({ ...base, CORS_ORIGINS: 'http://a, https://b' }).CORS_ORIGINS).toEqual([
      'http://a',
      'https://b',
    ]);
  });
});
