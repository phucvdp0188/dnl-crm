/**
 * Link công khai (ADR-004 mục 6). Token = HMAC của id dòng `sys.public_link`, khóa suy từ
 * `JWT_ACCESS_SECRET`; DB chỉ lưu SHA-256 của token. Nhờ ký theo id, gửi lại cùng
 * Idempotency-Key dựng lại được link mà không phải lưu token ở đâu.
 */
import { createHash, createHmac, randomUUID } from 'node:crypto';
import { and, eq, isNull } from 'drizzle-orm';
import { ProblemError } from '../common/problem.js';
import type { DbOrTx } from '../db/client.js';
import { publicLink } from '../db/schema/index.js';

export const MUC_DICH_BAO_GIA = 'bao_gia';
export const MUC_DICH_DOI_CHIEU = 'doi_chieu_cong_no';

export function tokenCuaLink(secret: string, id: string): string {
  const khoa = createHmac('sha256', secret).update('dnl:public-link').digest();
  return createHmac('sha256', khoa).update(id).digest('base64url');
}

export const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');

/** Thu hồi mọi link cũ của đối tượng rồi tạo link mới. Trả id để dựng token. */
export async function taoLink(
  tx: DbOrTx,
  secret: string,
  p: { mucDich: string; doiTuongId: string; hetHan: string; nguoiTao: string },
): Promise<string> {
  await tx
    .update(publicLink)
    .set({ thuHoiLuc: new Date() })
    .where(
      and(
        eq(publicLink.mucDich, p.mucDich),
        eq(publicLink.doiTuongId, p.doiTuongId),
        isNull(publicLink.thuHoiLuc),
      ),
    );
  const id = randomUUID();
  await tx.insert(publicLink).values({
    id,
    mucDich: p.mucDich,
    doiTuongId: p.doiTuongId,
    tokenHash: hashToken(tokenCuaLink(secret, id)),
    hetHan: p.hetHan,
    createdBy: p.nguoiTao,
  });
  return id;
}

/** Link còn dùng được. Sai hoặc đã thu hồi: 404; quá hạn: 410. */
export async function moLink(
  tx: DbOrTx,
  mucDich: string,
  token: string,
  homNay: string,
  /** Đối chiếu: link quá hạn vẫn xem được kết quả khi biên bản không còn chờ phản hồi. */
  choPhepHetHan = false,
) {
  const [row] = /^[A-Za-z0-9_-]{43}$/.test(token)
    ? await tx
        .select()
        .from(publicLink)
        .where(and(eq(publicLink.tokenHash, hashToken(token)), eq(publicLink.mucDich, mucDich)))
    : [];
  if (!row || row.thuHoiLuc) {
    throw new ProblemError(404, 'link_khong_hop_le', 'Link không đúng hoặc đã được thay mới.');
  }
  if (!choPhepHetHan && row.hetHan < homNay) {
    throw new ProblemError(410, 'link_het_han', 'Link đã hết hạn. Vui lòng liên hệ công ty.');
  }
  return row;
}
