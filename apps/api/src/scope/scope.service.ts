import { Inject, Injectable } from '@nestjs/common';
import { and, eq, sql, type SQL } from 'drizzle-orm';
import type { AnyPgColumn, PgTable } from 'drizzle-orm/pg-core';
import { ProblemError } from '../common/problem.js';
import { DB, type Db, type DbOrTx } from '../db/client.js';
import { users } from '../db/schema/index.js';
import type { Actor } from '../auth/actor.js';

/** Cột phụ trách của bảng khách hàng (`KhachHang.NV_PhuTrach`, `TruongNhom`, `NV_PhapLy`). */
export interface CustomerColumns {
  id: AnyPgColumn;
  nvPhuTrach: AnyPgColumn;
  truongNhom: AnyPgColumn;
  nvPhapLy: AnyPgColumn;
}

/**
 * Phạm vi dữ liệu (ADR-004 mục 4). Trả điều kiện SQL để ghép vào truy vấn Drizzle,
 * không lọc trên bộ nhớ như hệ cũ.
 * Phạm vi theo `roles.pham_vi`, không viết cứng tên vai trò.
 */
@Injectable()
export class ScopeService {
  constructor(@Inject(DB) private readonly db: Db) {}

  /**
   * Subquery các user.id trong phạm vi, viết lại `Auth.js:scopeUsers_`:
   * - `tat_ca`: mọi người dùng;
   * - `cay_quan_ly`: chính mình + cấp dưới đệ quy theo quan_ly_truc_tiep (UNION nên dừng cả khi dữ liệu có vòng);
   * - còn lại: chỉ chính mình.
   * Gồm cả user đã khóa, như hệ cũ (dữ liệu của người nghỉ vẫn thuộc phạm vi của quản lý).
   */
  usersInScope(actor: Actor): SQL {
    if (actor.kind === 'system' || actor.phamVi === 'tat_ca') {
      return sql`select ${users.id} from ${users}`;
    }
    if (actor.phamVi === 'cay_quan_ly') {
      return sql`with recursive pham_vi(id) as (
        select ${actor.id}::uuid as id
        union
        select u.id from sys.users u join pham_vi p on u.quan_ly_truc_tiep = p.id
      ) select id from pham_vi`;
    }
    return sql`select ${actor.id}::uuid as id`;
  }

  async userIdsInScope(actor: Actor, tx: DbOrTx = this.db): Promise<string[]> {
    const res = await tx.execute<{ id: string }>(this.usersInScope(actor));
    return res.rows.map((r) => r.id);
  }

  /**
   * Điều kiện "khách hàng trong phạm vi", viết lại `Auth.js:scopeCustomers_`:
   * - `tat_ca` (và system actor): mọi khách;
   * - `khach_hang`: chỉ khách gắn với tài khoản;
   * - `khong` (nhà cung cấp): không khách nào;
   * - còn lại: khách có NV phụ trách, trưởng nhóm hoặc NV pháp lý nằm trong `usersInScope`.
   */
  customerCondition(actor: Actor, cols: CustomerColumns): SQL {
    if (actor.kind === 'system' || actor.phamVi === 'tat_ca') return sql`true`;
    if (actor.phamVi === 'khach_hang') {
      return actor.khachHangId ? sql`${cols.id} = ${actor.khachHangId}::uuid` : sql`false`;
    }
    if (actor.phamVi === 'khong') return sql`false`;
    const sub = this.usersInScope(actor);
    return sql`(${cols.nvPhuTrach} in (${sub}) or ${cols.truongNhom} in (${sub}) or ${cols.nvPhapLy} in (${sub}))`;
  }

  /** Cho lệnh ghi: khách đích phải trong phạm vi (`Auth.js:assertCustomer_`; bản cũ quên ở `Sales.js:don_refund_`). */
  async assertCustomer(
    actor: Actor,
    table: PgTable,
    cols: CustomerColumns,
    customerId: string,
    tx: DbOrTx = this.db,
  ): Promise<void> {
    const rows = await tx
      .select({ one: sql<number>`1` })
      .from(table)
      .where(and(eq(cols.id, customerId), this.customerCondition(actor, cols)))
      .limit(1);
    if (rows.length === 0) {
      throw new ProblemError(403, 'out_of_scope', 'Bạn không có quyền với khách hàng này.');
    }
  }

  /**
   * Danh bạ người dùng (`TABLE_ACL.NguoiDung.scope = 'nd'`): nhân viên xem được mọi người,
   * khách chỉ thấy chính mình, nhà cung cấp không thấy ai (`scopeFilter_` trả rỗng).
   */
  directoryCondition(actor: Actor): SQL {
    if (actor.kind === 'system' || actor.actorType === 'staff') return sql`true`;
    if (actor.actorType === 'customer') return sql`${users.id} = ${actor.id}::uuid`;
    return sql`false`;
  }
}
