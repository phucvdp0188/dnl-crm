/**
 * Bộ lọc của Tổng quan (`Business.js:dash_loc_`): nhân viên, mảng, trạng thái khách, kỳ.
 * Phạm vi dữ liệu luôn do `ScopeService` quyết định; bộ lọc chỉ thu hẹp thêm.
 */
import { khoang_ky, KY_TONG_QUAN, ngay_viet_nam, type KhoangKy, type MangRieng } from '@dnl/domain';
import { sql, type SQL } from 'drizzle-orm';
import { z } from 'zod';
import type { UserActor } from '../auth/actor.js';
import { KH_COLS, mangCuaActor, outOfScope } from '../common/chung.js';
import { chiNhanVien } from '../common/du-lieu.js';
import { KHACH_TT, trangThaiKhachSql, type KhachTt } from '../common/khach-tt.js';
import type { Db } from '../db/client.js';
import type { ScopeService } from '../scope/scope.service.js';

const NGAY = z.iso.date();

export const OverviewQuery = z.object({
  /** Chỉ quản lý (phạm vi cây hoặc tất cả); nhân viên luôn là "của tôi". */
  nv: z.uuid().optional(),
  mang: z.enum(['ke_toan', 'phap_ly']).optional(),
  khach_tt: z.enum(KHACH_TT).default('dang_hop_tac'),
  ky: z.enum(KY_TONG_QUAN).default('m0'),
  tu: NGAY.optional(),
  den: NGAY.optional(),
});
export type OverviewQueryT = z.infer<typeof OverviewQuery>;

export interface BoiCanh {
  actor: UserActor;
  homNay: string;
  /** Người được xem (`nv` đã kiểm phạm vi, hoặc chính mình với nhân viên); null = cả phạm vi. */
  who: string | null;
  /** Mảng người gọi bị giới hạn (null với Admin). */
  mangActor: MangRieng | null;
  /** Mảng chọn thêm ở bộ lọc. */
  mang: MangRieng | null;
  khachTt: KhachTt;
  khoang: KhoangKy;
  /** id khách trong phạm vi + thuộc `who` + đúng trạng thái. */
  khTinh: SQL;
  /** id khách trong phạm vi + đúng trạng thái, không xét `who`. */
  khTrangThai: SQL;
}

/** Truy vấn con id khách: phạm vi, người phụ trách (nếu có), trạng thái (nếu có). */
export function khachConDe(
  scope: ScopeService,
  actor: UserActor,
  who: string | null,
  khachTt: KhachTt | null,
): SQL {
  const nv = who
    ? sql` and (crm.khach_hang.nv_phu_trach = ${who}::uuid or crm.khach_hang.nv_phap_ly = ${who}::uuid)`
    : sql``;
  const tt = khachTt ? trangThaiKhachSql(khachTt) : undefined;
  return sql`(select crm.khach_hang.id from crm.khach_hang
    where crm.khach_hang.deleted_at is null and ${scope.customerCondition(actor, KH_COLS)}${nv}${
      tt ? sql` and ${tt}` : sql``
    })`;
}

export async function dungBoiCanh(
  scope: ScopeService,
  db: Db,
  actor: UserActor,
  q: OverviewQueryT,
  homNay = ngay_viet_nam(),
): Promise<BoiCanh> {
  chiNhanVien(actor);
  let who: string | null = null;
  if (actor.phamVi === 'ban_than') {
    who = actor.id;
  } else if (q.nv) {
    const trongPhamVi = await scope.userIdsInScope(actor, db);
    if (!trongPhamVi.includes(q.nv)) {
      throw outOfScope('Nhân viên này không thuộc phạm vi của bạn.');
    }
    who = q.nv;
  }
  return {
    actor,
    homNay,
    who,
    mangActor: mangCuaActor(actor),
    mang: q.mang ?? null,
    khachTt: q.khach_tt,
    khoang: khoang_ky(q.ky, homNay, q.tu, q.den),
    khTinh: khachConDe(scope, actor, who, q.khach_tt),
    khTrangThai: khachConDe(scope, actor, null, q.khach_tt),
  };
}
