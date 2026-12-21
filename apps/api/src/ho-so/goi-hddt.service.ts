/**
 * Gói hóa đơn điện tử của khách (menu 22, K08; `Assets.js:hddt_*`). Đọc `KH_XEM`, ghi `TK_SUA`. Số đã dùng,
 * còn lại và mức cảnh báo tính lúc đọc. Gói HĐĐT là sản phẩm số, dùng chung cho mọi mảng.
 */
import { ENUM_NGHIEP_VU, MUC_HDDT } from '@dnl/domain';
import { Inject, Injectable } from '@nestjs/common';
import { and, eq, isNull, sql, type SQL } from 'drizzle-orm';
import { z } from 'zod';
import { AuditService, type RequestContext } from '../audit/audit.service.js';
import type { UserActor } from '../auth/actor.js';
import { nextCode } from '../common/code-sequence.js';
import { khoaGhi, notFound, text, uuidRef } from '../common/chung.js';
import { raApi, vaoCot } from '../common/cot.js';
import { chiNhanVien } from '../common/du-lieu.js';
import { versionConflict } from '../common/version.js';
import { DB, type Db, type DbOrTx } from '../db/client.js';
import { donHang, goiHddt } from '../db/schema/index.js';
import { khachTheoId } from '../gia-han-dich-vu/chung.js';
import { ScopeService } from '../scope/scope.service.js';
import { kiemThamChieuTep } from '../tep/tham-chieu.js';
import { khachDeGhi, trungDong } from './chung.js';
import { suDungTheoKhach, type GoiRow } from './hddt-du-lieu.js';

const soLuong = z.number().int().min(1).max(10_000_000);
const chung = {
  nha_cung_cap: text(100),
  ky_hieu: text(50),
  so_da_dung_dau_ky: z.number().int().min(0).max(10_000_000).optional(),
  trang_thai: z.enum(ENUM_NGHIEP_VU.TT_GOI_HDDT.ma as [string, ...string[]]).optional(),
  file_hop_dong: text(500),
  ghi_chu: text(2000),
  don_hang_id: uuidRef,
};
export const EinvoiceCreateBody = z.strictObject({
  khach_hang_id: z.uuid(),
  goi_so_luong: soLuong,
  ngay_mua: z.iso.date(),
  ...chung,
});
export const EinvoicePatchBody = z.strictObject({
  goi_so_luong: soLuong.optional(),
  ngay_mua: z.iso.date().optional(),
  ...chung,
});
export const EinvoiceQuery = z.object({
  khach_hang_id: z.uuid().optional(),
  nha_cung_cap: z.string().trim().max(100).optional(),
  /** Lọc theo mức của tổng còn lại của khách; `canh_bao` = mọi mức dưới 50 số. */
  muc: z.enum(['canh_bao', ...MUC_HDDT]).optional(),
});

@Injectable()
export class GoiHddtService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly scope: ScopeService,
    private readonly audit: AuditService,
  ) {}

  private trongPhamVi(actor: UserActor): SQL {
    chiNhanVien(actor);
    return and(
      isNull(goiHddt.deletedAt),
      this.scope.khachCondition(actor, sql`crm.goi_hddt.khach_hang_id`),
    )!;
  }

  private async tim(tx: DbOrTx, actor: UserActor, id: string, khoa = false) {
    const q = tx
      .select()
      .from(goiHddt)
      .where(and(eq(goiHddt.id, id), this.trongPhamVi(actor)));
    const [row] = await (khoa ? q.for('update') : q);
    if (!row) throw notFound('Không tìm thấy gói hóa đơn hoặc bạn không có quyền.');
    return row;
  }

  private async views(tx: DbOrTx, rows: readonly GoiRow[]) {
    const ids = [...new Set(rows.map((r) => r.khachHangId))];
    const kh = await khachTheoId(tx, ids);
    const dung = await suDungTheoKhach(tx, ids);
    return rows.map((r) => {
      const k = dung.get(r.khachHangId)!.su_dung;
      const g = k.theo_goi.get(r.id)!;
      return {
        ...raApi(r),
        khach_hang_code: kh.get(r.khachHangId)?.code ?? null,
        ten_khach_hang: kh.get(r.khachHangId)?.ten_dn ?? null,
        da_dung: g.da_dung,
        con_lai: g.con_lai,
        muc: g.muc,
        tong_con_lai_khach: k.tong_con_lai,
        muc_khach: k.muc,
        binh_quan_thang: k.binh_quan_thang,
        du_kien_het_thang: k.du_kien_het_thang,
      };
    });
  }

  private async view(tx: DbOrTx, row: GoiRow) {
    return (await this.views(tx, [row]))[0]!;
  }

  async list(actor: UserActor, q: z.infer<typeof EinvoiceQuery>) {
    const rows = await this.db
      .select()
      .from(goiHddt)
      .where(
        and(
          this.trongPhamVi(actor),
          q.khach_hang_id ? eq(goiHddt.khachHangId, q.khach_hang_id) : undefined,
          q.nha_cung_cap ? eq(goiHddt.nhaCungCap, q.nha_cung_cap) : undefined,
        ),
      )
      .orderBy(sql`length(${goiHddt.code})`, goiHddt.code);
    const out = await this.views(this.db, rows);
    const muc = q.muc;
    return {
      rows: muc
        ? out.filter((r) =>
            muc === 'canh_bao' ? !!r.muc_khach && r.muc_khach !== 'con_du' : r.muc_khach === muc,
          )
        : out,
    };
  }

  async get(actor: UserActor, id: string) {
    return this.view(this.db, await this.tim(this.db, actor, id));
  }

  /** `TepService`: tệp hợp đồng, biên bản của gói. */
  async choTep(tx: DbOrTx, actor: UserActor, id: string) {
    const row = await this.tim(tx, actor, id);
    return { khach_hang_id: row.khachHangId, khong_tai: null };
  }

  private async kiemTrung(
    tx: DbOrTx,
    r: Pick<GoiRow, 'khachHangId' | 'nhaCungCap' | 'kyHieu' | 'ngayMua'>,
    boQua: string | null,
  ) {
    const rows = await tx
      .select({ id: goiHddt.id })
      .from(goiHddt)
      .where(
        and(
          isNull(goiHddt.deletedAt),
          eq(goiHddt.khachHangId, r.khachHangId),
          sql`${goiHddt.nhaCungCap} is not distinct from ${r.nhaCungCap}`,
          sql`${goiHddt.kyHieu} is not distinct from ${r.kyHieu}`,
          sql`${goiHddt.ngayMua} is not distinct from ${r.ngayMua}`,
        ),
      );
    if (rows.some((x) => x.id !== boQua)) {
      throw trungDong('Khách đã có gói cùng nhà cung cấp, ký hiệu và ngày mua. Hãy sửa gói đã có.');
    }
  }

  /** Đơn hàng gắn kèm phải của đúng khách (không lộ đơn của khách khác). */
  private async kiemDon(tx: DbOrTx, khachHangId: string, donId: string | null | undefined) {
    if (!donId) return;
    const [don] = await tx
      .select({ id: donHang.id })
      .from(donHang)
      .where(
        and(eq(donHang.id, donId), eq(donHang.khachHangId, khachHangId), isNull(donHang.deletedAt)),
      );
    if (!don) throw notFound('Không tìm thấy đơn hàng của khách này.');
  }

  async create(
    tx: DbOrTx,
    actor: UserActor,
    input: z.infer<typeof EinvoiceCreateBody>,
    ctx: RequestContext,
  ) {
    chiNhanVien(actor);
    await khachDeGhi(tx, this.scope, actor, input.khach_hang_id);
    await khoaGhi(tx, `ho_so.${input.khach_hang_id}`);
    await this.kiemTrung(
      tx,
      {
        khachHangId: input.khach_hang_id,
        nhaCungCap: input.nha_cung_cap ?? null,
        kyHieu: input.ky_hieu ?? null,
        ngayMua: input.ngay_mua,
      },
      null,
    );
    await this.kiemDon(tx, input.khach_hang_id, input.don_hang_id);
    // Bản ghi chưa có id nên chưa nhận được `tep:`; chỉ link thường.
    await kiemThamChieuTep(tx, 'goi_hddt', null, [input.file_hop_dong]);
    const [row] = await tx
      .insert(goiHddt)
      .values({
        ...vaoCot<typeof goiHddt.$inferInsert>(input),
        khachHangId: input.khach_hang_id,
        goiSoLuong: input.goi_so_luong,
        code: await nextCode(tx, 'crm.goi_hddt'),
        createdBy: actor.id,
        updatedBy: actor.id,
      })
      .returning();
    await this.audit.record(
      { actor, action: 'goi_hddt.tao', entity: 'crm.goi_hddt', entityId: row!.id, after: row, ctx },
      tx,
    );
    return this.view(tx, row!);
  }

  async update(
    actor: UserActor,
    id: string,
    version: number,
    input: z.infer<typeof EinvoicePatchBody>,
    ctx: RequestContext,
  ) {
    return this.db.transaction(async (tx) => {
      const cu = await this.tim(tx, actor, id, true);
      if (cu.version !== version) throw versionConflict();
      if (
        input.nha_cung_cap !== undefined ||
        input.ky_hieu !== undefined ||
        input.ngay_mua !== undefined
      ) {
        await khoaGhi(tx, `ho_so.${cu.khachHangId}`);
        await this.kiemTrung(
          tx,
          {
            khachHangId: cu.khachHangId,
            nhaCungCap: input.nha_cung_cap === undefined ? cu.nhaCungCap : input.nha_cung_cap,
            kyHieu: input.ky_hieu === undefined ? cu.kyHieu : input.ky_hieu,
            ngayMua: input.ngay_mua ?? cu.ngayMua,
          },
          id,
        );
      }
      await this.kiemDon(tx, cu.khachHangId, input.don_hang_id);
      if (input.file_hop_dong && input.file_hop_dong !== cu.fileHopDong) {
        await kiemThamChieuTep(tx, 'goi_hddt', id, [input.file_hop_dong]);
      }
      const [row] = await tx
        .update(goiHddt)
        .set({
          ...vaoCot<typeof goiHddt.$inferInsert>(input),
          version: cu.version + 1,
          updatedAt: new Date(),
          updatedBy: actor.id,
        })
        .where(eq(goiHddt.id, id))
        .returning();
      await this.audit.record(
        { actor, action: 'goi_hddt.sua', entity: 'crm.goi_hddt', entityId: id, before: cu, after: row, ctx }, // prettier-ignore
        tx,
      );
      return this.view(tx, row!);
    });
  }

  async remove(actor: UserActor, id: string, version: number, ctx: RequestContext) {
    await this.db.transaction(async (tx) => {
      const cu = await this.tim(tx, actor, id, true);
      if (cu.version !== version) throw versionConflict();
      await tx
        .update(goiHddt)
        .set({ deletedAt: new Date(), version: cu.version + 1, updatedBy: actor.id })
        .where(eq(goiHddt.id, id));
      await this.audit.record(
        { actor, action: 'goi_hddt.xoa', entity: 'crm.goi_hddt', entityId: id, before: cu, ctx },
        tx,
      );
    });
  }
}
