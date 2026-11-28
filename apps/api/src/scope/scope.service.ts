import { Inject, Injectable } from '@nestjs/common';
import { and, eq, sql, type SQL } from 'drizzle-orm';
import type { AnyPgColumn, PgTable } from 'drizzle-orm/pg-core';
import { ProblemError } from '../common/problem.js';
import { DB, type Db, type DbOrTx } from '../db/client.js';
import { khachHang, users } from '../db/schema/index.js';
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
   * Cơ hội trong phạm vi (`TABLE_ACL.CoHoi = 'ch'`, `Auth.js:scopeFilterBase_`): người phụ trách
   * trong cây của mình, hoặc do chính mình tạo. Khách và nhà cung cấp không thấy.
   * Dùng trong truy vấn có `crm.co_hoi` (không đặt bí danh).
   */
  leadCondition(actor: Actor): SQL {
    if (actor.kind === 'system' || actor.phamVi === 'tat_ca') return sql`true`;
    if (actor.actorType !== 'staff') return sql`false`;
    const sub = this.usersInScope(actor);
    return sql`(crm.co_hoi.nguoi_phu_trach in (${sub}) or crm.co_hoi.created_by = ${actor.id}::uuid)`;
  }

  /**
   * Người liên hệ trong phạm vi, viết lại `Leads.js:lh_scopeSet_` (scope `lh`): người chăm sóc
   * trong cây của mình; đầu mối hoặc người liên hệ của khách trong phạm vi; liên hệ của cơ hội
   * mình thấy; liên hệ của dự án mình tham gia. Dùng trong truy vấn có `crm.lien_he`.
   */
  contactCondition(actor: Actor): SQL {
    if (actor.kind === 'system' || actor.phamVi === 'tat_ca') return sql`true`;
    if (actor.actorType !== 'staff') return sql`false`;
    const sub = this.usersInScope(actor);
    const me = sql`${actor.id}::uuid`;
    const kh = this.customerCondition(actor, {
      id: khachHang.id,
      nvPhuTrach: khachHang.nvPhuTrach,
      truongNhom: khachHang.truongNhom,
      nvPhapLy: khachHang.nvPhapLy,
    });
    return sql`(
      crm.lien_he.nguoi_phu_trach in (${sub})
      or exists (select 1 from crm.khach_hang
        where crm.khach_hang.deleted_at is null
          and crm.khach_hang.lien_he_id = crm.lien_he.id and ${kh})
      or exists (select 1 from crm.kh_lien_he r
        join crm.khach_hang on crm.khach_hang.id = r.khach_hang_id
        where r.deleted_at is null and crm.khach_hang.deleted_at is null
          and r.lien_he_id = crm.lien_he.id and ${kh})
      or exists (select 1 from crm.co_hoi c
        where c.deleted_at is null and c.lien_he_id = crm.lien_he.id
          and (c.nguoi_phu_trach in (${sub}) or c.created_by = ${me}))
      or exists (select 1 from ops.du_an d
        left join crm.khach_hang k on k.id = d.khach_hang_id
        left join crm.co_hoi c on c.id = d.co_hoi_id
        where d.deleted_at is null and (d.quan_ly_da = ${me} or ${me} = any(d.thanh_vien))
          and (k.lien_he_id = crm.lien_he.id or c.lien_he_id = crm.lien_he.id))
    )`;
  }

  /**
   * `TABLE_ACL.scope = 'kh'` trên bảng nghiệp vụ: cột `khach_hang_id` trỏ khách trong phạm vi.
   * `col` là tên đầy đủ của cột, ví dụ `sales.hop_dong.khach_hang_id`.
   */
  khachCondition(actor: Actor, col: SQL): SQL {
    if (actor.kind === 'system' || actor.phamVi === 'tat_ca') return sql`true`;
    const kh = this.customerCondition(actor, {
      id: khachHang.id,
      nvPhuTrach: khachHang.nvPhuTrach,
      truongNhom: khachHang.truongNhom,
      nvPhapLy: khachHang.nvPhapLy,
    });
    return sql`${col} in (select crm.khach_hang.id from crm.khach_hang
      where crm.khach_hang.deleted_at is null and ${kh})`;
  }

  /** `scopeFilterBase_` scope `bg`: người lập trong cây của mình, hoặc khách trong phạm vi. */
  quoteCondition(actor: Actor): SQL {
    if (actor.kind === 'system' || actor.phamVi === 'tat_ca') return sql`true`;
    if (actor.actorType !== 'staff') return sql`false`;
    return sql`(sales.bao_gia.nguoi_lap in (${this.usersInScope(actor)})
      or ${this.khachCondition(actor, sql`sales.bao_gia.khach_hang_id`)})`;
  }

  /** Scope `da`: khách trong phạm vi, hoặc mình là quản lý hay thành viên (`da_mySet_`). */
  projectCondition(actor: Actor): SQL {
    if (actor.kind === 'system' || actor.phamVi === 'tat_ca') return sql`true`;
    if (actor.actorType !== 'staff') return sql`false`;
    const me = sql`${actor.id}::uuid`;
    return sql`(ops.du_an.quan_ly_da = ${me} or ${me} = any(ops.du_an.thanh_vien)
      or ${this.khachCondition(actor, sql`ops.du_an.khach_hang_id`)})`;
  }

  /**
   * Scope `cv`: khách trong phạm vi; người thực hiện trong cây của mình; mình giám sát, phối hợp;
   * hoặc việc của dự án mình tham gia.
   */
  taskCondition(actor: Actor): SQL {
    if (actor.kind === 'system' || actor.phamVi === 'tat_ca') return sql`true`;
    if (actor.actorType !== 'staff') return sql`false`;
    const me = sql`${actor.id}::uuid`;
    return sql`(ops.cong_viec.nguoi_thuc_hien in (${this.usersInScope(actor)})
      or ops.cong_viec.nguoi_giam_sat = ${me}
      or ${me} = any(ops.cong_viec.nguoi_phoi_hop)
      or ${this.khachCondition(actor, sql`ops.cong_viec.khach_hang_id`)}
      or exists (select 1 from ops.du_an d
        where d.id = ops.cong_viec.du_an_id and d.deleted_at is null
          and (d.quan_ly_da = ${me} or ${me} = any(d.thanh_vien))))`;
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
