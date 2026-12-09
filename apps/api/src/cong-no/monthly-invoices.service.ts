/**
 * Hóa đơn phát sinh tháng (`HoaDonThang`, `Api.js:618`, `Billing.js:hd_khongPS_`): số hóa đơn đầu vào, đầu ra
 * của một khách trong một tháng — đầu vào của phí bậc thang. Mỗi lần lưu, xóa hoặc đánh dấu
 * "không phát sinh" thì tính lại công nợ của khách trong kỳ đó ngay trong cùng transaction
 * (ADR-007 mục 5), nên công nợ không lệch số hóa đơn.
 */
import { Inject, Injectable } from '@nestjs/common';
import { and, desc, eq, gte, isNull, lte, sql } from 'drizzle-orm';
import { z } from 'zod';
import { AuditService, type RequestContext } from '../audit/audit.service.js';
import { can, type UserActor } from '../auth/actor.js';
import { invalid, KH_COLS, notFound, outOfScope, text } from '../common/chung.js';
import { nextCode } from '../common/code-sequence.js';
import { chiNhanVien } from '../common/du-lieu.js';
import { ProblemError } from '../common/problem.js';
import { versionConflict } from '../common/version.js';
import { DB, type Db, type DbOrTx } from '../db/client.js';
import { hoaDonThang, khachHang } from '../db/schema/index.js';
import { ScopeService } from '../scope/scope.service.js';
import { tinhLaiKhach, type KetQuaTinhLai } from './lap-phi.js';

const KY_THANG = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Kỳ phải dạng YYYY-MM');
const soHd = z.number().int().min(0).max(1_000_000);
const tienTuyChon = z.number().int().min(0).max(999_999_999_999_999).nullable().optional();

const truong = {
  so_hd_dau_vao: soHd.optional(),
  so_hd_dau_ra: soHd.optional(),
  tong_tien_dau_vao: tienTuyChon,
  tong_tien_dau_ra: tienTuyChon,
  thue_gtgt_dau_vao: tienTuyChon,
  thue_gtgt_dau_ra: tienTuyChon,
  /** null = không nhập (theo hồ sơ khách), khác 0. */
  to_khai_xnk: z.number().int().min(0).max(100_000).nullable().optional(),
  khong_phat_sinh: z.boolean().optional(),
  ghi_chu: text(1000),
};
export const MonthlyInvoiceCreateBody = z.strictObject({
  khach_hang_id: z.uuid(),
  ky: KY_THANG,
  ...truong,
});
export const MonthlyInvoicePatchBody = z.strictObject(truong);
export const MonthlyInvoiceQuery = z.object({
  khach_hang_id: z.uuid().optional(),
  ky: KY_THANG.optional(),
  tu_ky: KY_THANG.optional(),
  den_ky: KY_THANG.optional(),
  limit: z.coerce.number().int().min(1).max(500).default(200),
});

type Row = typeof hoaDonThang.$inferSelect;
const so = (v: string | null) => (v === null ? null : Number(v));

function raApi(r: Row) {
  return {
    id: r.id,
    code: r.code,
    version: r.version,
    khach_hang_id: r.khachHangId,
    ky: r.ky,
    so_hd_dau_vao: r.soHdDauVao,
    so_hd_dau_ra: r.soHdDauRa,
    tong_tien_dau_vao: so(r.tongTienDauVao),
    tong_tien_dau_ra: so(r.tongTienDauRa),
    thue_gtgt_dau_vao: so(r.thueGtgtDauVao),
    thue_gtgt_dau_ra: so(r.thueGtgtDauRa),
    to_khai_xnk: r.toKhaiXnk,
    khong_phat_sinh: r.khongPhatSinh,
    ghi_chu: r.ghiChu,
    updated_at: r.updatedAt.toISOString(),
  };
}

const s = (v: number | null | undefined) =>
  v === undefined ? undefined : v === null ? null : String(v);

/** Body → cột; "không phát sinh" luôn là 0 hóa đơn (`hd_khongPS_`). */
function vaoCot(input: z.infer<typeof MonthlyInvoicePatchBody>, cu?: Row) {
  const khongPs = input.khong_phat_sinh ?? cu?.khongPhatSinh ?? false;
  const vao = input.so_hd_dau_vao ?? (khongPs ? 0 : undefined);
  const ra = input.so_hd_dau_ra ?? (khongPs ? 0 : undefined);
  if (khongPs && ((vao ?? cu?.soHdDauVao ?? 0) > 0 || (ra ?? cu?.soHdDauRa ?? 0) > 0)) {
    throw invalid('Tháng đánh dấu "không phát sinh" thì số hóa đơn phải bằng 0.');
  }
  return Object.fromEntries(
    Object.entries({
      soHdDauVao: khongPs ? 0 : vao,
      soHdDauRa: khongPs ? 0 : ra,
      tongTienDauVao: s(input.tong_tien_dau_vao),
      tongTienDauRa: s(input.tong_tien_dau_ra),
      thueGtgtDauVao: s(input.thue_gtgt_dau_vao),
      thueGtgtDauRa: s(input.thue_gtgt_dau_ra),
      toKhaiXnk: input.to_khai_xnk,
      khongPhatSinh: input.khong_phat_sinh,
      ghiChu: input.ghi_chu,
    }).filter(([, v]) => v !== undefined),
  );
}

export interface HoaDonThangKetQua {
  hoa_don_thang: ReturnType<typeof raApi> | null;
  /** null khi người gọi không có `CN_XEM`: vẫn tính lại, nhưng không trả số tiền công nợ. */
  tinh_lai: KetQuaTinhLai | null;
}

@Injectable()
export class MonthlyInvoicesService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly scope: ScopeService,
    private readonly audit: AuditService,
  ) {}

  private trongPhamVi(actor: UserActor) {
    chiNhanVien(actor);
    return and(
      isNull(hoaDonThang.deletedAt),
      this.scope.khachCondition(actor, sql`fin.hoa_don_thang.khach_hang_id`),
    )!;
  }

  private async khoa(tx: DbOrTx, actor: UserActor, id: string, version: number): Promise<Row> {
    const [row] = await tx
      .select()
      .from(hoaDonThang)
      .where(and(eq(hoaDonThang.id, id), this.trongPhamVi(actor)))
      .for('update');
    if (!row) throw notFound('Không tìm thấy hóa đơn tháng hoặc bạn không có quyền.');
    if (row.version !== version) throw versionConflict();
    return row;
  }

  /**
   * Tính lại công nợ của khách trong kỳ (`Api.js:api_save_` → `debt_recalc_`), chỉ các dòng thuộc mảng
   * của người lưu. Không có `CN_XEM` thì không trả kết quả (số tiền công nợ).
   */
  private async tinhLai(tx: DbOrTx, actor: UserActor, r: Row, ctx: RequestContext) {
    const kq = await tinhLaiKhach(tx, this.audit, actor, {
      khachHangId: r.khachHangId,
      ky: r.ky as `${number}-${number}`,
      xemTruoc: false,
      ctx,
    });
    return can(actor, 'CN_XEM') ? kq : null;
  }

  async list(actor: UserActor, q: z.infer<typeof MonthlyInvoiceQuery>) {
    const rows = await this.db
      .select()
      .from(hoaDonThang)
      .where(
        and(
          this.trongPhamVi(actor),
          q.khach_hang_id ? eq(hoaDonThang.khachHangId, q.khach_hang_id) : undefined,
          q.ky ? eq(hoaDonThang.ky, q.ky) : undefined,
          q.tu_ky ? gte(hoaDonThang.ky, q.tu_ky) : undefined,
          q.den_ky ? lte(hoaDonThang.ky, q.den_ky) : undefined,
        ),
      )
      .orderBy(desc(hoaDonThang.ky), hoaDonThang.code)
      .limit(q.limit);
    return { rows: rows.map(raApi) };
  }

  async create(
    tx: DbOrTx,
    actor: UserActor,
    input: z.infer<typeof MonthlyInvoiceCreateBody>,
    ctx: RequestContext,
  ): Promise<HoaDonThangKetQua> {
    chiNhanVien(actor);
    await this.scope.assertCustomer(actor, khachHang, KH_COLS, input.khach_hang_id, tx);
    const [kh] = await tx
      .select({ id: khachHang.id })
      .from(khachHang)
      .where(and(eq(khachHang.id, input.khach_hang_id), isNull(khachHang.deletedAt)));
    if (!kh) throw outOfScope('Bạn không có quyền với khách hàng này.');
    const [trung] = await tx
      .select({ id: hoaDonThang.id })
      .from(hoaDonThang)
      .where(
        and(
          eq(hoaDonThang.khachHangId, input.khach_hang_id),
          eq(hoaDonThang.ky, input.ky),
          isNull(hoaDonThang.deletedAt),
        ),
      );
    if (trung) throw daCo();
    const { khach_hang_id, ky, ...con } = input;
    const [row] = await tx
      .insert(hoaDonThang)
      .values({
        code: await nextCode(tx, 'fin.hoa_don_thang'),
        khachHangId: khach_hang_id,
        ky,
        ...vaoCot(con),
        createdBy: actor.id,
        updatedBy: actor.id,
      })
      .onConflictDoNothing()
      .returning();
    if (!row) throw daCo();
    await this.audit.record(
      { actor, action: 'hoa_don_thang.tao', entity: 'fin.hoa_don_thang', entityId: row.id, after: row, ctx }, // prettier-ignore
      tx,
    );
    return { hoa_don_thang: raApi(row), tinh_lai: await this.tinhLai(tx, actor, row, ctx) };
  }

  async update(
    actor: UserActor,
    id: string,
    version: number,
    input: z.infer<typeof MonthlyInvoicePatchBody>,
    ctx: RequestContext,
  ): Promise<HoaDonThangKetQua> {
    return this.db.transaction(async (tx) => {
      const cu = await this.khoa(tx, actor, id, version);
      const [row] = await tx
        .update(hoaDonThang)
        .set({
          ...vaoCot(input, cu),
          version: cu.version + 1,
          updatedAt: new Date(),
          updatedBy: actor.id,
        })
        .where(eq(hoaDonThang.id, id))
        .returning();
      await this.audit.record(
        { actor, action: 'hoa_don_thang.sua', entity: 'fin.hoa_don_thang', entityId: id, before: cu, after: row, ctx }, // prettier-ignore
        tx,
      );
      return { hoa_don_thang: raApi(row!), tinh_lai: await this.tinhLai(tx, actor, row!, ctx) };
    });
  }

  /** Xóa mềm; dòng phí bậc thang của tháng đó quay về "chờ số liệu" khi tính lại. */
  async remove(
    actor: UserActor,
    id: string,
    version: number,
    ctx: RequestContext,
  ): Promise<HoaDonThangKetQua> {
    return this.db.transaction(async (tx) => {
      const cu = await this.khoa(tx, actor, id, version);
      await tx
        .update(hoaDonThang)
        .set({ deletedAt: new Date(), version: cu.version + 1, updatedBy: actor.id })
        .where(eq(hoaDonThang.id, id));
      await this.audit.record(
        { actor, action: 'hoa_don_thang.xoa', entity: 'fin.hoa_don_thang', entityId: id, before: cu, ctx }, // prettier-ignore
        tx,
      );
      return { hoa_don_thang: null, tinh_lai: await this.tinhLai(tx, actor, cu, ctx) };
    });
  }
}

const daCo = () =>
  new ProblemError(
    409,
    'hoa_don_thang_da_co',
    'Khách đã có số hóa đơn của tháng này. Hãy sửa dòng đã có.',
  );
