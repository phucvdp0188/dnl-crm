/** Phần dùng chung của báo cáo công việc và bàn giao: điều kiện "nv", sổ trang, kiểm người. */
import type { MaQuyen } from '@dnl/domain';
import { eq, sql, type SQL } from 'drizzle-orm';
import type { AnyPgColumn } from 'drizzle-orm/pg-core';
import { can, type UserActor } from '../auth/actor.js';
import { invalid, timNhanVien } from '../common/chung.js';
import { decodeCursor } from '../common/cursor.js';
import { ProblemError } from '../common/problem.js';
import type { DbOrTx } from '../db/client.js';
import { users } from '../db/schema/index.js';
import type { ScopeService } from '../scope/scope.service.js';

export function canCoQuyen(actor: UserActor, ...ma: MaQuyen[]): void {
  if (!ma.some((m) => can(actor, m))) {
    throw new ProblemError(403, 'forbidden', 'Bạn không có quyền thực hiện thao tác này.');
  }
}

/**
 * Phạm vi "nv" của hệ cũ (`scopeFilterBase_`): người trong `trong_cay` thuộc nhóm của mình, hoặc
 * `la_toi` là chính mình.
 */
export function dieuKienNv(
  scope: ScopeService,
  actor: UserActor,
  trong_cay: AnyPgColumn[],
  la_toi: AnyPgColumn[],
): SQL {
  if (actor.phamVi === 'tat_ca') return sql`true`;
  const sub = scope.usersInScope(actor);
  const ve = [
    ...trong_cay.map((c) => sql`${c} in (${sub})`),
    ...la_toi.map((c) => sql`${c} = ${actor.id}::uuid`),
  ];
  return sql`(${sql.join(ve, sql` or `)})`;
}

/** Mã mới nhất trước; `code` cùng tiền tố nên so độ dài rồi chuỗi. */
export function sauCursor(cot: AnyPgColumn, cursor: string | undefined): SQL | undefined {
  const sau = decodeCursor(cursor);
  return sau ? sql`(length(${cot}), ${cot}) < (length(${sau}::text), ${sau}::text)` : undefined;
}

export const thuTuMoi = (cot: AnyPgColumn) => [sql`length(${cot}) desc`, sql`${cot} desc`];

/** Nhân viên chưa xóa và đang hoạt động (người nhận báo cáo, người nhận bàn giao). */
export async function nhanVienDangLam(tx: DbOrTx, id: string, vaiTro: string): Promise<void> {
  const nv = await timNhanVien(tx, id);
  const [u] = nv ? await tx.select({ s: users.status }).from(users).where(eq(users.id, id)) : [];
  if (u?.s !== 'hoat_dong') throw invalid(`${vaiTro} phải là nhân viên đang hoạt động.`);
}
