/** Đọc cài đặt, ngày lễ và kiểm tra người gọi, dùng chung cho API bán hàng, vận hành và job. */
import { doc_ngay_le, ma_enum } from '@dnl/domain';
import { and, eq, isNull } from 'drizzle-orm';
import type { UserActor } from '../auth/actor.js';
import type { DbOrTx } from '../db/client.js';
import { caiDat, danhMuc } from '../db/schema/index.js';
import { ProblemError } from './problem.js';

/** `Db.js:setting_`: trống hoặc chưa cài thì lấy mặc định. */
export async function caiDatChu(tx: DbOrTx, ten: string, macDinh = ''): Promise<string> {
  const [row] = await tx
    .select({ gt: caiDat.giaTri })
    .from(caiDat)
    .where(and(eq(caiDat.ten, ten), isNull(caiDat.deletedAt)));
  return row?.gt.trim() || macDinh;
}

/** Cài đặt bật/tắt: chỉ bật khi ghi rõ; thiếu hoặc lạ = tắt. */
export async function caiDatBat(tx: DbOrTx, ten: string): Promise<boolean> {
  const v = (await caiDatChu(tx, ten)).toLowerCase();
  return ['true', '1', 'có', 'co', 'bật', 'bat', 'on', 'yes'].includes(v);
}

/** Cài đặt `VAT_MacDinh` (nhãn cũ như "8%") đổi sang mã. */
export async function vatMacDinh(tx: DbOrTx): Promise<string> {
  return ma_enum('VAT', await caiDatChu(tx, 'VAT_MacDinh')) ?? 'vat_8';
}

export async function ngayLe(tx: DbOrTx): Promise<ReadonlySet<string>> {
  const rows = await tx
    .select({ gt: danhMuc.giaTri })
    .from(danhMuc)
    .where(and(eq(danhMuc.nhom, 'NgayLe'), isNull(danhMuc.deletedAt)));
  return doc_ngay_le(rows.map((r) => r.gt));
}

/** Báo giá, hợp đồng, dự án, công việc, thông báo: v1 chỉ cho nhân viên (cổng khách ở P7). */
export function chiNhanVien(actor: UserActor): void {
  if (actor.actorType !== 'staff') {
    throw new ProblemError(403, 'forbidden', 'Chức năng chỉ dành cho nhân viên.');
  }
}
