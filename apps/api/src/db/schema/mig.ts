import { sql } from 'drizzle-orm';
import {
  bigserial,
  check,
  index,
  jsonb,
  pgSchema,
  primaryKey,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';

/** Theo dõi chuyển dữ liệu từ hệ cũ (ADR-005, `tools/migrate`). */
export const mig = pgSchema('mig');

/** Mỗi lần chạy một lệnh của `tools/migrate`. */
export const run = mig.table('run', {
  id: uuid('id').primaryKey().defaultRandom(),
  lenh: text('lenh').notNull(),
  batDau: timestamp('bat_dau', { withTimezone: true }).notNull().defaultNow(),
  ketThuc: timestamp('ket_thuc', { withTimezone: true }),
  /** `dang_chay` | `xong` | `loi` | `pass` | `fail`. */
  ketQua: text('ket_qua').notNull().default('dang_chay'),
  /** Nguồn dữ liệu (`fake` | `anon` | `raw`) và sha256 của manifest. */
  nguon: jsonb('nguon'),
  tomTat: jsonb('tom_tat'),
});

/** Lỗi, cảnh báo phát sinh khi chuyển. Không ghi giá trị bí mật. */
export const migrationIssue = mig.table(
  'migration_issue',
  {
    id: bigserial('id', { mode: 'number' }).primaryKey(),
    runId: uuid('run_id').references(() => run.id, { onDelete: 'cascade' }),
    buoc: text('buoc').notNull(),
    mucDo: text('muc_do').notNull(),
    /** Sheet cũ hoặc bảng mới. */
    bang: text('bang').notNull(),
    code: text('code'),
    cot: text('cot'),
    giaTri: text('gia_tri'),
    maLoi: text('ma_loi').notNull(),
    thongDiep: text('thong_diep').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check('migration_issue_muc_do_chk', sql`${t.mucDo} in ('loi', 'canh_bao', 'thong_tin')`),
    index('migration_issue_run_idx').on(t.runId),
  ],
);

/**
 * Dòng do ETL nạp. Dòng có ở đây mà không còn trong lần export sau thì bị xóa mềm;
 * dòng tạo trên hệ mới không có ở đây nên không bị đụng tới.
 */
export const loadLedger = mig.table(
  'load_ledger',
  {
    bang: text('bang').notNull(),
    code: text('code').notNull(),
    lanDau: timestamp('lan_dau', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.bang, t.code] })],
);
