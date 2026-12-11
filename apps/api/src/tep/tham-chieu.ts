/** Kiểm `tep:<id>` đặt vào trường link của một bản ghi: file đã tải xong và thuộc đúng bản ghi đó. */
import { id_tep_trong, LoiNghiepVu, type LoaiTep } from '@dnl/domain';
import { and, eq, inArray } from 'drizzle-orm';
import type { DbOrTx } from '../db/client.js';
import { tepTin } from '../db/schema/index.js';

export async function kiemThamChieuTep(
  tx: DbOrTx,
  loai: LoaiTep,
  /** null: bản ghi chưa tạo hoặc trường không nhận file tải lên. */
  doiTuongId: string | null,
  gia_tri: readonly (string | null | undefined)[],
): Promise<void> {
  const ids = id_tep_trong(gia_tri);
  if (!ids.length) return;
  const co = doiTuongId
    ? await tx
        .select({ id: tepTin.id })
        .from(tepTin)
        .where(
          and(
            inArray(tepTin.id, ids),
            eq(tepTin.loai, loai),
            eq(tepTin.doiTuongId, doiTuongId),
            eq(tepTin.trangThai, 'san_sang'),
          ),
        )
    : [];
  if (co.length !== ids.length) {
    throw new LoiNghiepVu(
      'tep_khong_hop_le',
      'File đính kèm chưa tải xong hoặc không thuộc bản ghi này.',
    );
  }
}
