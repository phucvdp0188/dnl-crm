/**
 * Quy trình mẫu dự án (`CH_MauDuAn`, S53): đọc theo `DA_XEM` (xem `sales/catalog.ts`), ghi `CAIDAT`.
 * Dự án đã tạo giữ các việc đã sinh; sửa mẫu chỉ ảnh hưởng dự án tạo sau.
 */
import { ENUM_NGHIEP_VU, kiem_sau_buoc, LoiNghiepVu } from '@dnl/domain';
import { Inject, Injectable } from '@nestjs/common';
import { and, asc, eq, isNull, ne } from 'drizzle-orm';
import { z } from 'zod';
import { AuditService, type RequestContext } from '../audit/audit.service.js';
import type { UserActor } from '../auth/actor.js';
import { daGui, khoaGhi, maEnum, notFound, text } from '../common/chung.js';
import { raApi, vaoCot } from '../common/cot.js';
import { chiNhanVien } from '../common/du-lieu.js';
import { ProblemError } from '../common/problem.js';
import { versionConflict } from '../common/version.js';
import { DB, type Db, type DbOrTx } from '../db/client.js';
import { mauDuAn } from '../db/schema/index.js';
import { maChuaDungMauDuAn } from './ma.js';

const E = ENUM_NGHIEP_VU;
const truong = {
  ten_viec: z.string().trim().min(1).max(300),
  danh_muc: text(100),
  bat_dau_sau: z.number().int().min(0).max(3650).nullable().optional(),
  so_ngay: z.number().int().min(1).max(3650).nullable().optional(),
  sau_buoc: text(100),
  cong_doan_kpi: maEnum(E.CONG_DOAN.ma),
  giao_cho: maEnum(E.GIAO_CHO.ma),
  loai_bc: text(200),
  checklist: z.array(z.string().trim().min(1).max(500)).max(100).nullable().optional(),
  kich_hoat: z.boolean().optional(),
};
export const MauDuAnCreateBody = z.strictObject({
  ...truong,
  loai_da: z.string().trim().min(1).max(200),
  thu_tu: z.number().int().min(1).max(1000),
});
export const MauDuAnPatchBody = z.strictObject({
  ...Object.fromEntries(Object.entries(truong).map(([k, v]) => [k, v.optional()])),
  thu_tu: z.number().int().min(1).max(1000).optional(),
} as {
  [K in keyof typeof truong]: z.ZodOptional<(typeof truong)[K]>;
} & { thu_tu: z.ZodOptional<z.ZodNumber> });

type Dong = typeof mauDuAn.$inferSelect;
const view = (r: Dong) => raApi(r);

@Injectable()
export class MauDuAnService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly audit: AuditService,
  ) {}

  /** Màn quản lý: cả mẫu đang ngừng. */
  async list(actor: UserActor) {
    chiNhanVien(actor);
    const rows = await this.db
      .select()
      .from(mauDuAn)
      .where(isNull(mauDuAn.deletedAt))
      .orderBy(asc(mauDuAn.loaiDa), asc(mauDuAn.thuTu), asc(mauDuAn.code));
    return { rows: rows.map(view) };
  }

  private async kiem(tx: DbOrTx, sau: Dong, tru?: string) {
    const khac = await tx
      .select({ thu_tu: mauDuAn.thuTu, sau_buoc: mauDuAn.sauBuoc, id: mauDuAn.id })
      .from(mauDuAn)
      .where(
        and(
          eq(mauDuAn.loaiDa, sau.loaiDa ?? ''),
          isNull(mauDuAn.deletedAt),
          tru ? ne(mauDuAn.id, tru) : undefined,
        ),
      );
    if (khac.some((k) => k.thu_tu === sau.thuTu)) {
      throw new ProblemError(409, 'trung_thu_tu', 'Loại dự án này đã có bước cùng số thứ tự.');
    }
    try {
      kiem_sau_buoc(
        { thu_tu: sau.thuTu ?? 0, sau_buoc: sau.sauBuoc },
        khac.map((k) => ({ thu_tu: k.thu_tu ?? 0, sau_buoc: k.sau_buoc })),
      );
    } catch (e) {
      if (e instanceof LoiNghiepVu) throw new ProblemError(400, e.ma, e.message);
      throw e;
    }
  }

  async create(
    tx: DbOrTx,
    actor: UserActor,
    input: z.infer<typeof MauDuAnCreateBody>,
    ctx: RequestContext,
  ) {
    chiNhanVien(actor);
    await khoaGhi(tx, 'cai_dat.mau_du_an');
    const values = {
      ...(vaoCot<Dong>(input) as typeof mauDuAn.$inferInsert),
      kichHoat: input.kich_hoat ?? true,
      code: await maChuaDungMauDuAn(tx),
      createdBy: actor.id,
      updatedBy: actor.id,
    };
    await this.kiem(tx, values as Dong);
    const [row] = await tx.insert(mauDuAn).values(values).returning();
    await this.audit.record(
      {
        actor,
        action: 'mau_du_an.tao',
        entity: 'ops.mau_du_an',
        entityId: row!.id,
        after: view(row!),
        ctx,
      },
      tx,
    );
    return view(row!);
  }

  private async khoa(tx: DbOrTx, id: string, version: number): Promise<Dong> {
    const [row] = await tx
      .select()
      .from(mauDuAn)
      .where(and(eq(mauDuAn.id, id), isNull(mauDuAn.deletedAt)))
      .for('update');
    if (!row) throw notFound('Không tìm thấy mẫu dự án.');
    if (row.version !== version) throw versionConflict();
    return row;
  }

  async update(
    actor: UserActor,
    id: string,
    version: number,
    input: z.infer<typeof MauDuAnPatchBody>,
    ctx: RequestContext,
  ) {
    chiNhanVien(actor);
    return this.db.transaction(async (tx) => {
      await khoaGhi(tx, 'cai_dat.mau_du_an');
      const cu = await this.khoa(tx, id, version);
      const sua = vaoCot<Dong>(daGui(input));
      await this.kiem(tx, { ...cu, ...sua } as Dong, id);
      const [row] = await tx
        .update(mauDuAn)
        .set({ ...sua, version: cu.version + 1, updatedAt: new Date(), updatedBy: actor.id })
        .where(eq(mauDuAn.id, id))
        .returning();
      await this.audit.record(
        {
          actor,
          action: 'mau_du_an.sua',
          entity: 'ops.mau_du_an',
          entityId: id,
          before: view(cu),
          after: view(row!),
          ctx,
        },
        tx,
      );
      return view(row!);
    });
  }

  /** Xóa mềm; bước khác đang chờ bước này thì không xóa được (sẽ chờ mãi). */
  async remove(actor: UserActor, id: string, version: number, ctx: RequestContext) {
    chiNhanVien(actor);
    await this.db.transaction(async (tx) => {
      await khoaGhi(tx, 'cai_dat.mau_du_an');
      const cu = await this.khoa(tx, id, version);
      const khac = await tx
        .select({ thu_tu: mauDuAn.thuTu, sau_buoc: mauDuAn.sauBuoc })
        .from(mauDuAn)
        .where(
          and(eq(mauDuAn.loaiDa, cu.loaiDa ?? ''), isNull(mauDuAn.deletedAt), ne(mauDuAn.id, id)),
        );
      const cho = khac.find((k) =>
        (k.sau_buoc ?? '')
          .split(/[,;\s]+/)
          .filter(Boolean)
          .some((n) => Number(n) === cu.thuTu && k.thu_tu !== cu.thuTu),
      );
      if (cho) {
        throw new ProblemError(
          409,
          'buoc_dang_duoc_cho',
          `Bước ${cho.thu_tu} đang chờ bước này; bỏ tham chiếu trước khi xóa.`,
        );
      }
      await tx
        .update(mauDuAn)
        .set({
          deletedAt: new Date(),
          version: cu.version + 1,
          updatedAt: new Date(),
          updatedBy: actor.id,
        })
        .where(eq(mauDuAn.id, id));
      await this.audit.record(
        {
          actor,
          action: 'mau_du_an.xoa',
          entity: 'ops.mau_du_an',
          entityId: id,
          before: view(cu),
          ctx,
        },
        tx,
      );
    });
  }
}
