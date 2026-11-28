import { AN_COT_GIA_NHAP, AN_COT_KHACH_HANG, COT_BI_MAT } from '@dnl/domain';
import { can, type Actor } from '../auth/actor.js';

type Row = Record<string, unknown>;

/** Các cột bị ẩn với actor này ở bảng `table` (tên snake_case của hệ mới). */
export function hiddenColumns(actor: Actor, table: string): ReadonlySet<string> {
  const hide = new Set<string>(COT_BI_MAT);
  if (actor.kind === 'user' && actor.actorType === 'customer') {
    for (const c of AN_COT_KHACH_HANG[table] ?? []) hide.add(c);
  }
  if (!can(actor, 'GIA_NHAP')) {
    for (const c of AN_COT_GIA_NHAP[table] ?? []) hide.add(c);
  }
  return hide;
}

/**
 * Viết lại `Auth.js:sanitize_`: bỏ cột bí mật; khách hàng không thấy cột nội bộ (`HIDDEN_FOR_CUSTOMER`);
 * người không có GIA_NHAP không thấy giá nhập, lợi nhuận, hoa hồng (`HIDDEN_NO_COST`).
 * Dòng phải dùng tên cột snake_case (như response API).
 */
export function sanitize<T extends Row>(
  actor: Actor,
  table: string,
  rows: readonly T[],
): Partial<T>[];
export function sanitize<T extends Row>(actor: Actor, table: string, row: T): Partial<T>;
export function sanitize<T extends Row>(
  actor: Actor,
  table: string,
  input: T | readonly T[],
): Partial<T> | Partial<T>[] {
  const hide = hiddenColumns(actor, table);
  const one = (r: T): Partial<T> =>
    Object.fromEntries(Object.entries(r).filter(([k]) => !hide.has(k))) as Partial<T>;
  return Array.isArray(input) ? (input as readonly T[]).map(one) : one(input as T);
}
