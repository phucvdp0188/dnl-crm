/** Người liên hệ của một khách ở dạng `@dnl/domain` `kenh-gui.ts` cần (Z30). Đọc thuần, dùng chung mọi nơi gửi. */
import { gom_nguoi_lien_he, type GanLienHe, type HoSoLienHe, type NguoiNhanTin } from '@dnl/domain';
import { and, asc, eq, isNull } from 'drizzle-orm';
import type { DbOrTx } from '../../db/client.js';
import { khachHang, khLienHe, lienHe } from '../../db/schema/index.js';

export type LienHeRow = typeof lienHe.$inferSelect;

export interface LienHeCuaKhach {
  khach: typeof khachHang.$inferSelect;
  nguoi: NguoiNhanTin[];
  /** Dòng `crm.lien_he` theo id, cho phần không có trong `NguoiNhanTin`. */
  dong: Map<string, LienHeRow>;
}

export const hoSoLienHe = (l: LienHeRow): HoSoLienHe => ({
  id: l.id,
  ho_ten: l.hoTen ?? '',
  chuc_danh: l.chucDanh,
  email: l.email,
  sdt: l.sdt,
  zalo_uid: l.zaloUid,
  zalo_tuong_tac_cuoi: l.zaloTuongTacCuoi,
  zalo_uu_tien_email: l.zaloUuTienEmail ?? false,
});

export async function docNguoiLienHe(tx: DbOrTx, khachId: string): Promise<LienHeCuaKhach | null> {
  const [kh] = await tx.select().from(khachHang).where(eq(khachHang.id, khachId));
  if (!kh) return null;
  const gan = await tx
    .select({ r: khLienHe, lh: lienHe })
    .from(khLienHe)
    .innerJoin(lienHe, eq(lienHe.id, khLienHe.lienHeId))
    .where(
      and(eq(khLienHe.khachHangId, khachId), isNull(khLienHe.deletedAt), isNull(lienHe.deletedAt)),
    )
    .orderBy(asc(khLienHe.code));
  const [chinh] = kh.lienHeId
    ? await tx
        .select()
        .from(lienHe)
        .where(and(eq(lienHe.id, kh.lienHeId), isNull(lienHe.deletedAt)))
    : [];
  const dong = new Map<string, LienHeRow>();
  const hoSo = (l: LienHeRow): HoSoLienHe => {
    dong.set(l.id, l);
    return hoSoLienHe(l);
  };
  const nguoi = gom_nguoi_lien_he(
    gan.map(({ r, lh }): GanLienHe => ({
      nguoi: hoSo(lh),
      vai_tro: r.vaiTro,
      kenh_tin: r.kenhTin,
      loai_tin: r.loaiTin,
      nhan_thong_bao: r.nhanTb,
    })),
    chinh ? hoSo(chinh) : null,
  );
  return { khach: kh, nguoi, dong };
}
