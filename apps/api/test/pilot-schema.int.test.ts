import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { coHoi, donHang, khachHang, users } from '../src/db/schema/index.js';
import { createUser, DEFAULT_PASSWORD } from './support/factory.js';
import { get, login, startApp } from './support/http.js';
import { createTestDatabase, type TestDatabase } from './support/test-db.js';
import { testEnv } from './support/test-env.js';

let tdb: TestDatabase;
let app: NestFastifyApplication;

beforeAll(async () => {
  tdb = await createTestDatabase();
  app = await startApp(testEnv({ DATABASE_URL: tdb.url }));
});

afterAll(async () => {
  await app?.close();
  await tdb?.drop();
});

describe('schema pilot (S3)', () => {
  it('mọi khóa ngoại của bảng nghiệp vụ đều DEFERRABLE (0003_fk_deferrable)', async () => {
    const { rows } = await tdb.pool.query<{ sch: string; tbl: string; fk: string }>(`
      select n.nspname as sch, c.relname as tbl, con.conname as fk
      from pg_constraint con
      join pg_class c on c.oid = con.conrelid
      join pg_namespace n on n.oid = c.relnamespace
      where con.contype = 'f' and not con.condeferrable
        and (n.nspname in ('crm', 'sales', 'fin', 'ops')
             or (n.nspname = 'sys' and c.relname in ('users', 'danh_muc', 'cai_dat')))`);
    expect(rows).toEqual([]);
  });

  it('nạp vòng CoHoi ↔ DonHang trong một transaction khi hoãn kiểm tra khóa ngoại', async () => {
    const chId = '00000000-0000-4000-8000-0000000000c1';
    const dhId = '00000000-0000-4000-8000-0000000000d1';
    await tdb.db.transaction(async (tx) => {
      await tx.execute(sql`set constraints all deferred`);
      await tx.insert(coHoi).values({ id: chId, code: 'CH-VONG', donHangId: dhId });
      await tx.insert(donHang).values({ id: dhId, code: 'DH-VONG' });
    });
    const [ch] = await tdb.db.select().from(coHoi).where(eq(coHoi.id, chId));
    expect(ch?.donHangId).toBe(dhId);
  });

  it('CHECK enum chặn mã lạ', async () => {
    await expect(
      tdb.db.insert(khachHang).values({ code: 'KH-ENUM', trangThai: 'Đang hợp tác' }),
    ).rejects.toThrow();
    await tdb.db.insert(khachHang).values({ code: 'KH-ENUM', trangThai: 'dang_hop_tac' });
  });

  it('người dùng đã xóa mềm không đăng nhập được và token cũ mất hiệu lực', async () => {
    const id = await createUser(tdb.db, { username: 'da_xoa', role: 'NV' });
    const res = await login(app, 'da_xoa', DEFAULT_PASSWORD, { ip: '10.9.0.1' });
    expect(res.statusCode, res.body).toBe(200);
    const token = res.json<{ access_token: string }>().access_token;

    await tdb.db.update(users).set({ deletedAt: new Date() }).where(eq(users.id, id));

    expect((await get(app, '/v1/me', token)).statusCode).toBe(401);
    const again = await login(app, 'da_xoa', DEFAULT_PASSWORD, { ip: '10.9.0.2' });
    expect(again.statusCode).toBe(401);
  });
});
