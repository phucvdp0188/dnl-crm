/** Phân trang theo mã, mới nhất trước: `(length(code), code)` để `BG100000` đứng sau `BG99999`. */
import { sql, type SQL } from 'drizzle-orm';
import type { AnyPgColumn } from 'drizzle-orm/pg-core';
import { decodeCursor } from './cursor.js';

export function truocCursor(col: AnyPgColumn, cursor: string | undefined): SQL | undefined {
  const sau = decodeCursor(cursor);
  return sau ? sql`(length(${col}), ${col}) < (length(${sau}), ${sau})` : undefined;
}

export const moiNhatTruoc = (col: AnyPgColumn): [SQL, SQL] => [
  sql`length(${col}) desc`,
  sql`${col} desc`,
];
