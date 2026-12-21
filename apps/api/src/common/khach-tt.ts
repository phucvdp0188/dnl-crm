/**
 * Lọc theo trạng thái khách (`Business.js:dashboard_`, v3.13.3): "Đang hợp tác" luôn kèm "Hoàn thành dịch vụ"
 * (khách đó vẫn còn công nợ, việc mở, gia hạn); "Tạm dừng" thêm khách tạm dừng; "Tất cả" không lọc.
 * Dùng chung cho Tổng quan và các API danh sách mà thẻ Tổng quan mở ra (để số thẻ bằng số dòng).
 */
import { sql, type SQL } from 'drizzle-orm';
import type { AnyPgColumn } from 'drizzle-orm/pg-core';
import { z } from 'zod';
import type { Actor } from '../auth/actor.js';
import type { DbOrTx } from '../db/client.js';
import type { ScopeService } from '../scope/scope.service.js';
import { outOfScope } from './chung.js';

export const KHACH_TT = ['dang_hop_tac', 'tam_dung', 'tat_ca'] as const;
export type KhachTt = (typeof KHACH_TT)[number];
export const KhachTtQuery = z.enum(KHACH_TT);

const TRANG_THAI: Record<Exclude<KhachTt, 'tat_ca'>, readonly string[]> = {
  dang_hop_tac: ['dang_hop_tac', 'hoan_thanh_dich_vu'],
  tam_dung: ['dang_hop_tac', 'hoan_thanh_dich_vu', 'tam_dung'],
};

/** Trạng thái khách (mã) có được tính theo bộ lọc không, cho dữ liệu đã nạp vào bộ nhớ. */
export function trangThaiTinh(v: KhachTt, trangThai: string | null): boolean {
  return v === 'tat_ca' || (trangThai !== null && TRANG_THAI[v].includes(trangThai));
}

/** Điều kiện trên `crm.khach_hang.trang_thai` (không có khi "tất cả"). */
export function trangThaiKhachSql(v: KhachTt | undefined): SQL | undefined {
  if (!v || v === 'tat_ca') return undefined;
  const ds = TRANG_THAI[v].map((x) => sql`${x}`);
  return sql`crm.khach_hang.trang_thai in (${sql.join(ds, sql`, `)})`;
}

/**
 * Cho bảng nghiệp vụ có cột khách: dòng không gắn khách luôn qua, dòng có khách thì khách phải có trạng thái
 * đang tính. Phạm vi dữ liệu do truy vấn gọi tự áp.
 */
export function locKhachTt(col: SQL | AnyPgColumn, v: KhachTt | undefined): SQL | undefined {
  const tt = trangThaiKhachSql(v);
  if (!tt) return undefined;
  return sql`(${col} is null or ${col} in (select crm.khach_hang.id from crm.khach_hang
    where crm.khach_hang.deleted_at is null and ${tt}))`;
}

/** Lọc theo người phụ trách (kế toán hoặc pháp lý) của khách; chỉ quản lý được chọn, phải trong cây. */
export const NvQuery = z.uuid();
/** Lọc theo mảng nghiệp vụ, cộng thêm vào mảng của tài khoản. */
export const MangQuery = z.enum(['ke_toan', 'phap_ly']);

/** Dòng của khách do `nv` phụ trách (kế toán hoặc pháp lý); dòng không gắn khách không qua. */
export function locNv(col: SQL | AnyPgColumn, nv: string | undefined): SQL | undefined {
  if (!nv) return undefined;
  return sql`${col} in (select crm.khach_hang.id from crm.khach_hang
    where crm.khach_hang.deleted_at is null
      and (crm.khach_hang.nv_phu_trach = ${nv}::uuid or crm.khach_hang.nv_phap_ly = ${nv}::uuid))`;
}

/** `nv` ngoài cây của người gọi: 403 `out_of_scope` (như Tổng quan). */
export async function kiemNv(
  scope: ScopeService,
  db: DbOrTx,
  actor: Actor,
  nv: string | undefined,
): Promise<void> {
  if (!nv) return;
  const trong = await scope.userIdsInScope(actor, db);
  if (!trong.includes(nv)) throw outOfScope('Nhân viên này không thuộc phạm vi của bạn.');
}
