import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { coHoi, congNo, donHang, khachHang, users } from '../src/db/schema/index.js';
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
        and (n.nspname in ('crm', 'sales', 'fin', 'ops', 'hr')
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

  it('con_lai là cột sinh: không ghi được, luôn bằng tong_tien − da_thu − giam_tru', async () => {
    const [kh] = await tdb.db.insert(khachHang).values({ code: 'KH-CN' }).returning();
    await tdb.db.insert(congNo).values({
      code: 'CN-SINH',
      khachHangId: kh!.id,
      nguon: 'nhap_tay',
      ky: '2026-05',
      loaiKy: 'thang',
      ngayDauKy: '2026-05-01',
      trangThai: 'thu_mot_phan',
      soTien: '1000000',
      tienVat: '80000',
      tongTien: '1080000',
      daThu: '300000',
      giamTru: '80000',
    });
    const [d] = await tdb.db.select().from(congNo).where(eq(congNo.code, 'CN-SINH'));
    expect(d?.conLai).toBe('700000');
    await expect(
      tdb.pool.query(`update fin.cong_no set con_lai = 0 where code = 'CN-SINH'`),
    ).rejects.toThrow();
    // Q9: thu quá hoặc giảm trừ quá thì còn lại âm, không chặn.
    await tdb.pool.query(`update fin.cong_no set da_thu = 2000000 where code = 'CN-SINH'`);
    const [am] = await tdb.db.select().from(congNo).where(eq(congNo.code, 'CN-SINH'));
    expect(am?.conLai).toBe('-1000000');
  });

  it('chống trùng lập phí: unique (khách, mã DV, kỳ) chỉ trên dòng phí định kỳ (Q6)', async () => {
    const [kh] = await tdb.db.insert(khachHang).values({ code: 'KH-CN-UQ' }).returning();
    const dong = (code: string, nguon: 'phi_dinh_ky' | 'nhap_tay', khDichVuId?: string) => ({
      code,
      khachHangId: kh!.id,
      maDv: 'KT01',
      ky: '2026-05',
      loaiKy: 'thang' as const,
      ngayDauKy: '2026-05-01',
      trangThai: 'chua_thu',
      nguon,
      khDichVuId,
      soTien: '0',
      tienVat: '0',
      tongTien: '0',
    });
    // `phi_dinh_ky` bắt buộc có kh_dich_vu_id (CHECK cong_no_kh_dich_vu_chk).
    await expect(tdb.db.insert(congNo).values(dong('CN-UQ-0', 'phi_dinh_ky'))).rejects.toThrow();
    const [dv] = await tdb.pool
      .query<{ id: string }>(
        `insert into crm.kh_dich_vu (code, khach_hang_id, ma_dv) values ('DVK-UQ', $1, 'KT01')
         returning id`,
        [kh!.id],
      )
      .then((r) => r.rows);
    await tdb.db.insert(congNo).values(dong('CN-UQ-1', 'phi_dinh_ky', dv!.id));
    await expect(
      tdb.db.insert(congNo).values(dong('CN-UQ-2', 'phi_dinh_ky', dv!.id)),
    ).rejects.toThrow();
    // Dòng nhập tay cùng khách + mã DV + kỳ vẫn nạp được (ETL hạ nguồn khi nguồn trùng).
    await tdb.db.insert(congNo).values(dong('CN-UQ-3', 'nhap_tay'));
    await tdb.db.insert(congNo).values(dong('CN-UQ-4', 'nhap_tay'));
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
