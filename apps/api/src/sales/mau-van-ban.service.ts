/**
 * Mẫu văn bản (`CH_MauVanBan`, S55). Mọi nhân viên có `HD_XEM` xem; chỉ `CAIDAT` ghi
 * (`Docs.js:docTpl_save_` kiểm `CAIDAT`). Nội dung kiểm bằng `@dnl/domain` `bao_dam_mau_hop_le`.
 */
import { bao_dam_mau_hop_le, ENUM_NGHIEP_VU, kiem_mau, LoiNghiepVu } from '@dnl/domain';
import { Inject, Injectable } from '@nestjs/common';
import { and, asc, eq, ilike, isNull, ne, or, sql } from 'drizzle-orm';
import { z } from 'zod';
import { AuditService, type RequestContext } from '../audit/audit.service.js';
import type { UserActor } from '../auth/actor.js';
import { invalid, like, maEnum, notFound, text } from '../common/chung.js';
import { nextCode } from '../common/code-sequence.js';
import { chiNhanVien } from '../common/du-lieu.js';

import { versionConflict } from '../common/version.js';
import { DB, type Db, type DbOrTx } from '../db/client.js';
import { mauVanBan } from '../db/schema/index.js';

const E = ENUM_NGHIEP_VU;
const LOAI_VB = E.LOAI_VB.ma as [string, ...string[]];

export const TemplateCreateBody = z.strictObject({
  ten_mau: z.string().trim().min(1).max(200),
  loai_vb: z.enum(LOAI_VB),
  ap_dung: text(300),
  mac_dinh: z.boolean().optional(),
  kich_hoat: z.boolean().optional(),
  noi_dung: z.string().min(1).max(45_000),
});
export const TemplatePatchBody = z.strictObject({
  ten_mau: z.string().trim().min(1).max(200).optional(),
  loai_vb: maEnum(LOAI_VB).optional(),
  ap_dung: text(300),
  mac_dinh: z.boolean().optional(),
  kich_hoat: z.boolean().optional(),
  noi_dung: z.string().min(1).max(45_000).optional(),
});
export const TemplateCheckBody = z.strictObject({ noi_dung: z.string().max(60_000) });
export const TemplateQuery = z.object({
  q: z.string().trim().max(100).optional(),
  loai_vb: z.enum(LOAI_VB).optional(),
  /** Mặc định chỉ mẫu đang bật. */
  tat_ca: z.enum(['true', 'false']).optional(),
});

type Mau = typeof mauVanBan.$inferSelect;

export const viewMau = (m: Mau, kem_noi_dung = true) => {
  const kq = kem_noi_dung ? kiem_mau(m.noiDung) : null;
  return {
    id: m.id,
    code: m.code,
    version: m.version,
    ten_mau: m.tenMau,
    loai_vb: m.loaiVb,
    ap_dung: m.apDung,
    mac_dinh: m.macDinh,
    kich_hoat: m.kichHoat,
    ma_goc: m.maGoc,
    cap_nhat: m.capNhat,
    ...(kq ? { noi_dung: m.noiDung, bien: kq.bien, canh_bao: kq.canh_bao } : {}),
  };
};

@Injectable()
export class MauVanBanService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly audit: AuditService,
  ) {}

  async list(actor: UserActor, query: z.infer<typeof TemplateQuery>) {
    chiNhanVien(actor);
    const q = query.q ? like(query.q) : undefined;
    const rows = await this.db
      .select()
      .from(mauVanBan)
      .where(
        and(
          isNull(mauVanBan.deletedAt),
          query.tat_ca === 'true' ? undefined : eq(mauVanBan.kichHoat, true),
          query.loai_vb ? eq(mauVanBan.loaiVb, query.loai_vb) : undefined,
          q ? or(ilike(mauVanBan.tenMau, q), ilike(mauVanBan.code, q)) : undefined,
        ),
      )
      .orderBy(asc(mauVanBan.loaiVb), asc(mauVanBan.code));
    return { rows: rows.map((m) => viewMau(m, false)) };
  }

  async tim(tx: DbOrTx, id: string, lock = false): Promise<Mau> {
    const query = tx
      .select()
      .from(mauVanBan)
      .where(and(eq(mauVanBan.id, id), isNull(mauVanBan.deletedAt)));
    const [row] = await (lock ? query.for('update') : query);
    if (!row) throw notFound('Không tìm thấy mẫu văn bản.');
    return row;
  }

  async get(actor: UserActor, id: string) {
    chiNhanVien(actor);
    return viewMau(await this.tim(this.db, id));
  }

  /** Kiểm trước khi lưu, không ghi gì. */
  check(body: z.infer<typeof TemplateCheckBody>) {
    return kiem_mau(body.noi_dung);
  }

  private kiem(noiDung: string) {
    try {
      bao_dam_mau_hop_le(noiDung);
    } catch (e) {
      if (e instanceof LoiNghiepVu) throw invalid(e.message);
      throw e;
    }
  }

  /** Mỗi loại văn bản (và mỗi nhóm áp dụng) chỉ một mẫu mặc định (`docTpl_save_`). */
  private async giuMotMacDinh(tx: DbOrTx, m: Mau) {
    if (!m.macDinh) return;
    await tx
      .update(mauVanBan)
      .set({ macDinh: false, updatedAt: new Date() })
      .where(
        and(
          isNull(mauVanBan.deletedAt),
          ne(mauVanBan.id, m.id),
          eq(mauVanBan.loaiVb, m.loaiVb),
          eq(mauVanBan.macDinh, true),
          sql`coalesce(${mauVanBan.apDung}, '') = coalesce(${m.apDung}, '')`,
        ),
      );
  }

  async create(
    tx: DbOrTx,
    actor: UserActor,
    input: z.infer<typeof TemplateCreateBody>,
    ctx: RequestContext,
  ) {
    chiNhanVien(actor);
    this.kiem(input.noi_dung);
    const [row] = await tx
      .insert(mauVanBan)
      .values({
        code: await nextCode(tx, 'sales.mau_van_ban'),
        tenMau: input.ten_mau,
        loaiVb: input.loai_vb,
        apDung: input.ap_dung ?? null,
        macDinh: input.mac_dinh ?? false,
        kichHoat: input.kich_hoat ?? true,
        noiDung: input.noi_dung,
        capNhat: new Date().toISOString(),
        createdBy: actor.id,
        updatedBy: actor.id,
      })
      .returning();
    await this.giuMotMacDinh(tx, row!);
    await this.audit.record(
      {
        actor,
        action: 'mau_van_ban.tao',
        entity: 'sales.mau_van_ban',
        entityId: row!.id,
        // Không ghi cả nội dung mẫu vào nhật ký.
        after: { ...row, noiDung: `[${row!.noiDung.length} ký tự]` },
        ctx,
      },
      tx,
    );
    return viewMau(row!);
  }

  async update(
    actor: UserActor,
    id: string,
    version: number,
    input: z.infer<typeof TemplatePatchBody>,
    ctx: RequestContext,
  ) {
    chiNhanVien(actor);
    return this.db.transaction(async (tx) => {
      const cur = await this.tim(tx, id, true);
      if (cur.version !== version) throw versionConflict();
      if (input.noi_dung !== undefined) this.kiem(input.noi_dung);
      if (input.loai_vb === null) throw invalid('Chọn loại văn bản.');
      const [row] = await tx
        .update(mauVanBan)
        .set({
          ...(input.ten_mau !== undefined ? { tenMau: input.ten_mau } : {}),
          ...(input.loai_vb ? { loaiVb: input.loai_vb } : {}),
          ...(input.ap_dung !== undefined ? { apDung: input.ap_dung } : {}),
          ...(input.mac_dinh !== undefined ? { macDinh: input.mac_dinh } : {}),
          ...(input.kich_hoat !== undefined ? { kichHoat: input.kich_hoat } : {}),
          ...(input.noi_dung !== undefined ? { noiDung: input.noi_dung } : {}),
          capNhat: new Date().toISOString(),
          version: cur.version + 1,
          updatedAt: new Date(),
          updatedBy: actor.id,
        })
        .where(eq(mauVanBan.id, id))
        .returning();
      await this.giuMotMacDinh(tx, row!);
      const gon = (m: Mau) => ({ ...m, noiDung: `[${m.noiDung.length} ký tự]` });
      await this.audit.record(
        {
          actor,
          action: 'mau_van_ban.sua',
          entity: 'sales.mau_van_ban',
          entityId: id,
          before: gon(cur),
          after: gon(row!),
          ctx,
        },
        tx,
      );
      return viewMau(row!);
    });
  }

  /** Xóa mềm: văn bản đã sinh có bản chụp nội dung nên không ảnh hưởng. */
  async remove(actor: UserActor, id: string, version: number, ctx: RequestContext) {
    chiNhanVien(actor);
    await this.db.transaction(async (tx) => {
      const cur = await this.tim(tx, id, true);
      if (cur.version !== version) throw versionConflict();
      await tx
        .update(mauVanBan)
        .set({
          deletedAt: new Date(),
          macDinh: false,
          version: cur.version + 1,
          updatedAt: new Date(),
          updatedBy: actor.id,
        })
        .where(eq(mauVanBan.id, id));
      await this.audit.record(
        {
          actor,
          action: 'mau_van_ban.xoa',
          entity: 'sales.mau_van_ban',
          entityId: id,
          ctx,
        },
        tx,
      );
    });
  }
}
