import { ENUM_NGHIEP_VU, type TenEnum } from '@dnl/domain';
import { sql } from 'drizzle-orm';
import {
  check,
  integer,
  numeric,
  text,
  timestamp,
  uuid,
  type AnyPgColumn,
} from 'drizzle-orm/pg-core';
import { users } from './sys.js';

/**
 * Cột chuẩn của bảng nghiệp vụ (KE_HOACH 3.2): khóa UUID, `code` giữ mã cũ, khóa lạc quan,
 * xóa mềm và dấu vết tạo/sửa. `*_by` trỏ `sys.users`.
 */
export function cotChuan() {
  return {
    id: uuid('id').primaryKey().defaultRandom(),
    /** Mã nghiệp vụ cũ (KH0001, DH000123…), không dùng lại. */
    code: text('code').notNull().unique(),
    version: integer('version').notNull().default(1),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    createdBy: uuid('created_by').references((): AnyPgColumn => users.id),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
    updatedBy: uuid('updated_by').references((): AnyPgColumn => users.id),
  };
}

/** Cột chuẩn của bảng con tách từ JSON: khóa theo (cha, stt), không có `code`. */
export function cotBangCon() {
  return {
    id: uuid('id').primaryKey().defaultRandom(),
    stt: integer('stt').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  };
}

/** Tiền VND: `numeric(18,0)`. */
export const tien = (ten: string) => numeric(ten, { precision: 18, scale: 0 });
/** Phần trăm nguyên như hệ cũ (20 = 20%). */
export const phanTram = (ten: string) => numeric(ten, { precision: 5, scale: 2 });
/** Số lượng có thể lẻ. */
export const soLuong = (ten: string) => numeric(ten, { precision: 12, scale: 2 });
export const thoiDiem = (ten: string) => timestamp(ten, { withTimezone: true });
/** Người dùng (cột kiểu `u` của hệ cũ). */
export const nguoiDung = (ten: string) =>
  uuid(ten).references((): AnyPgColumn => users.id, { onDelete: 'set null' });

/** Cột enum nghiệp vụ: `text` + CHECK theo mã trong `@dnl/domain` (ENUM_NGHIEP_VU). */
export const enumText = (ten: string) => text(ten);

export function kiemEnum(bang: string, cot: AnyPgColumn, ten: TenEnum) {
  const ds = ENUM_NGHIEP_VU[ten].ma.map((m) => `'${m}'`).join(', ');
  return check(`${bang}_${cot.name}_chk`, sql`${cot} in (${sql.raw(ds)})`);
}
