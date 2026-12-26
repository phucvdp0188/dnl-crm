import { Logger } from '@nestjs/common';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import * as schema from './schema/index.js';

export type Db = NodePgDatabase<typeof schema>;
/** Kiểu dùng chung cho db gốc và transaction. */
export type DbOrTx = Db | Parameters<Parameters<Db['transaction']>[0]>[0];

export const PG_POOL = Symbol('PG_POOL');
export const DB = Symbol('DB');

export function createPool(connectionString: string): pg.Pool {
  const pool = new pg.Pool({ connectionString, max: 10 });
  // Server cắt kết nối (khởi động lại, 57P01) phát `error`; không ai nghe thì tiến trình Node thoát.
  // Nghe trên từng client vì pg-pool gỡ listener của nó khi kết nối đang được giữ (transaction).
  pool.on('connect', (client) => {
    let daGhi = false;
    client.on('error', (e: Error & { code?: string }) => {
      // Một lần cắt phát hai lỗi; chỉ ghi mã, đối tượng lỗi kéo theo cả client và tham số kết nối.
      if (!daGhi) log.warn(`Mất kết nối Postgres (${e.code ?? 'không có mã'})`);
      daGhi = true;
    });
  });
  // Kết nối rảnh: pg-pool phát lại lỗi trên pool (đã ghi ở trên) và tự bỏ kết nối đó.
  pool.on('error', () => {});
  return pool;
}

const log = new Logger('Postgres');

export function createDb(pool: pg.Pool): Db {
  return drizzle(pool, { schema });
}
