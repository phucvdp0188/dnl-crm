/**
 * Hóa đơn phát sinh tháng (`HoaDonThang`, `Api.js:618`, `Billing.js:hd_khongPS_`): số hóa đơn đầu vào, đầu ra
 * của một khách trong một tháng — đầu vào của phí bậc thang. Mỗi lần lưu, xóa hoặc đánh dấu
 * "không phát sinh" thì tính lại công nợ của khách trong kỳ đó ngay trong cùng transaction
 * (ADR-007 mục 5), nên công nợ không lệch số hóa đơn.
 */
import { Inject, Injectable } from '@nestjs/common';
import { dich_vu_dang_hieu_luc } from '@dnl/domain';
import { and, desc, eq, gte, inArray, isNull, lte, sql } from 'drizzle-orm';
import { z } from 'zod';
import { AuditService, type RequestContext } from '../audit/audit.service.js';
import { can, type UserActor } from '../auth/actor.js';
import {
  invalid,
  KH_COLS,
  khachTrongPhamVi,
  notFound,
  outOfScope,
  tenNguoiDung,
  text,
} from '../common/chung.js';
import { nextCode } from '../common/code-sequence.js';
import { ProblemError } from '../common/problem.js';
import { chiKeToan } from '../ho-so/chung.js';
import { versionConflict } from '../common/version.js';
import { DB, type Db, type DbOrTx } from '../db/client.js';
import { dichVu, hoaDonThang, khachHang, khDichVu } from '../db/schema/index.js';
import { ScopeService } from '../scope/scope.service.js';
import { tinhLaiKhach, type KetQuaTinhLai } from './lap-phi.js';

/** `Auth.js:433`: `HoaDonThang` chỉ mảng Kế toán (và Admin, tài khoản không giới hạn mảng) được xem, ghi. */
const chiHoaDonThang = (actor: UserActor) => chiKeToan(actor, 'Hóa đơn phát sinh tháng');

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

export const MissingInvoiceQuery = z.object({ ky: KY_THANG });
export const MarkNoInvoiceBody = z.strictObject({
  ky: KY_THANG,
  khach_hang_ids: z.array(z.uuid()).min(1).max(200),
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
    chiHoaDonThang(actor);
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

  /**
   * `hd_thieu_`: khách đang hợp tác, có dịch vụ tính phí bậc thang (không có mức phí riêng) còn hiệu lực trong
   * tháng mà chưa nhập hóa đơn tháng.
   */
  async missing(actor: UserActor, ky: string) {
    chiHoaDonThang(actor);
    const khach = await this.db
      .select({
        id: khachHang.id,
        code: khachHang.code,
        tenDn: khachHang.tenDn,
        mst: khachHang.mst,
        nv: khachHang.nvPhuTrach,
      })
      .from(khachHang)
      .where(
        and(
          khachTrongPhamVi(this.scope, actor),
          eq(khachHang.trangThai, 'dang_hop_tac'),
          sql`not exists (select 1 from fin.hoa_don_thang h where h.deleted_at is null
            and h.khach_hang_id = crm.khach_hang.id and h.ky = ${ky})`,
        ),
      );
    if (!khach.length) return { rows: [] };
    const dv = await this.db
      .select()
      .from(khDichVu)
      .where(
        and(
          isNull(khDichVu.deletedAt),
          inArray(
            khDichVu.khachHangId,
            khach.map((k) => k.id),
          ),
        ),
      );
    // Cách tính phí lấy từ dòng danh mục mặc định của mã (`dv_catalog_`).
    const maDv = [...new Set(dv.map((d) => d.maDv))];
    const bac = new Set<string>();
    if (maDv.length) {
      const dong = await this.db
        .select({ ma: dichVu.maDv, cach: dichVu.cachTinhPhi })
        .from(dichVu)
        .where(and(isNull(dichVu.deletedAt), inArray(dichVu.maDv, maDv)))
        .orderBy(
          sql`(${dichVu.khachHangId} is null and ${dichVu.linhVuc} is null) desc`,
          sql`length(${dichVu.code})`,
          dichVu.code,
        );
      const daXet = new Set<string>();
      for (const d of dong) {
        if (daXet.has(d.ma)) continue;
        daXet.add(d.ma);
        if (d.cach === 'bac_thang') bac.add(d.ma);
      }
    }
    const can_nhap = new Set(
      dich_vu_dang_hieu_luc(
        dv.map((d) => ({
          khach_hang_id: d.khachHangId,
          ma_dv: d.maDv,
          trang_thai: d.trangThai,
          tu_ngay: d.tuNgay,
          den_ngay: d.denNgay,
          phi_rieng: Number(d.mucPhiRieng ?? 0),
        })),
        `${ky}-28`,
      )
        .filter((d) => !(d.phi_rieng > 0) && bac.has(d.ma_dv))
        .map((d) => d.khach_hang_id),
    );
    const thieu = khach.filter((k) => can_nhap.has(k.id));
    const ten = await tenNguoiDung(
      this.db,
      thieu.map((k) => k.nv),
    );
    return {
      rows: thieu
        .sort((a, b) => (a.tenDn ?? '').localeCompare(b.tenDn ?? '', 'vi'))
        .map((k) => ({
          khach_hang_id: k.id,
          khach_hang_code: k.code,
          ten_khach_hang: k.tenDn,
          mst: k.mst,
          ten_nv_phu_trach: ten(k.nv),
        })),
    };
  }

  /**
   * `hd_khongPS_`: ghi "không phát sinh" (0 hóa đơn) cho nhiều khách rồi tính lại phí. Khách đã có số liệu
   * của tháng thì bỏ qua, nên chạy lại không đổi gì. Một khách ngoài phạm vi: 403, không ghi dòng nào.
   */
  async markNone(
    tx: DbOrTx,
    actor: UserActor,
    input: z.infer<typeof MarkNoInvoiceBody>,
    ctx: RequestContext,
  ) {
    chiHoaDonThang(actor);
    let so_khach = 0;
    for (const id of [...new Set(input.khach_hang_ids)].sort()) {
      await this.scope.assertCustomer(actor, khachHang, KH_COLS, id, tx);
      const [kh] = await tx
        .select({ id: khachHang.id })
        .from(khachHang)
        .where(and(eq(khachHang.id, id), isNull(khachHang.deletedAt)));
      if (!kh) throw outOfScope('Bạn không có quyền với khách hàng này.');
      const [co] = await tx
        .select({ id: hoaDonThang.id })
        .from(hoaDonThang)
        .where(
          and(
            eq(hoaDonThang.khachHangId, id),
            eq(hoaDonThang.ky, input.ky),
            isNull(hoaDonThang.deletedAt),
          ),
        );
      if (co) continue;
      const [row] = await tx
        .insert(hoaDonThang)
        .values({
          code: await nextCode(tx, 'fin.hoa_don_thang'),
          khachHangId: id,
          ky: input.ky,
          soHdDauVao: 0,
          soHdDauRa: 0,
          tongTienDauVao: '0',
          tongTienDauRa: '0',
          thueGtgtDauVao: '0',
          thueGtgtDauRa: '0',
          khongPhatSinh: true,
          ghiChu: 'Không phát sinh',
          createdBy: actor.id,
          updatedBy: actor.id,
        })
        .onConflictDoNothing()
        .returning();
      if (!row) continue;
      so_khach++;
      await this.audit.record(
        { actor, action: 'hoa_don_thang.tao', entity: 'fin.hoa_don_thang', entityId: row.id, after: row, ctx }, // prettier-ignore
        tx,
      );
      await this.tinhLai(tx, actor, row, ctx);
    }
    return { so_khach };
  }

  async create(
    tx: DbOrTx,
    actor: UserActor,
    input: z.infer<typeof MonthlyInvoiceCreateBody>,
    ctx: RequestContext,
  ): Promise<HoaDonThangKetQua> {
    chiHoaDonThang(actor);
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
