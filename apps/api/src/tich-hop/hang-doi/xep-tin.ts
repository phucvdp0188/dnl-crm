/**
 * Xếp tin vào `sys.tin_di` (ADR-010 mục 1.1): gọi **trong transaction của nghiệp vụ**, nên rollback thì không có
 * tin, commit thì không mất tin. Không gọi mạng.
 */
import { eq } from 'drizzle-orm';
import { nextCode } from '../../common/code-sequence.js';
import type { DbOrTx } from '../../db/client.js';
import { tinDi } from '../../db/schema/index.js';

export interface NoiDungEmail {
  tieu_de: string;
  text: string;
  html?: string;
  reply_to?: string;
}

export interface TinMoi {
  loai: string;
  den: string;
  /** Số lượt hạn mức, từ `EmailSender.kiemNguoiNhan`. */
  soNguoiNhan: number;
  noiDung: NoiDungEmail;
  uuTien?: 'khach' | 'noi_bo';
  /** Cùng khóa chỉ xếp một lần. */
  khoaTrung?: string;
  nhomId?: string;
  khachHangId?: string | null;
  lienHeId?: string | null;
  userId?: string | null;
  doiTuong?: 'fin.nhac_no' | 'sys.nhom_tin' | 'ops.cong_viec_email_kh';
  doiTuongId?: string;
  guiSau?: Date;
  /** Quá giờ này mà chưa gửi thì bỏ (`het_han`). */
  hetHanLuc?: Date;
  createdBy?: string | null;
}

export async function daXep(tx: DbOrTx, khoaTrung: string): Promise<boolean> {
  const rows = await tx.select({ id: tinDi.id }).from(tinDi).where(eq(tinDi.khoaTrung, khoaTrung));
  return rows.length > 0;
}

/** Trả null khi `khoaTrung` đã có. */
export async function xepTin(
  tx: DbOrTx,
  tin: TinMoi,
): Promise<{ id: string; code: string } | null> {
  const [row] = await tx
    .insert(tinDi)
    .values({ ...tin, kenh: 'email', code: await nextCode(tx, 'sys.tin_di') })
    .onConflictDoNothing({ target: tinDi.khoaTrung })
    .returning({ id: tinDi.id, code: tinDi.code });
  return row ?? null;
}
