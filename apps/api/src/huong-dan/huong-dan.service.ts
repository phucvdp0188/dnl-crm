/**
 * Hướng dẫn trong app (menu 35, `Ux.js:help_get_`, `help_list_`, `help_save_`). Đọc: nhân viên, lọc theo vai trò.
 * Sửa: `CAIDAT`. Nội dung mặc định ở `@dnl/domain`; `sys.huong_dan` chỉ giữ bản sửa, mục tự thêm và tin.
 */
import {
  duoc_xem_huong_dan,
  gop_huong_dan,
  MA_MUC_HUONG_DAN,
  ngay_viet_nam,
  TIN_HUONG_DAN_MAC_DINH,
  VAI_TRO_HUONG_DAN,
  type MucDaSua,
  type VaiTroHuongDan,
} from '@dnl/domain';
import { Inject, Injectable } from '@nestjs/common';
import { and, desc, eq, isNull } from 'drizzle-orm';
import { z } from 'zod';
import { AuditService, type RequestContext } from '../audit/audit.service.js';
import { can, type UserActor } from '../auth/actor.js';
import { invalid, khoaGhi, notFound, tenNguoiDung } from '../common/chung.js';
import { chiNhanVien } from '../common/du-lieu.js';
import { ProblemError } from '../common/problem.js';
import { versionConflict } from '../common/version.js';
import { DB, type Db, type DbOrTx } from '../db/client.js';
import { huongDan } from '../db/schema/index.js';

export const HelpTopicBody = z.strictObject({
  tieu_de: z.string().trim().min(1).max(120),
  vai_tro: z.enum(VAI_TRO_HUONG_DAN),
  noi_dung: z.string().max(40_000),
  an: z.boolean().default(false),
});

export const HelpNewsBody = z.strictObject({
  noi_dung: z.string().trim().min(1).max(20_000),
  phien_ban: z.string().trim().max(20).optional(),
});

type Dong = typeof huongDan.$inferSelect;

export function parseMa(ma: string): string {
  if (!MA_MUC_HUONG_DAN.test(ma)) throw invalid('Mã mục chỉ gồm chữ thường, số, "-" và "_".');
  return ma;
}

const tin = (r: Dong) => ({
  id: r.id as string | null,
  phien_ban: r.phienBan ?? '',
  ngay: ngay_viet_nam(r.createdAt).slice(0, 7),
  noi_dung: r.noiDung,
});

@Injectable()
export class HuongDanService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly audit: AuditService,
  ) {}

  private dongMuc(tx: DbOrTx) {
    return tx
      .select()
      .from(huongDan)
      .where(and(eq(huongDan.loai, 'muc'), isNull(huongDan.deletedAt)));
  }

  private async muc(tx: DbOrTx) {
    const rows = await this.dongMuc(tx);
    const dong = new Map(rows.map((r) => [r.ma!, r]));
    const ten = await tenNguoiDung(
      tx,
      rows.map((r) => r.updatedBy),
    );
    const daSua = rows.map((r): MucDaSua => ({
      ma: r.ma!,
      tieu_de: r.tieuDe ?? r.ma!,
      vai_tro: r.vaiTro as VaiTroHuongDan,
      noi_dung: r.noiDung,
      an: r.an,
    }));
    return gop_huong_dan(daSua).map((m) => {
      const r = dong.get(m.ma);
      return {
        ...m,
        version: r?.version ?? null,
        sua_boi: ten(r?.updatedBy ?? null),
        sua_luc: r?.updatedAt.toISOString() ?? null,
      };
    });
  }

  async list(actor: UserActor) {
    chiNhanVien(actor);
    const duocSua = can(actor, 'CAIDAT');
    const muc = (await this.muc(this.db)).filter(
      (m) => (duocSua || !m.an) && duoc_xem_huong_dan(actor.roleCode, m.vai_tro),
    );
    const them = await this.db
      .select()
      .from(huongDan)
      .where(and(eq(huongDan.loai, 'tin'), isNull(huongDan.deletedAt)))
      .orderBy(desc(huongDan.createdAt), desc(huongDan.id));
    return {
      muc,
      tin: [...them.map(tin), ...TIN_HUONG_DAN_MAC_DINH.map((t) => ({ id: null, ...t }))],
      duoc_sua: duocSua,
    };
  }

  async get(actor: UserActor, ma: string) {
    chiNhanVien(actor);
    const m = (await this.muc(this.db)).find((x) => x.ma === ma);
    if (!m || m.an || !duoc_xem_huong_dan(actor.roleCode, m.vai_tro)) {
      throw notFound('Chưa có hướng dẫn cho màn này.');
    }
    return m;
  }

  async save(
    actor: UserActor,
    ma: string,
    version: number | null,
    input: z.infer<typeof HelpTopicBody>,
    ctx: RequestContext,
  ) {
    chiNhanVien(actor);
    return this.db.transaction(async (tx) => {
      await khoaGhi(tx, 'cai_dat.huong_dan');
      const cu = (await this.dongMuc(tx)).find((r) => r.ma === ma);
      const moi = {
        tieuDe: input.tieu_de,
        vaiTro: input.vai_tro,
        noiDung: input.noi_dung,
        an: input.an,
      };
      const khongDoi =
        cu &&
        cu.tieuDe === moi.tieuDe &&
        cu.vaiTro === moi.vaiTro &&
        cu.noiDung === moi.noiDung &&
        cu.an === moi.an;
      if (!khongDoi) {
        if (cu && version === null) {
          throw new ProblemError(428, 'precondition_required', 'Thiếu header If-Match.');
        }
        if (cu ? cu.version !== version : version !== null) throw versionConflict();
        const [row] = cu
          ? await tx
              .update(huongDan)
              .set({ ...moi, version: cu.version + 1, updatedBy: actor.id, updatedAt: new Date() })
              .where(eq(huongDan.id, cu.id))
              .returning()
          : await tx
              .insert(huongDan)
              .values({ ...moi, loai: 'muc', ma, createdBy: actor.id, updatedBy: actor.id })
              .returning();
        await this.audit.record(
          {
            actor,
            action: 'huong_dan.sua',
            entity: 'sys.huong_dan',
            entityId: row!.id,
            before: cu ?? null,
            after: row,
            ctx,
          },
          tx,
        );
      }
      return (await this.muc(tx)).find((x) => x.ma === ma)!;
    });
  }

  /** Xóa bản sửa: mục mặc định về nội dung gốc, mục tự thêm mất hẳn (xóa mềm). */
  async reset(actor: UserActor, ma: string, ctx: RequestContext) {
    chiNhanVien(actor);
    await this.db.transaction(async (tx) => {
      await khoaGhi(tx, 'cai_dat.huong_dan');
      const cu = (await this.dongMuc(tx)).find((r) => r.ma === ma);
      if (!cu) throw notFound('Mục này chưa được sửa.');
      await this.xoa(tx, actor, cu, 'huong_dan.khoi_phuc', ctx);
    });
  }

  async addNews(
    tx: DbOrTx,
    actor: UserActor,
    input: z.infer<typeof HelpNewsBody>,
    ctx: RequestContext,
  ) {
    chiNhanVien(actor);
    const [row] = await tx
      .insert(huongDan)
      .values({
        loai: 'tin',
        noiDung: input.noi_dung,
        phienBan: input.phien_ban || ngay_viet_nam().slice(0, 7),
        createdBy: actor.id,
        updatedBy: actor.id,
      })
      .returning();
    await this.audit.record(
      {
        actor,
        action: 'huong_dan.tin_them',
        entity: 'sys.huong_dan',
        entityId: row!.id,
        after: row,
        ctx,
      },
      tx,
    );
    return tin(row!);
  }

  async removeNews(actor: UserActor, id: string, ctx: RequestContext) {
    chiNhanVien(actor);
    await this.db.transaction(async (tx) => {
      const [cu] = await tx
        .select()
        .from(huongDan)
        .where(and(eq(huongDan.id, id), eq(huongDan.loai, 'tin'), isNull(huongDan.deletedAt)))
        .for('update');
      if (!cu) throw notFound('Không tìm thấy tin.');
      await this.xoa(tx, actor, cu, 'huong_dan.tin_go', ctx);
    });
  }

  private async xoa(tx: DbOrTx, actor: UserActor, cu: Dong, action: string, ctx: RequestContext) {
    await tx
      .update(huongDan)
      .set({ deletedAt: new Date(), updatedBy: actor.id, updatedAt: new Date() })
      .where(eq(huongDan.id, cu.id));
    await this.audit.record(
      { actor, action, entity: 'sys.huong_dan', entityId: cu.id, before: cu, ctx },
      tx,
    );
  }
}
