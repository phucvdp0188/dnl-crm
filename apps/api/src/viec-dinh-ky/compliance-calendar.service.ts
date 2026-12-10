/**
 * Lịch nghĩa vụ năm (`BangViec.js:lich_year_`, `lich_save_`, `lich_review_`, `lich_delete_`):
 * mọi nhân viên đọc, `LICH_SUA` ghi. Đổi văn bản căn cứ thì phải rà soát lại.
 */
import {
  ENUM_NGHIEP_VU,
  lich_nghia_vu_nam,
  ngay_viet_nam,
  type ChuKyLich,
  type DongLich,
} from '@dnl/domain';
import { Inject, Injectable } from '@nestjs/common';
import { and, asc, eq, inArray, isNull, sql } from 'drizzle-orm';
import { z } from 'zod';
import { AuditService, type RequestContext } from '../audit/audit.service.js';
import type { UserActor } from '../auth/actor.js';
import { invalid, maEnum, notFound, tenNguoiDung, text } from '../common/chung.js';
import { nextCode } from '../common/code-sequence.js';
import { vaoCot } from '../common/cot.js';
import { chiNhanVien, ngayLe } from '../common/du-lieu.js';
import { versionConflict } from '../common/version.js';
import { DB, type Db, type DbOrTx } from '../db/client.js';
import { lichNghiaVu, mauCongViec } from '../db/schema/index.js';

const E = ENUM_NGHIEP_VU;
const nam = z.number().int().min(2000).max(2100).nullable().optional();

const chung = {
  mang: maEnum(E.MANG_LICH.ma),
  thang: z.array(z.number().int().min(1).max(12)).max(12).optional(),
  khong_lui: z.boolean().optional(),
  nam_tu: nam,
  nam_den: nam,
  ap_dung: text(500),
  can_cu: text(1000),
  huong_dan: text(4000),
  link: z
    .union([z.url({ protocol: /^https?$/ }).max(1000), z.literal(''), z.null()])
    .transform((v) => v || null)
    .optional(),
  phu_trach: text(200),
  thu_tu: z.number().int().min(0).max(100_000).nullable().optional(),
  kich_hoat: z.boolean().optional(),
};
const loai = z.enum(E.LOAI_LICH.ma as [string, ...string[]]);
const chuKy = z.enum(E.CHU_KY_LICH.ma as [string, ...string[]]);
const tenViec = z.string().trim().min(1).max(300);
const ngayHan = z
  .array(z.string().regex(/^(cuoi|[1-9]|[12][0-9]|3[01])$/))
  .min(1)
  .max(12);

export const CalendarCreateBody = z.strictObject({
  ...chung,
  loai,
  chu_ky: chuKy,
  ten_viec: tenViec,
  ngay: ngayHan,
});
export const CalendarPatchBody = z.strictObject({
  ...chung,
  loai: loai.optional(),
  chu_ky: chuKy.optional(),
  ten_viec: tenViec.optional(),
  ngay: ngayHan.optional(),
});
export const CalendarReviewBody = z.strictObject({ huy: z.boolean().optional() });
export const CalendarQuery = z.object({
  nam: z.coerce.number().int().min(2000).max(2100).optional(),
});

type Lich = typeof lichNghiaVu.$inferSelect;

export const raDongLich = (l: Lich): DongLich => ({
  chu_ky: l.chuKy as ChuKyLich | null,
  thang: l.thang?.join(',') ?? null,
  ngay: l.ngay?.join(',') ?? null,
  khong_lui: l.khongLui,
  nam_tu: l.namTu,
  nam_den: l.namDen,
});

@Injectable()
export class ComplianceCalendarService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly audit: AuditService,
  ) {}

  private async views(tx: DbOrTx, ds: readonly Lich[]) {
    const ten = await tenNguoiDung(
      tx,
      ds.map((l) => l.nguoiRaSoat),
    );
    const ids = ds.map((l) => l.id);
    const mau = ids.length
      ? await tx
          .select({
            id: mauCongViec.id,
            code: mauCongViec.code,
            ten_viec: mauCongViec.tenViec,
            lich: mauCongViec.lichNghiaVuId,
          })
          .from(mauCongViec)
          .where(and(inArray(mauCongViec.lichNghiaVuId, ids), isNull(mauCongViec.deletedAt)))
          .orderBy(asc(mauCongViec.code))
      : [];
    return ds.map((l) => ({
      id: l.id,
      code: l.code,
      version: l.version,
      loai: l.loai,
      mang: l.mang,
      ten_viec: l.tenViec,
      chu_ky: l.chuKy,
      thang: l.thang ?? [],
      ngay: l.ngay ?? [],
      khong_lui: l.khongLui,
      nam_tu: l.namTu,
      nam_den: l.namDen,
      ap_dung: l.apDung,
      can_cu: l.canCu,
      huong_dan: l.huongDan,
      link: l.link,
      phu_trach: l.phuTrach,
      ngay_ra_soat: l.ngayRaSoat,
      nguoi_ra_soat: l.nguoiRaSoat,
      ten_nguoi_ra_soat: ten(l.nguoiRaSoat),
      thu_tu: l.thuTu,
      kich_hoat: l.kichHoat,
      mau: mau
        .filter((m) => m.lich === l.id)
        .map((m) => ({ id: m.id, code: m.code, ten_viec: m.ten_viec })),
    }));
  }

  private async view(tx: DbOrTx, row: Lich) {
    return (await this.views(tx, [row]))[0]!;
  }

  async year(actor: UserActor, query: z.infer<typeof CalendarQuery>) {
    chiNhanVien(actor);
    const y = query.nam ?? Number(ngay_viet_nam().slice(0, 4));
    const ds = await this.db.select().from(lichNghiaVu).where(isNull(lichNghiaVu.deletedAt));
    const le = await ngayLe(this.db);
    const lich = lich_nghia_vu_nam(
      ds.map((l) => ({
        ...raDongLich(l),
        row: l,
        kich_hoat: l.kichHoat,
        loai: l.loai,
        thu_tu: l.thuTu,
        ten_viec: l.tenViec,
      })),
      y,
      le,
    );
    const rows = await this.views(
      this.db,
      lich.map((x) => x.dong.row),
    );
    return {
      nam: y,
      ngay_le: [...le].filter((d) => d.startsWith(`${y}-`)).sort(),
      rows: rows.map((r, i) => ({ ...r, han: lich[i]!.ev })),
    };
  }

  private async khoa(tx: DbOrTx, id: string, version: number): Promise<Lich> {
    const [row] = await tx
      .select()
      .from(lichNghiaVu)
      .where(and(eq(lichNghiaVu.id, id), isNull(lichNghiaVu.deletedAt)))
      .for('update');
    if (!row) throw notFound('Không tìm thấy việc trong lịch.');
    if (row.version !== version) throw versionConflict();
    return row;
  }

  /** `lich_save_`: các ràng buộc phụ thuộc nhau. */
  private kiem(v: Partial<Lich>) {
    if (v.loai === 'phap_luat' && !v.canCu) {
      throw invalid('Việc theo quy định pháp luật phải ghi văn bản căn cứ.');
    }
    if (v.chuKy === 'mot_lan' && !v.namTu) {
      throw invalid('Việc một lần: ghi năm thực hiện ở ô "Áp dụng từ năm".');
    }
    if (v.namTu && v.namDen && v.namDen < v.namTu) {
      throw invalid('"Đến năm" phải sau "Từ năm".');
    }
  }

  private ghiNhatKy(
    tx: DbOrTx,
    actor: UserActor,
    action: string,
    id: string,
    ctx: RequestContext,
    before?: unknown,
    after?: unknown,
  ) {
    return this.audit.record(
      {
        actor,
        action,
        entity: 'ops.lich_nghia_vu',
        entityId: id,
        ...(before === undefined ? {} : { before }),
        ...(after === undefined ? {} : { after }),
        ctx,
      },
      tx,
    );
  }

  async create(
    tx: DbOrTx,
    actor: UserActor,
    input: z.infer<typeof CalendarCreateBody>,
    ctx: RequestContext,
  ) {
    chiNhanVien(actor);
    const patch = vaoCot<Lich>(input);
    this.kiem(patch);
    const [dem] = await tx.select({ n: sql<number>`count(*)::int` }).from(lichNghiaVu);
    const [row] = await tx
      .insert(lichNghiaVu)
      .values({
        ...patch,
        tenViec: input.ten_viec,
        thuTu: patch.thuTu ?? dem!.n + 1,
        code: await nextCode(tx, 'ops.lich_nghia_vu'),
        ngaySua: new Date(),
        createdBy: actor.id,
        updatedBy: actor.id,
      })
      .returning();
    await this.ghiNhatKy(tx, actor, 'lich_nghia_vu.tao', row!.id, ctx, undefined, row);
    return this.view(tx, row!);
  }

  private async sua(
    tx: DbOrTx,
    actor: UserActor,
    cur: Lich,
    patch: Partial<Lich>,
    action: string,
    ctx: RequestContext,
  ): Promise<Lich> {
    const [row] = await tx
      .update(lichNghiaVu)
      .set({ ...patch, version: cur.version + 1, updatedAt: new Date(), updatedBy: actor.id })
      .where(eq(lichNghiaVu.id, cur.id))
      .returning();
    await this.ghiNhatKy(tx, actor, action, cur.id, ctx, cur, row);
    return row!;
  }

  async update(
    actor: UserActor,
    id: string,
    version: number,
    input: z.infer<typeof CalendarPatchBody>,
    ctx: RequestContext,
  ) {
    chiNhanVien(actor);
    return this.db.transaction(async (tx) => {
      const cur = await this.khoa(tx, id, version);
      const patch = vaoCot<Lich>(input);
      this.kiem({ ...cur, ...patch });
      if (patch.canCu !== undefined && patch.canCu !== cur.canCu) {
        patch.ngayRaSoat = null;
        patch.nguoiRaSoat = null;
      }
      const row = await this.sua(
        tx,
        actor,
        cur,
        { ...patch, ngaySua: new Date() },
        'lich_nghia_vu.sua',
        ctx,
      );
      return this.view(tx, row);
    });
  }

  async review(
    tx: DbOrTx,
    actor: UserActor,
    id: string,
    version: number,
    input: z.infer<typeof CalendarReviewBody>,
    ctx: RequestContext,
  ) {
    chiNhanVien(actor);
    const cur = await this.khoa(tx, id, version);
    const row = await this.sua(
      tx,
      actor,
      cur,
      input.huy
        ? { ngayRaSoat: null, nguoiRaSoat: null }
        : { ngayRaSoat: ngay_viet_nam(), nguoiRaSoat: actor.id },
      input.huy ? 'lich_nghia_vu.bo_ra_soat' : 'lich_nghia_vu.ra_soat',
      ctx,
    );
    return this.view(tx, row);
  }

  /** Xóa mềm và gỡ liên kết khỏi mẫu việc. */
  async remove(actor: UserActor, id: string, version: number, ctx: RequestContext) {
    chiNhanVien(actor);
    await this.db.transaction(async (tx) => {
      const cur = await this.khoa(tx, id, version);
      const mau = await tx
        .update(mauCongViec)
        .set({
          lichNghiaVuId: null,
          version: sql`${mauCongViec.version} + 1`,
          updatedAt: new Date(),
          updatedBy: actor.id,
        })
        .where(eq(mauCongViec.lichNghiaVuId, id))
        .returning({ id: mauCongViec.id });
      for (const m of mau) {
        await this.audit.record(
          {
            actor,
            action: 'mau_cong_viec.sua',
            entity: 'ops.mau_cong_viec',
            entityId: m.id,
            after: { lich_nghia_vu_id: null },
            ctx,
          },
          tx,
        );
      }
      await this.sua(tx, actor, cur, { deletedAt: new Date() }, 'lich_nghia_vu.xoa', ctx);
    });
  }
}
