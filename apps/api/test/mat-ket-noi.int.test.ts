/**
 * Server cắt kết nối (Postgres khởi động lại, 57P01) không được làm tiến trình thoát. Không có listener thì
 * `error` thành uncaughtException, vitest ghi lại và cả lượt chạy thất bại.
 */
import { setTimeout as cho } from 'node:timers/promises';
import { Logger } from '@nestjs/common';
import pg from 'pg';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { createPool } from '../src/db/client.js';
import { createTestDatabase, type TestDatabase } from './support/test-db.js';

let tdb: TestDatabase;

beforeAll(async () => {
  tdb = await createTestDatabase({ seed: false });
});

afterAll(async () => {
  await tdb.drop();
});

afterEach(() => {
  vi.restoreAllMocks();
});

async function cat(pid: number): Promise<void> {
  const c = new pg.Client({ connectionString: tdb.url });
  await c.connect();
  try {
    await c.query('select pg_terminate_backend($1)', [pid]);
  } finally {
    await c.end();
  }
}

const pidCua = async (c: pg.PoolClient) =>
  (await c.query<{ pid: number }>('select pg_backend_pid() as pid')).rows[0]!.pid;

/** Dòng log không được mang chuỗi kết nối hay mật khẩu. */
function kiemLog(log: ReturnType<typeof vi.spyOn>): void {
  expect(log.mock.calls).toEqual([['Mất kết nối Postgres (57P01)']]);
}

describe('pool Postgres bị server cắt kết nối', () => {
  it('kết nối rảnh: ghi một dòng log, pool mở kết nối mới', async () => {
    const log = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => {});
    const pool = createPool(tdb.url);
    try {
      const c = await pool.connect();
      const pid = await pidCua(c);
      c.release();
      await cat(pid);
      await vi.waitFor(() => expect(pool.totalCount).toBe(0));
      await cho(100);
      kiemLog(log);
      expect((await pool.query('select 1 as ok')).rows).toEqual([{ ok: 1 }]);
    } finally {
      await pool.end();
    }
  });

  it('kết nối đang giữ giữa hai câu lệnh: câu sau lỗi, tiến trình không thoát', async () => {
    const log = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => {});
    const pool = createPool(tdb.url);
    try {
      const c = await pool.connect();
      try {
        await c.query('begin');
        await cat(await pidCua(c));
        await vi.waitFor(() => expect(log).toHaveBeenCalled());
        await cho(100);
        await expect(c.query('select 1')).rejects.toThrow();
        kiemLog(log);
      } finally {
        c.release(true);
      }
      expect((await pool.query('select 1 as ok')).rows).toEqual([{ ok: 1 }]);
    } finally {
      await pool.end();
    }
  });
});
