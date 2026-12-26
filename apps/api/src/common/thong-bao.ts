/** Tạo thông báo trong app, viết lại `Workflow.js:tb_push_` (không gửi email, không gửi Zalo). */
import { and, eq, inArray, isNull } from 'drizzle-orm';
import type { DbOrTx } from '../db/client.js';
import { roles, thongBao, users } from '../db/schema/index.js';
import { nextCode } from './code-sequence.js';

export interface ThongBaoMoi {
  /** Người nhận; null, trùng, người gửi và người không còn hoạt động bị bỏ. */
  den: readonly (string | null | undefined)[];
  nguoiGui: string | null;
  loai:
    'bg' | 'hd' | 'ch' | 'da' | 'cv' | 'buoc' | 'cn' | 'bc' | 'nhac' | 'td' | 'dx' | 'kpi' | 'ks';
  tieuDe: string;
  noiDung?: string | null;
  link?: string | null;
  /** Cùng người nhận và cùng khóa thì chỉ tạo một lần. */
  khoaTrung?: string;
}

export async function guiThongBao(tx: DbOrTx, tb: ThongBaoMoi): Promise<number> {
  const ids = [...new Set(tb.den.filter((x): x is string => !!x && x !== tb.nguoiGui))];
  if (!ids.length) return 0;
  const nhan = await tx
    .select({ id: users.id })
    .from(users)
    .innerJoin(roles, eq(roles.id, users.roleId))
    .where(
      and(
        inArray(users.id, ids),
        isNull(users.deletedAt),
        eq(users.status, 'hoat_dong'),
        eq(roles.actorType, 'staff'),
      ),
    )
    .orderBy(users.id);
  let n = 0;
  for (const u of nhan) {
    const rows = await tx
      .insert(thongBao)
      .values({
        code: await nextCode(tx, 'sys.thong_bao'),
        userId: u.id,
        loai: tb.loai,
        tieuDe: tb.tieuDe.slice(0, 200),
        noiDung: tb.noiDung?.slice(0, 500) ?? null,
        link: tb.link ?? null,
        nguoiGui: tb.nguoiGui,
        khoaTrung: tb.khoaTrung ?? null,
      })
      .onConflictDoNothing({ target: [thongBao.userId, thongBao.khoaTrung] })
      .returning({ id: thongBao.id });
    n += rows.length;
  }
  return n;
}
