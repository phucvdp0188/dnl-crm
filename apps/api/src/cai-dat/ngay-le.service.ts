/**
 * Ngày nghỉ lễ (`sys.danh_muc` nhóm `NgayLe`): mọi nhân viên đọc, `CAIDAT` ghi (`TABLE_ACL.CH_DanhMuc`).
 * Hạn đã lưu trên công việc, công nợ không tính lại khi sửa; chỉ hạn tính sau đó dùng danh sách mới.
 */
import { doc_ngay_le } from '@dnl/domain';
import { Inject, Injectable } from '@nestjs/common';
import { and, eq, isNull } from 'drizzle-orm';
import { z } from 'zod';
import { AuditService, type RequestContext } from '../audit/audit.service.js';
import type { UserActor } from '../auth/actor.js';
import { khoaGhi, notFound, text } from '../common/chung.js';
import { chiNhanVien } from '../common/du-lieu.js';
import { ProblemError } from '../common/problem.js';
import { versionConflict } from '../common/version.js';
import { DB, type Db, type DbOrTx } from '../db/client.js';
import { danhMuc } from '../db/schema/index.js';
import { maChuaDung } from './ma.js';

export const HolidayQuery = z.object({
  nam: z.coerce.number().int().min(2000).max(2100).optional(),
});
export const HolidayCreateBody = z.strictObject({ ngay: z.iso.date(), mo_ta: text(300) });
export const HolidayPatchBody = z.strictObject({ ngay: z.iso.date().optional(), mo_ta: text(300) });

type Dong = typeof danhMuc.$inferSelect;

const NHOM = 'NgayLe';
const CON = and(eq(danhMuc.nhom, NHOM), isNull(danhMuc.deletedAt));

/** `null` khi giá trị cũ không đọc được; hệ thống bỏ qua dòng đó, người sửa cấu hình cần thấy để sửa. */
const ngayCua = (giaTri: string): string | null => [...doc_ngay_le([giaTri])][0] ?? null;

const view = (d: Dong) => ({
  id: d.id,
  code: d.code,
  version: d.version,
  ngay: ngayCua(d.giaTri),
  gia_tri: d.giaTri,
  mo_ta: d.moTa,
});

@Injectable()
export class NgayLeService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly audit: AuditService,
  ) {}

  async list(actor: UserActor, query: z.infer<typeof HolidayQuery>) {
    chiNhanVien(actor);
    const nam = query.nam ? `${query.nam}-` : null;
    const rows = (await this.db.select().from(danhMuc).where(CON))
      .map(view)
      .filter((r) => !nam || !r.ngay || r.ngay.startsWith(nam))
      .sort((a, b) => (a.ngay ?? '').localeCompare(b.ngay ?? '') || a.code.localeCompare(b.code));
    return { rows };
  }

  private async khoa(tx: DbOrTx, id: string, version: number): Promise<Dong> {
    const [row] = await tx
      .select()
      .from(danhMuc)
      .where(and(eq(danhMuc.id, id), CON))
      .for('update');
    if (!row) throw notFound('Không tìm thấy ngày nghỉ.');
    if (row.version !== version) throw versionConflict();
    return row;
  }

  private async kiemTrung(tx: DbOrTx, ngay: string, tru?: string) {
    const rows = await tx.select().from(danhMuc).where(CON);
    if (rows.some((r) => r.id !== tru && ngayCua(r.giaTri) === ngay)) {
      throw new ProblemError(409, 'trung_ngay_le', 'Ngày này đã có trong danh sách ngày nghỉ.');
    }
  }

  private ghiNhatKy(
    tx: DbOrTx,
    actor: UserActor,
    action: string,
    id: string,
    ctx: RequestContext,
    before?: Dong,
    after?: Dong,
  ) {
    return this.audit.record(
      { actor, action, entity: 'sys.danh_muc', entityId: id, before, after, ctx },
      tx,
    );
  }

  async create(
    tx: DbOrTx,
    actor: UserActor,
    input: z.infer<typeof HolidayCreateBody>,
    ctx: RequestContext,
  ) {
    chiNhanVien(actor);
    await khoaGhi(tx, 'ngay_le');
    await this.kiemTrung(tx, input.ngay);
    const [row] = await tx
      .insert(danhMuc)
      .values({
        code: await maChuaDung(tx, 'sys.danh_muc'),
        nhom: NHOM,
        giaTri: input.ngay,
        moTa: input.mo_ta ?? null,
        createdBy: actor.id,
        updatedBy: actor.id,
      })
      .returning();
    await this.ghiNhatKy(tx, actor, 'ngay_le.tao', row!.id, ctx, undefined, row);
    return view(row!);
  }

  async update(
    actor: UserActor,
    id: string,
    version: number,
    input: z.infer<typeof HolidayPatchBody>,
    ctx: RequestContext,
  ) {
    chiNhanVien(actor);
    return this.db.transaction(async (tx) => {
      await khoaGhi(tx, 'ngay_le');
      const cu = await this.khoa(tx, id, version);
      if (input.ngay) await this.kiemTrung(tx, input.ngay, id);
      const [row] = await tx
        .update(danhMuc)
        .set({
          ...(input.ngay ? { giaTri: input.ngay } : {}),
          ...(input.mo_ta !== undefined ? { moTa: input.mo_ta } : {}),
          version: cu.version + 1,
          updatedAt: new Date(),
          updatedBy: actor.id,
        })
        .where(eq(danhMuc.id, id))
        .returning();
      await this.ghiNhatKy(tx, actor, 'ngay_le.sua', id, ctx, cu, row);
      return view(row!);
    });
  }

  async remove(actor: UserActor, id: string, version: number, ctx: RequestContext) {
    chiNhanVien(actor);
    await this.db.transaction(async (tx) => {
      const cu = await this.khoa(tx, id, version);
      await tx
        .update(danhMuc)
        .set({
          deletedAt: new Date(),
          version: cu.version + 1,
          updatedAt: new Date(),
          updatedBy: actor.id,
        })
        .where(eq(danhMuc.id, id));
      await this.ghiNhatKy(tx, actor, 'ngay_le.xoa', id, ctx, cu);
    });
  }
}
