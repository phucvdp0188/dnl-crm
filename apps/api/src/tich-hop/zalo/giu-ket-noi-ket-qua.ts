/** Z53, Z54: ghi mốc sau khi tin giữ kết nối gửi được. */
import { sau_khi_gui_giu_ket_noi } from '@dnl/domain';
import { and, eq, isNull } from 'drizzle-orm';
import type { DbOrTx } from '../../db/client.js';
import { khachHang, lienHe } from '../../db/schema/index.js';
import { docCauHinhGui } from '../gui-khach/cau-hinh.js';
import type { KetQuaTin, TinRow } from '../hang-doi/doi-tuong.js';

export async function sauGiuKetNoi(
  tx: DbOrTx,
  tin: TinRow,
  kq: KetQuaTin,
  lienKetCu: boolean,
): Promise<void> {
  if (kq.trangThai !== 'da_gui') return;
  const luc = tin.lanCuoi ?? new Date();
  if (lienKetCu) {
    await tx
      .update(khachHang)
      .set({ zaloNhacGiuLuc: luc })
      .where(eq(khachHang.id, tin.doiTuongId!));
    return;
  }
  const daGui = (tin.noiDung as { da_gui?: number } | null)?.da_gui ?? 0;
  const sau = sau_khi_gui_giu_ket_noi(daGui, luc, (await docCauHinhGui(tx)).uu_tien_sau);
  // Một Zalo có thể là nhiều người liên hệ: ghi cho mọi dòng cùng uid, như khi khách nhắn lại.
  await tx
    .update(lienHe)
    .set({
      zaloNhacLuc: sau.nhac_luc,
      zaloKhongPh: sau.khong_ph,
      zaloUuTienEmail: sau.uu_tien_email,
    })
    .where(and(eq(lienHe.zaloUid, tin.den), isNull(lienHe.deletedAt)));
}
