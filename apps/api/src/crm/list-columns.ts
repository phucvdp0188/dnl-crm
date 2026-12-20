/** Cột thêm của danh sách khách: dịch vụ đang dùng và công nợ còn lại, có lọc mảng như hồ sơ. */
import { thuoc_mang } from '@dnl/domain';
import { and, eq, inArray, isNull, sql } from 'drizzle-orm';
import type { UserActor } from '../auth/actor.js';
import { danhMucDichVu, mangCuaActor } from '../common/chung.js';
import type { DbOrTx } from '../db/client.js';
import { congNo, noBaoHiem, noThue, khDichVu } from '../db/schema/index.js';
import { mangCongNo } from '../scope/mang-sql.js';

export async function dichVuDangDung(
  tx: DbOrTx,
  actor: UserActor,
  khachHangIds: string[],
): Promise<Map<string, string[]>> {
  const out = new Map<string, string[]>();
  if (!khachHangIds.length) return out;
  const rows = await tx
    .select({ kh: khDichVu.khachHangId, maDv: khDichVu.maDv })
    .from(khDichVu)
    .where(
      and(
        inArray(khDichVu.khachHangId, khachHangIds),
        eq(khDichVu.trangThai, 'dang_dung'),
        isNull(khDichVu.deletedAt),
      ),
    )
    .orderBy(khDichVu.code);
  const mang = mangCuaActor(actor);
  const dm = await danhMucDichVu(
    tx,
    rows.map((r) => r.maDv),
  );
  for (const r of rows) {
    if (!thuoc_mang(mang, 'NhomDV', dm.get(r.maDv)?.nhom ?? null)) continue;
    const ds = out.get(r.kh) ?? [];
    if (!ds.includes(r.maDv)) out.set(r.kh, [...ds, r.maDv]);
  }
  return out;
}

export async function congNoConLai(
  tx: DbOrTx,
  actor: UserActor,
  khachHangIds: string[],
): Promise<Map<string, number>> {
  if (!khachHangIds.length) return new Map();
  const rows = await tx
    .select({ kh: congNo.khachHangId, tong: sql<string>`coalesce(sum(${congNo.conLai}), 0)` })
    .from(congNo)
    .where(
      and(
        inArray(congNo.khachHangId, khachHangIds),
        isNull(congNo.deletedAt),
        mangCongNo(mangCuaActor(actor)),
      ),
    )
    .groupBy(congNo.khachHangId);
  return new Map(rows.map((r) => [r.kh!, Number(r.tong)]));
}

/** Tổng nợ thuế hoặc nợ BHXH/KPCĐ còn lại theo khách (chỉ cộng dòng còn dương). */
export async function noCoQuanConLai(
  tx: DbOrTx,
  bang: typeof noThue | typeof noBaoHiem,
  khachHangIds: string[],
): Promise<Map<string, number>> {
  if (!khachHangIds.length) return new Map();
  const rows = await tx
    .select({
      kh: bang.khachHangId,
      tong: sql<string>`coalesce(sum(greatest(${bang.conNo}, 0)), 0)`,
    })
    .from(bang)
    .where(and(inArray(bang.khachHangId, khachHangIds), isNull(bang.deletedAt)))
    .groupBy(bang.khachHangId);
  return new Map(rows.map((r) => [r.kh!, Number(r.tong)]));
}
