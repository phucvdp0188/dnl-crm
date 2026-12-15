/**
 * Hạn mức email trong ngày (giờ Việt Nam), đếm theo người nhận từ `sys.tin_di` (thay bộ đếm Redis của lát a).
 * Tính mọi dòng **đã thử gửi** (`dang_gui`, `da_gui`, `khong_ro`, `loi`), kể cả gửi lỗi, để không bao giờ vượt
 * hạn mức của nhà cung cấp. Đọc và quyết định trong cùng transaction, dưới `khoaHanMuc`.
 */
import { cong_ngay, ngay_viet_nam } from '@dnl/domain';
import { and, eq, gte, inArray, lt, sql } from 'drizzle-orm';
import { khoaGhi } from '../../common/chung.js';
import { caiDatChu } from '../../common/du-lieu.js';
import type { DbOrTx } from '../../db/client.js';
import { tinDi } from '../../db/schema/index.js';

/** Mọi nơi so hạn mức rồi ghi đều giữ khóa này đến hết transaction. */
export const khoaHanMuc = (tx: DbOrTx) => khoaGhi(tx, 'tin_di.han_muc');

/** Dự trữ dành cho tin của khách: tin `noi_bo` chỉ gửi khi còn lại nhiều hơn số này (E2). */
export async function emailDuTru(tx: DbOrTx): Promise<number> {
  const n = Number(await caiDatChu(tx, 'EmailDuTru', '30'));
  return Number.isInteger(n) && n >= 0 ? n : 30;
}

const dauNgay = (ngay: string) => new Date(`${ngay}T00:00:00+07:00`);

/** 00:05 ngày mai: lúc tin hết hạn mức được xét lại. */
export const dauNgayMai = (luc: Date): Date =>
  new Date(`${cong_ngay(ngay_viet_nam(luc), 1)}T00:05:00+07:00`);

const tongLuot = { so: sql<number>`coalesce(sum(${tinDi.soNguoiNhan}), 0)::int` };

export async function daDungHomNay(tx: DbOrTx, luc: Date): Promise<number> {
  const [r] = await tx
    .select(tongLuot)
    .from(tinDi)
    .where(
      and(
        eq(tinDi.kenh, 'email'),
        inArray(tinDi.trangThai, ['dang_gui', 'da_gui', 'khong_ro', 'loi']),
        gte(tinDi.lanCuoi, dauNgay(ngay_viet_nam(luc))),
      ),
    );
  return r!.so;
}

/** Lượt còn xếp thêm được hôm nay: trừ cả tin đã xếp đang chờ gửi trong ngày. null = không giới hạn. */
export async function conLaiDeXep(
  tx: DbOrTx,
  gioiHan: number | null,
  luc: Date = new Date(),
): Promise<number | null> {
  if (gioiHan === null) return null;
  const [cho] = await tx
    .select(tongLuot)
    .from(tinDi)
    .where(
      and(
        eq(tinDi.kenh, 'email'),
        eq(tinDi.trangThai, 'cho'),
        lt(tinDi.guiSau, dauNgay(cong_ngay(ngay_viet_nam(luc), 1))),
      ),
    );
  return Math.max(0, gioiHan - (await daDungHomNay(tx, luc)) - cho!.so);
}
