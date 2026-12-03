import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { afterAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { ADMIN_DATABASE_URL, testEnv } from './support/test-env.js';

const apps: NestFastifyApplication[] = [];

async function start(overrides: Record<string, string> = {}) {
  const app = await createApp({ env: testEnv(overrides), logger: false });
  await app.init();
  await app.getHttpAdapter().getInstance().ready();
  apps.push(app);
  return app;
}

afterAll(async () => {
  await Promise.all(apps.map((a) => a.close()));
});

describe('GET /v1/health/ready', () => {
  it('200 khi Postgres và Redis đều phản hồi, không cần đăng nhập', async () => {
    const app = await start();
    const res = await app.inject({ method: 'GET', url: '/v1/health/ready' });

    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ status: 'ok', checks: { database: 'ok', redis: 'ok' } });
  });

  it('503 khi mật khẩu database sai, không lộ chi tiết lỗi', async () => {
    const url = new URL(ADMIN_DATABASE_URL);
    url.password = 'mat_khau_sai';
    const app = await start({ DATABASE_URL: url.toString() });

    const res = await app.inject({ method: 'GET', url: '/v1/health/ready' });

    expect(res.statusCode).toBe(503);
    expect(res.json()).toEqual({
      status: 'unavailable',
      checks: { database: 'fail', redis: 'ok' },
    });
  });

  it('503 khi không kết nối được Redis', async () => {
    const app = await start({ REDIS_URL: 'redis://127.0.0.1:1' });

    const res = await app.inject({ method: 'GET', url: '/v1/health/ready' });

    expect(res.statusCode).toBe(503);
    expect(res.json()).toEqual({
      status: 'unavailable',
      checks: { database: 'ok', redis: 'fail' },
    });
  });

  it('liveness /v1/health vẫn ok dù database sai', async () => {
    const url = new URL(ADMIN_DATABASE_URL);
    url.password = 'mat_khau_sai';
    const app = await start({ DATABASE_URL: url.toString() });

    const res = await app.inject({ method: 'GET', url: '/v1/health' });

    expect(res.statusCode).toBe(200);
  });
});
