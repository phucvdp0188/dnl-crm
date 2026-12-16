/** Q20: sau 90 ngày chỉ giữ siêu dữ liệu của tin Zalo (sự kiện và trao đổi kênh Zalo); xóa nội dung. */
import { and, eq, isNotNull, lt, or } from 'drizzle-orm';
import type { Db } from '../../db/client.js';
import { traoDoi, zaloSuKien } from '../../db/schema/index.js';

export const GIU_NOI_DUNG_ZALO_NGAY = 90;

export async function xoaNoiDungZalo(db: Db, luc = new Date()): Promise<number> {
  const han = new Date(luc.getTime() - GIU_NOI_DUNG_ZALO_NGAY * 86_400_000);
  const a = await db
    .update(zaloSuKien)
    .set({ noiDung: null, xoaNoiDungLuc: luc })
    .where(and(isNotNull(zaloSuKien.noiDung), lt(zaloSuKien.lucGui, han)))
    .returning({ id: zaloSuKien.id });
  const b = await db
    .update(traoDoi)
    .set({ noiDung: null, xoaNoiDungLuc: luc })
    .where(
      and(
        isNotNull(traoDoi.noiDung),
        // Cả tin nhân viên gửi từ app mà chỉ đi email (có `nhom_tin_id`).
        or(eq(traoDoi.kenh, 'zalo'), isNotNull(traoDoi.nhomTinId)),
        lt(traoDoi.luc, han),
      ),
    )
    .returning({ id: traoDoi.id });
  return a.length + b.length;
}
