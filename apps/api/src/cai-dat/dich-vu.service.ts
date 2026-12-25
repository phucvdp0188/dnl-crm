/**
 * Dịch vụ & bảng giá (`CH_DichVu`, S53): `CAIDAT` ghi. Dòng có `khach_hang_id` là giá riêng của một khách
 * (`Billing.js:bestMatch_`) nên cần thêm `KH_PHI` (C2, S35). `ma_dv`, khách và lĩnh vực là danh tính của dòng,
 * không đổi bằng PATCH. Không xóa cứng; giá mới chỉ áp cho lần lập sau (phí, báo giá, đơn đã lập giữ giá cũ).
 */
import { ENUM_NGHIEP_VU } from '@dnl/domain';
import { Inject, Injectable } from '@nestjs/common';
import { and, asc, eq, ilike, isNull, or, sql } from 'drizzle-orm';
import { z } from 'zod';
import { AuditService, type RequestContext } from '../audit/audit.service.js';
import { can, type UserActor } from '../auth/actor.js';
import { daGui, khoaGhi, like, maEnum, notFound, text, tienVnd } from '../common/chung.js';
import { raApi, vaoCot } from '../common/cot.js';
import { chiNhanVien } from '../common/du-lieu.js';
import { ProblemError } from '../common/problem.js';
import { versionConflict } from '../common/version.js';
import { DB, type Db, type DbOrTx } from '../db/client.js';
import { dichVu, doiTac, khachHang } from '../db/schema/index.js';
import { sanitize } from '../serialize/sanitize.js';
import { maChuaDungDichVu } from './ma.js';

const E = ENUM_NGHIEP_VU;
const so = (min = 0, max = 100_000) => z.number().int().min(min).max(max).nullable().optional();

const truong = {
  ten_dv: z.string().trim().min(1).max(300),
  nhom_dv: maEnum(E.NHOM_DV.ma),
  cach_tinh_phi: maEnum(E.CACH_TINH.ma),
  don_gia: tienVnd,
  chu_ky_thu: maEnum(E.CHU_KY_THU.ma),
  kich_hoat: z.boolean().optional(),
  don_gia_nhap: tienVnd,
  doi_tac_code: text(50),
  thue_vat_ban: maEnum(E.VAT.ma),
  loai_sp: maEnum(E.LOAI_SP.ma),
  thoi_han_thang: so(0, 600),
  goi_so_luong: so(0, 1_000_000),
  nha_cung_cap: text(200),
  ho_so_can_chuan_bi: text(4000),
  dvt: text(50),
  mo_ta: text(4000),
  tv_de_xuat: text(4000),
  tv_luu_y: text(4000),
  tv_cong_viec: text(4000),
  tv_noi_nop: text(1000),
  tv_cam_ket_hoan: maEnum(E.CAM_KET_HOAN.ma),
  hd_xet_rang: text(4000),
  tg_tu: so(0, 10_000),
  tg_den: so(0, 10_000),
  tg_don_vi: maEnum(E.TG_DONVI.ma),
  tg_hien_ngay: z.boolean().nullable().optional(),
  tg_ghi_chu: text(1000),
  cach_ban: maEnum(E.CACH_BAN.ma),
  hh_gioi_thieu: text(50),
  hoa_hong_nv: tienVnd,
  gioi_thieu_bg: text(4000),
  thu_tu: so(0, 1_000_000),
};

export const DichVuCreateBody = z.strictObject({
  ...truong,
  ma_dv: z.string().trim().min(1).max(50),
  khach_hang_id: z.uuid().nullable().optional(),
  linh_vuc: maEnum(E.LINH_VUC.ma),
});
/** Danh tính (`ma_dv`, khách, lĩnh vực) không đổi bằng PATCH. */
export const DichVuPatchBody = z.strictObject(
  Object.fromEntries(Object.entries(truong).map(([k, v]) => [k, v.optional()])) as {
    [K in keyof typeof truong]: z.ZodOptional<(typeof truong)[K]>;
  },
);
export const DichVuQuery = z.object({
  nhom_dv: z.enum(E.NHOM_DV.ma as [string, ...string[]]).optional(),
  quan_ly: z.stringbool().optional(),
  q: z.string().trim().max(100).optional(),
  kich_hoat: z.stringbool().optional(),
  khach_hang_id: z.uuid().optional(),
});

const COT_SO = ['don_gia', 'don_gia_nhap', 'hoa_hong_nv'];
type Dong = typeof dichVu.$inferSelect;
const view = (r: Dong) => raApi(r, COT_SO);

@Injectable()
export class DichVuService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly audit: AuditService,
  ) {}

  /** Danh sách cho form soạn báo giá: dòng giá chung đang kích hoạt (không có giá riêng). */
  async listCongKhai(actor: UserActor, nhomDv?: string) {
    chiNhanVien(actor);
    const rows = await this.db
      .select()
      .from(dichVu)
      .where(
        and(
          isNull(dichVu.deletedAt),
          isNull(dichVu.khachHangId),
          isNull(dichVu.linhVuc),
          eq(dichVu.kichHoat, true),
          nhomDv ? eq(dichVu.nhomDv, nhomDv) : undefined,
        ),
      )
      .orderBy(asc(dichVu.maDv));
    return {
      rows: sanitize(
        actor,
        'dich_vu',
        rows.map((r) => ({
          ma_dv: r.maDv,
          ten_dv: r.tenDv,
          nhom_dv: r.nhomDv,
          cach_tinh_phi: r.cachTinhPhi,
          chu_ky_thu: r.chuKyThu,
          don_gia: r.donGia === null ? null : Number(r.donGia),
          thue_vat_ban: r.thueVatBan,
          dvt: r.dvt,
          mo_ta: r.moTa,
          cach_ban: r.cachBan,
          don_gia_nhap: r.donGiaNhap === null ? null : Number(r.donGiaNhap),
          doi_tac_code: r.doiTacCode,
        })),
      ),
    };
  }

  /** Màn quản lý: mọi dòng (cả giá riêng, cả ngừng). Dòng giá riêng khách chỉ hiện cho người có `KH_PHI`. */
  async listQuanLy(actor: UserActor, q: z.infer<typeof DichVuQuery>) {
    chiNhanVien(actor);
    const rows = await this.db
      .select()
      .from(dichVu)
      .where(
        and(
          isNull(dichVu.deletedAt),
          q.nhom_dv ? eq(dichVu.nhomDv, q.nhom_dv) : undefined,
          q.kich_hoat === undefined ? undefined : eq(dichVu.kichHoat, q.kich_hoat),
          q.khach_hang_id ? eq(dichVu.khachHangId, q.khach_hang_id) : undefined,
          can(actor, 'KH_PHI') ? undefined : isNull(dichVu.khachHangId),
          q.q
            ? or(
                ilike(dichVu.maDv, like(q.q)),
                ilike(dichVu.tenDv, like(q.q)),
                ilike(dichVu.code, like(q.q)),
              )
            : undefined,
        ),
      )
      .orderBy(asc(sql`coalesce(${dichVu.thuTu}, 2147483647)`), asc(dichVu.maDv), asc(dichVu.code));
    return { rows: sanitize(actor, 'dich_vu', rows.map(view)) };
  }

  private kiemQuyen(actor: UserActor, khachId: string | null): void {
    if (khachId && !can(actor, 'KH_PHI')) {
      throw new ProblemError(403, 'forbidden', 'Giá riêng của khách cần quyền KH_PHI.');
    }
  }

  private kiemThoiGian(d: { tg_tu?: number | null; tg_den?: number | null }): void {
    if (d.tg_tu != null && d.tg_den != null && d.tg_den < d.tg_tu) {
      throw new ProblemError(400, 'validation', 'Thời gian "đến" không nhỏ hơn "từ".');
    }
  }

  /**
   * `doi_tac_code` là nhà cung cấp mặc định của báo giá, đơn hàng (`CH_DichVu.MaDT`): mã mới ghi phải có trong danh mục
   * đối tác (`Business.js` chặn mã lạ khi lập báo giá).
   */
  private async kiemDoiTac(tx: DbOrTx, ma: string): Promise<void> {
    const [d] = await tx
      .select({ id: doiTac.id })
      .from(doiTac)
      .where(and(eq(doiTac.code, ma), isNull(doiTac.deletedAt)));
    if (!d) throw new ProblemError(400, 'validation', `Không có đối tác ${ma}.`);
  }

  async create(
    tx: DbOrTx,
    actor: UserActor,
    input: z.infer<typeof DichVuCreateBody>,
    ctx: RequestContext,
  ) {
    chiNhanVien(actor);
    const khachId = input.khach_hang_id ?? null;
    this.kiemQuyen(actor, khachId);
    this.kiemThoiGian(input);
    await khoaGhi(tx, 'cai_dat.dich_vu');
    if (input.doi_tac_code) await this.kiemDoiTac(tx, input.doi_tac_code);
    if (khachId) {
      const [k] = await tx
        .select({ id: khachHang.id })
        .from(khachHang)
        .where(and(eq(khachHang.id, khachId), isNull(khachHang.deletedAt)));
      if (!k) throw notFound('Không tìm thấy khách hàng.');
    }
    const linhVuc = input.linh_vuc ?? null;
    const [trung] = await tx
      .select({ id: dichVu.id })
      .from(dichVu)
      .where(
        and(
          eq(dichVu.maDv, input.ma_dv),
          isNull(dichVu.deletedAt),
          khachId ? eq(dichVu.khachHangId, khachId) : isNull(dichVu.khachHangId),
          linhVuc ? eq(dichVu.linhVuc, linhVuc) : isNull(dichVu.linhVuc),
        ),
      );
    if (trung) {
      throw new ProblemError(
        409,
        'trung_dich_vu',
        'Đã có dòng giá cùng mã dịch vụ, khách và lĩnh vực.',
      );
    }
    const [row] = await tx
      .insert(dichVu)
      .values({
        ...(vaoCot<Dong>(input, COT_SO) as typeof dichVu.$inferInsert),
        kichHoat: input.kich_hoat ?? true,
        code: await maChuaDungDichVu(tx),
        createdBy: actor.id,
        updatedBy: actor.id,
      })
      .returning();
    await this.audit.record(
      {
        actor,
        action: 'dich_vu.tao',
        entity: 'sales.dich_vu',
        entityId: row!.id,
        after: view(row!),
        ctx,
      },
      tx,
    );
    return sanitize(actor, 'dich_vu', view(row!));
  }

  private async khoa(tx: DbOrTx, id: string, version: number): Promise<Dong> {
    const [row] = await tx
      .select()
      .from(dichVu)
      .where(and(eq(dichVu.id, id), isNull(dichVu.deletedAt)))
      .for('update');
    if (!row) throw notFound('Không tìm thấy dịch vụ.');
    if (row.version !== version) throw versionConflict();
    return row;
  }

  async update(
    actor: UserActor,
    id: string,
    version: number,
    input: z.infer<typeof DichVuPatchBody>,
    ctx: RequestContext,
  ) {
    chiNhanVien(actor);
    this.kiemThoiGian(input);
    return this.db.transaction(async (tx) => {
      await khoaGhi(tx, 'cai_dat.dich_vu');
      const cu = await this.khoa(tx, id, version);
      this.kiemQuyen(actor, cu.khachHangId);
      const sua = daGui(input);
      this.kiemThoiGian({ tg_tu: sua.tg_tu ?? cu.tgTu, tg_den: sua.tg_den ?? cu.tgDen });
      // Mã lạ có sẵn từ dữ liệu cũ không chặn việc sửa trường khác.
      if (sua.doi_tac_code && sua.doi_tac_code !== cu.doiTacCode) {
        await this.kiemDoiTac(tx, sua.doi_tac_code);
      }
      const [row] = await tx
        .update(dichVu)
        .set({
          ...vaoCot<Dong>(sua, COT_SO),
          version: cu.version + 1,
          updatedAt: new Date(),
          updatedBy: actor.id,
        })
        .where(eq(dichVu.id, id))
        .returning();
      await this.audit.record(
        {
          actor,
          action: 'dich_vu.sua',
          entity: 'sales.dich_vu',
          entityId: id,
          before: view(cu),
          after: view(row!),
          ctx,
        },
        tx,
      );
      return sanitize(actor, 'dich_vu', view(row!));
    });
  }

  /** Xóa mềm. Dòng đã dùng thì nên ngừng (`kich_hoat=false`) hơn là xóa. */
  async remove(actor: UserActor, id: string, version: number, ctx: RequestContext) {
    chiNhanVien(actor);
    await this.db.transaction(async (tx) => {
      await khoaGhi(tx, 'cai_dat.dich_vu');
      const cu = await this.khoa(tx, id, version);
      this.kiemQuyen(actor, cu.khachHangId);
      await tx
        .update(dichVu)
        .set({
          deletedAt: new Date(),
          version: cu.version + 1,
          updatedAt: new Date(),
          updatedBy: actor.id,
        })
        .where(eq(dichVu.id, id));
      await this.audit.record(
        {
          actor,
          action: 'dich_vu.xoa',
          entity: 'sales.dich_vu',
          entityId: id,
          before: view(cu),
          ctx,
        },
        tx,
      );
    });
  }
}
