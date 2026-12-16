/**
 * Người liên hệ của doanh nghiệp (`Leads.js:lk_ofKH_`, `lk_khSave_`, `lk_khRemove_`; loại tin và
 * kênh nhận theo `ZaloKH.js:zlkh_lhSet_`). Một người gắn được nhiều khách; đầu mối chính là
 * `khach_hang.lien_he_id`. Sửa cần `KH_SUA` hoặc `CO_HOI` và khách trong phạm vi.
 */
import { BANG_KENH_MAC_DINH, type LoaiTinKhach } from '@dnl/domain';
import { Inject, Injectable } from '@nestjs/common';
import { and, eq, isNull } from 'drizzle-orm';
import { z } from 'zod';
import { AuditService, type RequestContext } from '../audit/audit.service.js';
import { can, type UserActor } from '../auth/actor.js';
import { invalid, khoaGhi, notFound, text } from '../common/chung.js';
import { nextCode } from '../common/code-sequence.js';
import { ProblemError } from '../common/problem.js';
import { versionConflict } from '../common/version.js';
import { DB, type Db, type DbOrTx } from '../db/client.js';
import { khachHang, khLienHe, lienHe } from '../db/schema/index.js';
import { chuanLienLac, ContactsService } from './contacts.service.js';
import { CustomersService } from './customers.service.js';

/** Loại tin gửi cho khách (tin cho đối tác không gắn với người liên hệ của khách). */
const LOAI_TIN = (Object.keys(BANG_KENH_MAC_DINH) as LoaiTinKhach[]).filter(
  (k) => BANG_KENH_MAC_DINH[k].nhom === 'kh',
);

const truong = {
  vai_tro: text(60),
  nhan_tb: z.boolean().optional(),
  ghi_chu: text(500),
  /** Rỗng hoặc null: theo vai trò. */
  loai_tin: z
    .array(z.enum(LOAI_TIN as [LoaiTinKhach, ...LoaiTinKhach[]]))
    .max(20)
    .nullable()
    .optional(),
  /** null: Zalo và email theo cài đặt. */
  kenh_tin: z.enum(['Chỉ Email', 'Chỉ Zalo']).nullable().optional(),
};

export const LinkCreateBody = z.strictObject({
  lien_he_id: z.uuid().optional(),
  moi: z
    .strictObject({
      ho_ten: z.string().trim().min(1).max(200),
      sdt: text(100),
      email: text(300),
      chuc_danh: text(100),
    })
    .optional(),
  ...truong,
  la_chinh: z.boolean().optional(),
});
export const LinkUpdateBody = z.strictObject({ ...truong, la_chinh: z.literal(true).optional() });
type LinkInput = z.infer<typeof LinkUpdateBody>;

type LienHe = typeof lienHe.$inferSelect;
type KhLienHe = typeof khLienHe.$inferSelect;

function toColumns(input: LinkInput): Partial<typeof khLienHe.$inferInsert> {
  return {
    ...(input.vai_tro !== undefined ? { vaiTro: input.vai_tro } : {}),
    ...(input.nhan_tb !== undefined ? { nhanTb: input.nhan_tb } : {}),
    ...(input.ghi_chu !== undefined ? { ghiChu: input.ghi_chu } : {}),
    ...(input.loai_tin !== undefined
      ? { loaiTin: input.loai_tin?.length ? [...new Set(input.loai_tin)] : null }
      : {}),
    ...(input.kenh_tin !== undefined ? { kenhTin: input.kenh_tin } : {}),
  };
}

@Injectable()
export class CustomerContactsService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly audit: AuditService,
    private readonly customers: CustomersService,
    private readonly contacts: ContactsService,
  ) {}

  /** `lk_ofKH_`: đầu mối chính đứng đầu, kể cả khi không có dòng KH_LienHe (`version` null). */
  async list(actor: UserActor, khachHangId: string, dauMoi: string | null, tx: DbOrTx = this.db) {
    const rows = await tx
      .select({ lh: lienHe, r: khLienHe })
      .from(khLienHe)
      .innerJoin(lienHe, eq(lienHe.id, khLienHe.lienHeId))
      .where(
        and(
          eq(khLienHe.khachHangId, khachHangId),
          isNull(khLienHe.deletedAt),
          isNull(lienHe.deletedAt),
        ),
      )
      .orderBy(khLienHe.code);
    // Cài đặt nhận tin và ghi chú là nội bộ: tài khoản khách không thấy.
    const noiBo = actor.actorType !== 'customer';
    const view = (l: LienHe, r: KhLienHe | null) => ({
      lien_he_id: l.id,
      code: l.code,
      ho_ten: l.hoTen,
      sdt: l.sdt,
      email: l.email,
      chuc_danh: l.chucDanh,
      vai_tro: r ? r.vaiTro : 'Chủ DN',
      nhan_tb: r?.nhanTb ?? false,
      la_chinh: l.id === dauMoi,
      version: r?.version ?? null,
      ghi_chu: noiBo ? (r?.ghiChu ?? null) : null,
      loai_tin: noiBo ? (r?.loaiTin ?? null) : null,
      kenh_tin: noiBo ? (r?.kenhTin ?? null) : null,
    });
    const out = new Map<string, ReturnType<typeof view>>();
    for (const { lh, r } of rows) if (!out.has(lh.id)) out.set(lh.id, view(lh, r));
    if (dauMoi && !out.has(dauMoi)) {
      const [l] = await tx
        .select()
        .from(lienHe)
        .where(and(eq(lienHe.id, dauMoi), isNull(lienHe.deletedAt)));
      if (l) out.set(l.id, view(l, null));
    }
    return [...out.values()].sort((a, b) => Number(b.la_chinh) - Number(a.la_chinh));
  }

  /** Khách được sửa người liên hệ (`lk_canEditKH_`), khóa dòng đến hết transaction. */
  private async khachDeSua(tx: DbOrTx, actor: UserActor, id: string) {
    if (actor.actorType !== 'staff' || !(can(actor, 'KH_SUA') || can(actor, 'CO_HOI'))) {
      throw new ProblemError(403, 'forbidden', 'Không có quyền sửa người liên hệ của khách.');
    }
    return this.customers.find(actor, id, tx, true);
  }

  private dongCua(tx: DbOrTx, khachHangId: string, lienHeId: string) {
    return tx
      .select()
      .from(khLienHe)
      .where(
        and(
          eq(khLienHe.khachHangId, khachHangId),
          eq(khLienHe.lienHeId, lienHeId),
          isNull(khLienHe.deletedAt),
        ),
      )
      .orderBy(khLienHe.code);
  }

  private async datDauMoi(
    tx: DbOrTx,
    actor: UserActor,
    kh: typeof khachHang.$inferSelect,
    lienHeId: string | null,
    ctx: RequestContext,
  ): Promise<string | null> {
    if (kh.lienHeId === lienHeId) return lienHeId;
    await tx
      .update(khachHang)
      .set({ lienHeId, version: kh.version + 1, updatedAt: new Date(), updatedBy: actor.id })
      .where(eq(khachHang.id, kh.id));
    await this.audit.record(
      {
        actor,
        action: 'khach_hang.dau_moi',
        entity: 'crm.khach_hang',
        entityId: kh.id,
        before: { lien_he_id: kh.lienHeId },
        after: { lien_he_id: lienHeId },
        ctx,
      },
      tx,
    );
    return lienHeId;
  }

  /** Người liên hệ mới gõ tay; số đã có thì dùng lại người đó nếu người làm thấy được. */
  private async timHoacTao(
    tx: DbOrTx,
    actor: UserActor,
    kh: typeof khachHang.$inferSelect,
    moi: NonNullable<z.infer<typeof LinkCreateBody>['moi']>,
    vaiTro: string | null | undefined,
    ctx: RequestContext,
  ): Promise<LienHe> {
    const v = chuanLienLac(moi);
    if (v.sdt) {
      await khoaGhi(tx, 'lien_he.sdt');
      const dup = await this.contacts.timTheoSdt(tx, v.sdt);
      if (dup) {
        await this.contacts.kiemTrungSdt(tx, actor, v.sdt, null, dup.id);
        return dup;
      }
    }
    return this.contacts.insert(
      tx,
      actor,
      {
        ...v,
        chuc_danh: v.chuc_danh ?? vaiTro ?? null,
        nguoi_phu_trach: kh.nvPhuTrach ?? actor.id,
      },
      ctx,
    );
  }

  async add(
    tx: DbOrTx,
    actor: UserActor,
    khachHangId: string,
    input: z.infer<typeof LinkCreateBody>,
    ctx: RequestContext,
  ) {
    if (!input.lien_he_id === !input.moi) {
      throw invalid('Chọn một người liên hệ có sẵn (lien_he_id) hoặc nhập người mới (moi).');
    }
    const kh = await this.khachDeSua(tx, actor, khachHangId);
    const lh = input.lien_he_id
      ? // Ngoài phạm vi là 404: không tự mở quyền xem một người bằng cách gắn id đoán được.
        await this.contacts.find(actor, input.lien_he_id, tx)
      : await this.timHoacTao(tx, actor, kh, input.moi!, input.vai_tro, ctx);
    if ((await this.dongCua(tx, kh.id, lh.id)).length) {
      throw new ProblemError(409, 'da_gan', `${lh.hoTen} đã gắn với khách này.`);
    }
    const [row] = await tx
      .insert(khLienHe)
      .values({
        ...toColumns({ ...input, la_chinh: undefined }),
        code: await nextCode(tx, 'crm.kh_lien_he'),
        khachHangId: kh.id,
        lienHeId: lh.id,
        createdBy: actor.id,
        updatedBy: actor.id,
      })
      .returning();
    await this.audit.record(
      {
        actor,
        action: 'kh_lien_he.tao',
        entity: 'crm.kh_lien_he',
        entityId: row!.id,
        after: row,
        ctx,
      },
      tx,
    );
    const dauMoi =
      input.la_chinh || !kh.lienHeId
        ? await this.datDauMoi(tx, actor, kh, lh.id, ctx)
        : kh.lienHeId;
    return { rows: await this.list(actor, kh.id, dauMoi, tx) };
  }

  async update(
    actor: UserActor,
    khachHangId: string,
    lienHeId: string,
    version: number,
    input: LinkInput,
    ctx: RequestContext,
  ) {
    return this.db.transaction(async (tx) => {
      const kh = await this.khachDeSua(tx, actor, khachHangId);
      const [cur] = await this.dongCua(tx, kh.id, lienHeId);
      if (!cur) throw notFound('Người này chưa gắn với khách.');
      if (cur.version !== version) throw versionConflict();
      const [row] = await tx
        .update(khLienHe)
        .set({
          ...toColumns(input),
          version: cur.version + 1,
          updatedAt: new Date(),
          updatedBy: actor.id,
        })
        .where(eq(khLienHe.id, cur.id))
        .returning();
      await this.audit.record(
        {
          actor,
          action: 'kh_lien_he.sua',
          entity: 'crm.kh_lien_he',
          entityId: cur.id,
          before: cur,
          after: row,
          ctx,
        },
        tx,
      );
      const dauMoi = input.la_chinh
        ? await this.datDauMoi(tx, actor, kh, lienHeId, ctx)
        : kh.lienHeId;
      return { rows: await this.list(actor, kh.id, dauMoi, tx) };
    });
  }

  /** Gỡ khỏi khách (người vẫn còn trong danh bạ). Gỡ đầu mối chính thì chuyển cho người còn lại. */
  async remove(actor: UserActor, khachHangId: string, lienHeId: string, ctx: RequestContext) {
    return this.db.transaction(async (tx) => {
      const kh = await this.khachDeSua(tx, actor, khachHangId);
      const rows = await this.dongCua(tx, kh.id, lienHeId);
      if (!rows.length && kh.lienHeId !== lienHeId) throw notFound('Người này chưa gắn với khách.');
      for (const cur of rows) {
        await tx
          .update(khLienHe)
          .set({ deletedAt: new Date(), updatedAt: new Date(), updatedBy: actor.id })
          .where(eq(khLienHe.id, cur.id));
        await this.audit.record(
          {
            actor,
            action: 'kh_lien_he.go',
            entity: 'crm.kh_lien_he',
            entityId: cur.id,
            before: cur,
            ctx,
          },
          tx,
        );
      }
      let dauMoi = kh.lienHeId;
      if (dauMoi === lienHeId) {
        const conLai = await this.list(actor, kh.id, null, tx);
        dauMoi = await this.datDauMoi(tx, actor, kh, conLai[0]?.lien_he_id ?? null, ctx);
      }
      return { rows: await this.list(actor, kh.id, dauMoi, tx) };
    });
  }
}
