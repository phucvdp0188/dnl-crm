/**
 * Cập nhật cơ hội khi chứng từ liên quan đổi, viết lại phần ghi của `Leads.js:ch_onQuote_`,
 * `ch_quote_`, `ch_link_`. Người gọi quyết định quyền; hàm này khóa dòng cơ hội, ghi thay đổi,
 * một hoạt động và nhật ký.
 */
import type { KetQuaSuKien } from '@dnl/domain';
import { and, eq, isNull } from 'drizzle-orm';
import type { AuditService, RequestContext } from '../audit/audit.service.js';
import type { Actor } from '../auth/actor.js';
import { nextCode } from '../common/code-sequence.js';
import type { DbOrTx } from '../db/client.js';
import { coHoi, coHoiHoatDong } from '../db/schema/index.js';

export type CoHoiDong = typeof coHoi.$inferSelect;

export async function khoaCoHoi(tx: DbOrTx, id: string): Promise<CoHoiDong | undefined> {
  const [row] = await tx
    .select()
    .from(coHoi)
    .where(and(eq(coHoi.id, id), isNull(coHoi.deletedAt)))
    .for('update');
  return row;
}

export async function apDungSuKien(
  tx: DbOrTx,
  audit: AuditService,
  p: {
    cur: CoHoiDong;
    suKien: KetQuaSuKien;
    /** Cột khác cần ghi cùng lúc. */
    them?: Partial<typeof coHoi.$inferInsert>;
    /** null = khách phản hồi qua link công khai. */
    actor: Actor | null;
    ctx: RequestContext;
  },
): Promise<void> {
  const { cur, suKien, actor } = p;
  const userId = actor?.kind === 'user' ? actor.id : null;
  const t = suKien.thay_doi;
  const patch: Partial<typeof coHoi.$inferInsert> = {
    ...(t.giai_doan ? { giaiDoan: t.giai_doan } : {}),
    ...(t.ngay_chot ? { ngayChot: t.ngay_chot } : {}),
    ...(t.ngay_hen_tiep === null ? { ngayHenTiep: null } : {}),
    ...p.them,
  };
  if (Object.keys(patch).length) {
    const [sau] = await tx
      .update(coHoi)
      .set({ ...patch, version: cur.version + 1, updatedAt: new Date(), updatedBy: userId })
      .where(eq(coHoi.id, cur.id))
      .returning();
    await audit.record(
      {
        actor,
        action: 'co_hoi.su_kien',
        entity: 'crm.co_hoi',
        entityId: cur.id,
        before: cur,
        after: sau,
        ctx: p.ctx,
      },
      tx,
    );
  }
  await tx.insert(coHoiHoatDong).values({
    code: await nextCode(tx, 'crm.co_hoi_hoat_dong'),
    coHoiId: cur.id,
    thoiGian: new Date(),
    nguoiThucHien: userId,
    loai: suKien.loai,
    noiDung: suKien.noi_dung,
    createdBy: userId,
    updatedBy: userId,
  });
}
