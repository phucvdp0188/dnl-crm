/**
 * Phần dùng chung của Hồ sơ & dữ liệu (menu 22, K08). Đọc `KH_XEM`, chỉ nhân viên, phạm vi khách.
 * Nợ thuế, nợ bảo hiểm thuộc mảng Kế toán (`Auth.js:433`): tài khoản mảng Pháp lý không xem, không ghi.
 */
import { and, eq, isNull } from 'drizzle-orm';
import type { UserActor } from '../auth/actor.js';
import { KH_COLS, mangCuaActor, outOfScope } from '../common/chung.js';
import { chiNhanVien } from '../common/du-lieu.js';
import { ProblemError } from '../common/problem.js';
import type { DbOrTx } from '../db/client.js';
import { khachHang } from '../db/schema/index.js';
import type { ScopeService } from '../scope/scope.service.js';

export function chiKeToan(actor: UserActor, doiTuong = 'Nợ thuế, nợ bảo hiểm'): void {
  chiNhanVien(actor);
  if (mangCuaActor(actor) === 'phap_ly') {
    throw new ProblemError(403, 'forbidden', `${doiTuong} thuộc mảng Kế toán.`);
  }
}

/** Khách để ghi: phải trong phạm vi và chưa xóa (403 `out_of_scope`). */
export async function khachDeGhi(tx: DbOrTx, scope: ScopeService, actor: UserActor, id: string) {
  await scope.assertCustomer(actor, khachHang, KH_COLS, id, tx);
  const [kh] = await tx
    .select()
    .from(khachHang)
    .where(and(eq(khachHang.id, id), isNull(khachHang.deletedAt)));
  if (!kh) throw outOfScope('Bạn không có quyền với khách hàng này.');
  return kh;
}

export const trungDong = (detail: string) => new ProblemError(409, 'ho_so_da_co', detail);
