import { Redis } from 'ioredis';
import pg from 'pg';
import { ADMIN_DATABASE_URL, TEST_REDIS_URL } from './test-env.js';

/** Báo lỗi rõ khi chưa có Postgres/Redis, thay vì để từng test treo hoặc bị bỏ qua. */
export default async function setup(): Promise<void> {
  const client = new pg.Client({
    connectionString: ADMIN_DATABASE_URL,
    connectionTimeoutMillis: 5000,
  });
  try {
    await client.connect();
    await client.query('select 1');
  } catch (e) {
    throw new Error(
      `Không kết nối được Postgres (${new URL(ADMIN_DATABASE_URL).host}). Chạy \`pnpm db:up\` hoặc đặt TEST_DATABASE_URL. ${String(e)}`,
      { cause: e },
    );
  } finally {
    await client.end().catch(() => undefined);
  }
  const redis = new Redis(TEST_REDIS_URL, { lazyConnect: true, maxRetriesPerRequest: 0 });
  try {
    await redis.connect();
    await redis.ping();
  } catch (e) {
    throw new Error(
      `Không kết nối được Redis (${TEST_REDIS_URL}). Chạy \`pnpm db:up\`. ${String(e)}`,
      { cause: e },
    );
  } finally {
    redis.disconnect();
  }
}
