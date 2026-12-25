import { randomBytes } from 'node:crypto';
import pg from 'pg';
import { createDb, createPool, type Db } from '../../src/db/client.js';
import { runMigrations } from '../../src/db/migrate.js';
import { seedLoaiDeXuat } from '../../src/db/seed-loai-de-xuat.js';
import { seedRbac } from '../../src/db/seed.js';
import { ADMIN_DATABASE_URL } from './test-env.js';

export interface TestDatabase {
  url: string;
  db: Db;
  pool: pg.Pool;
  drop(): Promise<void>;
}

async function admin<T>(fn: (c: pg.Client) => Promise<T>): Promise<T> {
  const c = new pg.Client({ connectionString: ADMIN_DATABASE_URL });
  await c.connect();
  try {
    return await fn(c);
  } finally {
    await c.end();
  }
}

/** Tạo database riêng `dnl_test_<ngẫu nhiên>`, chạy migration và seed; `drop()` xóa khi xong. */
export async function createTestDatabase(options: { seed?: boolean } = {}): Promise<TestDatabase> {
  const name = `dnl_test_${randomBytes(6).toString('hex')}`;
  await admin((c) => c.query(`create database ${name}`));
  const url = new URL(ADMIN_DATABASE_URL);
  url.pathname = `/${name}`;
  await runMigrations(url.toString());
  const pool = createPool(url.toString());
  const db = createDb(pool);
  if (options.seed !== false) {
    await seedRbac(db);
    await seedLoaiDeXuat(db);
  }
  return {
    url: url.toString(),
    db,
    pool,
    async drop() {
      await pool.end();
      // Tên database chỉ gồm tiền tố cố định và hex ngẫu nhiên do hàm này sinh ra.
      await admin((c) => c.query(`drop database if exists ${name} with (force)`));
    },
  };
}
