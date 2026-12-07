import { describe, expect, it } from 'vitest';
import { baoLoi, initSentry } from './sentry.js';

describe('initSentry', () => {
  it('không bật khi không có SENTRY_DSN', () => {
    expect(initSentry({ NODE_ENV: 'test' })).toBe(false);
    expect(initSentry({ NODE_ENV: 'test', SENTRY_DSN: undefined })).toBe(false);
  });
  it('baoLoi không làm gì và không ném khi chưa bật', () => {
    expect(() => baoLoi(new Error('x'))).not.toThrow();
  });
});

describe('loadEnv', () => {
  it('chuỗi rỗng của SENTRY_DSN coi như không đặt', async () => {
    const { loadEnv } = await import('../config/env.js');
    const env = loadEnv({
      DATABASE_URL: 'postgres://u:p@h:5432/d',
      REDIS_URL: 'redis://h:6379',
      JWT_ACCESS_SECRET: 'x'.repeat(40),
      SENTRY_DSN: '',
    });
    expect(env.SENTRY_DSN).toBeUndefined();
  });
});
