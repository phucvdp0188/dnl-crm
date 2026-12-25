/** Bước `canh_bao_sao_luu` của `jobs:daily` (K30, C9): báo Admin trong app khi sao lưu lỗi hoặc quá hạn. */
import { LOAI_SAO_LUU, trang_thai_sao_luu } from '@dnl/domain';
import { and, eq, isNull } from 'drizzle-orm';
import { guiThongBao } from '../common/thong-bao.js';
import type { DbOrTx } from '../db/client.js';
import { roles, users } from '../db/schema/index.js';
import { docSaoLuu } from './trang-thai.js';

const TEN = { db: 'cơ sở dữ liệu', tep: 'tệp đính kèm' } as const;

export async function canhBaoSaoLuu(
  tx: DbOrTx,
  homNay: string,
  bayGio = new Date(),
): Promise<number> {
  const admin = await tx
    .select({ id: users.id })
    .from(users)
    .innerJoin(roles, eq(roles.id, users.roleId))
    .where(and(eq(roles.code, 'AD'), eq(users.status, 'hoat_dong'), isNull(users.deletedAt)));
  let n = 0;
  for (const loai of LOAI_SAO_LUU) {
    const g = await docSaoLuu(tx, loai);
    const tt = trang_thai_sao_luu(g, bayGio);
    if (tt !== 'loi' && tt !== 'qua_han') continue;
    n += await guiThongBao(tx, {
      den: admin.map((u) => u.id),
      nguoiGui: null,
      loai: 'nhac',
      tieuDe:
        tt === 'loi' ? `Sao lưu ${TEN[loai]} bị lỗi` : `Sao lưu ${TEN[loai]} quá hạn hơn 36 giờ`,
      noiDung: 'Xem màn Sức khỏe hệ thống và nhật ký trên máy chủ (runbook mục 9).',
      link: 'system-health',
      khoaTrung: `sao-luu:${loai}:${homNay}`,
    });
  }
  return n;
}
