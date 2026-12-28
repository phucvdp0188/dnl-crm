/** Dữ kiện khách cho bộ lọc và kiểm lại người nhận của chiến dịch ZNS (`zns_targets_`, `loc_nguoi_nhan_zns`). */
import { ngay_viet_nam, type KhachZns, type LienHeZns } from '@dnl/domain';
import { and, eq, gt, inArray, isNotNull, isNull, lt, max, sql, type SQL } from 'drizzle-orm';
import type { DbOrTx } from '../../db/client.js';
import { congNo, khachHang, khLienHe, lienHe, znsGui } from '../../db/schema/index.js';
import { docKhachPhucVu } from '../../tong-quan/du-lieu-khach.js';

export type KhachZnsDayDu = KhachZns & { code: string; ten: string; ten_lien_he: string };

export async function napKhachZns(
  tx: DbOrTx,
  opt: { ids?: readonly string[]; now: Date },
): Promise<KhachZnsDayDu[]> {
  if (opt.ids && !opt.ids.length) return [];
  const loc: SQL = opt.ids
    ? and(isNull(khachHang.deletedAt), inArray(khachHang.id, [...opt.ids]))!
    : isNull(khachHang.deletedAt);
  const homNay = ngay_viet_nam(opt.now);
  const khach = await tx.select().from(khachHang).where(loc).orderBy(khachHang.code);
  if (!khach.length) return [];
  const ids = khach.map((k) => k.id);
  const gan = await tx
    .select({ khach: khLienHe.khachHangId, lh: lienHe })
    .from(khLienHe)
    .innerJoin(lienHe, eq(lienHe.id, khLienHe.lienHeId))
    .where(
      and(inArray(khLienHe.khachHangId, ids), isNull(khLienHe.deletedAt), isNull(lienHe.deletedAt)),
    )
    .orderBy(khLienHe.code);
  const idChinh = khach.map((k) => k.lienHeId).filter((x): x is string => !!x);
  const chinh = idChinh.length
    ? await tx
        .select()
        .from(lienHe)
        .where(and(inArray(lienHe.id, idChinh), isNull(lienHe.deletedAt)))
    : [];
  const theoId = new Map(chinh.map((l) => [l.id, l]));
  const noQuaHan = new Set(
    (
      await tx
        .selectDistinct({ khach: congNo.khachHangId })
        .from(congNo)
        .where(
          and(
            isNull(congNo.deletedAt),
            gt(congNo.conLai, '0'),
            isNotNull(congNo.hanTt),
            lt(congNo.hanTt, homNay),
            inArray(congNo.khachHangId, ids),
          ),
        )
    ).map((r) => r.khach),
  );
  const nhan = new Map(
    (
      await tx
        .select({ khach: znsGui.khachHangId, luc: max(znsGui.luc) })
        .from(znsGui)
        .where(
          and(
            isNull(znsGui.deletedAt),
            eq(znsGui.nguon, 'chien_dich'),
            eq(znsGui.trangThai, 'thanh_cong'),
            inArray(znsGui.khachHangId, ids),
          ),
        )
        .groupBy(znsGui.khachHangId)
    ).map((r) => [r.khach, r.luc]),
  );
  const keToan = new Set(
    (await docKhachPhucVu(tx, sql`${loc}`, homNay))
      .filter((k) => k.facts.ke_toan_dang)
      .map((k) => k.code),
  );

  return khach.map((k) => {
    const nguoi = new Map<string, typeof lienHe.$inferSelect>();
    const c = k.lienHeId ? theoId.get(k.lienHeId) : undefined;
    if (c) nguoi.set(c.id, c);
    for (const g of gan) if (g.khach === k.id && !nguoi.has(g.lh.id)) nguoi.set(g.lh.id, g.lh);
    const ds = [...nguoi.values()];
    const lien_he: LienHeZns[] = ds.map((l) => ({
      sdt: l.sdt,
      la_chinh: l.id === k.lienHeId,
      zalo_uid: l.zaloUid,
      zalo_tuong_tac_cuoi: l.zaloTuongTacCuoi,
    }));
    return {
      id: k.id,
      code: k.code,
      ten: k.tenDn ?? '',
      ten_lien_he: (c ?? ds[0])?.hoTen ?? '',
      trang_thai: k.trangThai ?? '',
      loai_kh: k.loaiKh,
      nv_id: k.nvPhuTrach,
      mst: k.mst,
      sdt: k.sdt,
      co_dich_vu_ke_toan: keToan.has(k.code),
      tu_choi: k.znsTuChoi,
      nhan_chien_dich_luc: nhan.get(k.id) ?? null,
      no_qua_han: noQuaHan.has(k.id),
      lien_he,
    };
  });
}
