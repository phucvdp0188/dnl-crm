/** Dòng cơ hội trả ra API (`Leads.js:ch_view_`). Dùng chung cho cơ hội, liên hệ và khách 360. */
import { la_giai_doan_dong, ngay_viet_nam } from '@dnl/domain';
import { and, desc, eq, isNull, sql, type SQL } from 'drizzle-orm';
import type { DbOrTx } from '../db/client.js';
import { coHoi, khachHang, lienHe } from '../db/schema/index.js';
import { danhMucDichVu, iso, so, tenNguoiDung } from '../common/chung.js';

export async function leadViews(
  tx: DbOrTx,
  where: SQL,
  sapXep: 'hen_tiep' | 'moi_nhat' = 'hen_tiep',
) {
  const moiNhat = [desc(coHoi.createdAt), desc(coHoi.code)];
  const rows = await tx
    .select({ c: coHoi, lh: lienHe, kh: khachHang })
    .from(coHoi)
    .leftJoin(lienHe, eq(lienHe.id, coHoi.lienHeId))
    .leftJoin(khachHang, eq(khachHang.id, coHoi.khachHangId))
    .where(and(isNull(coHoi.deletedAt), where))
    .orderBy(
      ...(sapXep === 'hen_tiep'
        ? [sql`${coHoi.ngayHenTiep} asc nulls last`, desc(coHoi.code)]
        : moiNhat),
    );
  const dv = await danhMucDichVu(
    tx,
    rows.flatMap((r) => r.c.dichVu ?? []),
  );
  const ten = await tenNguoiDung(
    tx,
    rows.map((r) => r.c.nguoiPhuTrach),
  );
  const homNay = ngay_viet_nam();
  return rows.map(({ c, lh, kh }) => ({
    id: c.id,
    code: c.code,
    version: c.version,
    ten_ch: c.tenCh,
    lien_he_id: c.lienHeId,
    ten_lien_he: lh?.hoTen ?? null,
    sdt_lien_he: lh?.sdt ?? null,
    khach_hang_id: c.khachHangId,
    ten_dn: kh ? kh.tenDn : c.tenDnMoi,
    ten_dn_moi: c.tenDnMoi,
    dich_vu: c.dichVu ?? [],
    ten_dich_vu: (c.dichVu ?? []).map((m) => dv.get(m)?.ten ?? m),
    gia_tri_du_kien: so(c.giaTriDuKien),
    giai_doan: c.giaiDoan,
    nguon_khach: c.nguonKhach,
    ngt_code: c.ngtCode,
    nguoi_phu_trach: c.nguoiPhuTrach,
    ten_nguoi_phu_trach: ten(c.nguoiPhuTrach),
    ngay_du_kien_chot: c.ngayDuKienChot,
    ngay_hen_tiep: c.ngayHenTiep,
    ngay_chot: c.ngayChot,
    ly_do_thua: c.lyDoThua,
    don_hang_id: c.donHangId,
    du_an_id: c.duAnId,
    ghi_chu: c.ghiChu,
    qua_hen_tiep: !la_giai_doan_dong(c.giaiDoan) && !!c.ngayHenTiep && c.ngayHenTiep < homNay,
    created_at: iso(c.createdAt),
    updated_at: iso(c.updatedAt),
  }));
}

export type LeadView = Awaited<ReturnType<typeof leadViews>>[number];
