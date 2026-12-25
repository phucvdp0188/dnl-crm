/**
 * Trạng thái do tiến trình ngoài API ghi (`jobs:daily`, script sao lưu) để màn Sức khỏe đọc. Lưu JSON trong
 * `sys.cai_dat`; chỉ có thời điểm, kết quả và tên bước, không có chuỗi tự do.
 */
import { ghi_sao_luu, type GhiSaoLuu, type KetQuaSaoLuu, type LoaiSaoLuu } from '@dnl/domain';
import { and, eq, isNull, sql } from 'drizzle-orm';
import { z } from 'zod';
import { caiDatChu } from '../common/du-lieu.js';
import type { Db, DbOrTx } from '../db/client.js';
import { caiDat } from '../db/schema/index.js';

const KHOA_JOB = 'JobsHangNgayLanCuoi';
const KHOA_SAO_LUU: Record<LoaiSaoLuu, string> = { db: 'SaoLuuDb', tep: 'SaoLuuTep' };

const SaoLuu = z.object({
  lan_cuoi: z.string(),
  ket_qua: z.enum(['ok', 'loi']),
  thanh_cong_cuoi: z.string().nullable(),
});
const Job = z.object({ lan_cuoi: z.string(), buoc_loi: z.array(z.string()) });

/** Trống hoặc hỏng thì coi như chưa ghi nhận. */
async function doc<T>(tx: DbOrTx, ten: string, schema: z.ZodType<T>): Promise<T | null> {
  try {
    return schema.parse(JSON.parse(await caiDatChu(tx, ten, 'null')));
  } catch {
    return null;
  }
}

async function ghi(tx: DbOrTx, ten: string, gia_tri: object): Promise<void> {
  const giaTri = JSON.stringify(gia_tri);
  const cap_nhat = await tx
    .update(caiDat)
    .set({ giaTri, version: sql`${caiDat.version} + 1`, updatedAt: new Date() })
    .where(and(eq(caiDat.ten, ten), isNull(caiDat.deletedAt)))
    .returning({ id: caiDat.id });
  if (!cap_nhat.length) {
    await tx.insert(caiDat).values({ code: ten, ten, giaTri }).onConflictDoNothing();
  }
}

export const docSaoLuu = (tx: DbOrTx, loai: LoaiSaoLuu): Promise<GhiSaoLuu | null> =>
  doc(tx, KHOA_SAO_LUU[loai], SaoLuu);

export async function ghiSaoLuu(
  db: Db,
  loai: LoaiSaoLuu,
  ket_qua: KetQuaSaoLuu,
  luc = new Date(),
): Promise<void> {
  await db.transaction(async (tx) => {
    await ghi(tx, KHOA_SAO_LUU[loai], ghi_sao_luu(await docSaoLuu(tx, loai), ket_qua, luc));
  });
}

export const docLanChayJob = (tx: DbOrTx) => doc(tx, KHOA_JOB, Job);

/** Tên bước là các trường `*_loi` đang bật của kết quả job. */
export async function ghiLanChayJob(tx: DbOrTx, ket_qua: object, luc = new Date()): Promise<void> {
  const buoc_loi = Object.entries(ket_qua)
    .filter(([k, v]) => k.endsWith('_loi') && !!v)
    .map(([k]) => k.slice(0, -'_loi'.length));
  await ghi(tx, KHOA_JOB, { lan_cuoi: luc.toISOString(), buoc_loi });
}
