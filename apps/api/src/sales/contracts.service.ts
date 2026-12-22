/**
 * Hợp đồng. Tạo từ `:accept` và từ đơn hàng; ở đây là xem, sửa, kích hoạt (có điều kiện, hệ cũ
 * không kiểm) và thanh lý (`Links.js:link_liquidate_`).
 */
import {
  den_ngay_mac_dinh,
  ENUM_NGHIEP_VU,
  kiem_kich_hoat_hop_dong,
  ngay_viet_nam,
  type LoaiHopDong,
} from '@dnl/domain';
import { Inject, Injectable } from '@nestjs/common';
import { and, eq, ilike, isNull, ne, or, sql } from 'drizzle-orm';
import { z } from 'zod';
import { KhachTtQuery, kiemNv, locKhachTt, locNv, MangQuery, NvQuery } from '../common/khach-tt.js';
import { AuditService, type RequestContext } from '../audit/audit.service.js';
import type { UserActor } from '../auth/actor.js';
import {
  invalid,
  khachTrongPhamVi,
  khoaGhi,
  like,
  mangCuaActor,
  maEnum,
  ngay,
  notFound,
  outOfScope,
  text,
  tienVnd,
} from '../common/chung.js';
import { raApi, vaoCot } from '../common/cot.js';
import { moiNhatTruoc, truocCursor } from '../common/cursor-ma.js';
import { pageQuery, paginate } from '../common/cursor.js';
import { chiNhanVien } from '../common/du-lieu.js';
import { ProblemError } from '../common/problem.js';
import { versionConflict } from '../common/version.js';
import { DB, type Db, type DbOrTx } from '../db/client.js';
import { hopDong, khachHang } from '../db/schema/index.js';
import { mangHopDong } from '../scope/mang-sql.js';
import { ScopeService } from '../scope/scope.service.js';
import { kiemThamChieuTep } from '../tep/tham-chieu.js';
import { taoHopDongNhap } from './hop-dong-moi.js';

const E = ENUM_NGHIEP_VU;

const fields = {
  so_hd: text(100),
  loai_hd: maEnum(E.LOAI_HD.ma),
  mau_vb: maEnum(E.MAU_VB_HOP_DONG.ma),
  xet_rang: text(4000),
  ngay_ky: ngay,
  tu_ngay: ngay,
  den_ngay: ngay,
  gia_tri: tienVnd,
  link_file: text(1000),
  link_ban_ky: text(1000),
  ghi_chu: text(2000),
  cach_tinh_gia: z.enum(['tron_goi', 'theo_thang']).optional(),
};
export const ContractPatchBody = z.strictObject(fields);

/** Tạo hợp đồng trực tiếp, không qua đơn hay báo giá (S55). Luôn là Nháp, số do hệ thống cấp. */
export const ContractCreateBody = z.strictObject({
  khach_hang_id: z.uuid(),
  loai_hd: z.enum(E.LOAI_HD.ma as [string, ...string[]]).default('dich_vu_ke_toan'),
  mau_vb: maEnum(E.MAU_VB_HOP_DONG.ma),
  xet_rang: text(4000),
  ngay_ky: z.iso.date().optional(),
  tu_ngay: z.iso.date().optional(),
  den_ngay: z.iso.date().optional(),
  gia_tri: z.number().int().min(0).max(999_999_999_999_999).default(0),
  cach_tinh_gia: z.enum(['tron_goi', 'theo_thang']).default('tron_goi'),
  ghi_chu: text(2000),
});
/** Hợp đồng đã rời Nháp chỉ sửa được các trường này. */
const SUA_SAU_NHAP = new Set(['link_file', 'link_ban_ky', 'ghi_chu']);

export const LiquidateBody = z.strictObject({
  ngay_thanh_ly: z.iso.date().optional(),
  ly_do: z.string().trim().min(1).max(2000),
});

export const ContractQuery = z.object({
  q: z.string().trim().max(100).optional(),
  trang_thai: z.enum(E.TT_HD.ma as [string, ...string[]]).optional(),
  khach_hang_id: z.uuid().optional(),
  loai_hd: z.enum(E.LOAI_HD.ma as [string, ...string[]]).optional(),
  cach_tinh_gia: z.enum(['tron_goi', 'theo_thang']).optional(),
  /** Chỉ hợp đồng của khách có trạng thái đang tính (như Tổng quan). */
  khach_tt: KhachTtQuery.optional(),
  /** Chỉ hợp đồng của khách do nhân viên này phụ trách (kế toán hoặc pháp lý); trong cây của người gọi. */
  nv: NvQuery.optional(),
  /** Cộng thêm bộ lọc mảng (như Tổng quan). */
  mang: MangQuery.optional(),
  ...pageQuery,
});

type HopDong = typeof hopDong.$inferSelect;

@Injectable()
export class ContractsService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly scope: ScopeService,
    private readonly audit: AuditService,
  ) {}

  private trongPhamVi(actor: UserActor) {
    chiNhanVien(actor);
    return and(
      isNull(hopDong.deletedAt),
      this.scope.khachCondition(actor, sql`sales.hop_dong.khach_hang_id`),
      mangHopDong(mangCuaActor(actor)),
    )!;
  }

  private async find(actor: UserActor, id: string, tx: DbOrTx, lock = false): Promise<HopDong> {
    const query = tx
      .select()
      .from(hopDong)
      .where(and(eq(hopDong.id, id), this.trongPhamVi(actor)));
    const [row] = await (lock ? query.for('update') : query);
    if (!row) throw notFound('Không tìm thấy hợp đồng hoặc bạn không có quyền.');
    return row;
  }

  /** Cho module file (ADR-003): bản ghi trong phạm vi và khách của nó. */
  async choTep(tx: DbOrTx, actor: UserActor, id: string) {
    const row = await this.find(actor, id, tx);
    return { khach_hang_id: row.khachHangId, khong_tai: null };
  }

  private async khoa(actor: UserActor, id: string, version: number, tx: DbOrTx) {
    const cur = await this.find(actor, id, tx, true);
    if (cur.version !== version) throw versionConflict();
    return cur;
  }

  /** Hợp đồng vừa tạo trong cùng transaction: người tạo đã được kiểm quyền với đơn. */
  async vuaTao(tx: DbOrTx, id: string) {
    const [row] = await tx.select().from(hopDong).where(eq(hopDong.id, id));
    return this.view(tx, row!);
  }

  private async view(tx: DbOrTx, row: HopDong) {
    const [kh] = row.khachHangId
      ? await tx
          .select({ code: khachHang.code, ten: khachHang.tenDn })
          .from(khachHang)
          .where(eq(khachHang.id, row.khachHangId))
      : [];
    return {
      ...raApi(row, ['gia_tri']),
      id: row.id,
      version: row.version,
      ma_khach_hang: kh?.code ?? null,
      ten_khach_hang: kh?.ten ?? null,
    };
  }

  async list(actor: UserActor, query: z.infer<typeof ContractQuery>) {
    const q = query.q ? like(query.q) : undefined;
    await kiemNv(this.scope, this.db, actor, query.nv);
    const rows = await this.db
      .select({ hd: hopDong, maKh: khachHang.code, tenKh: khachHang.tenDn })
      .from(hopDong)
      .leftJoin(khachHang, eq(khachHang.id, hopDong.khachHangId))
      .where(
        and(
          this.trongPhamVi(actor),
          query.mang ? mangHopDong(query.mang) : undefined,
          locNv(hopDong.khachHangId, query.nv),
          q
            ? or(ilike(hopDong.code, q), ilike(hopDong.soHd, q), ilike(khachHang.tenDn, q))
            : undefined,
          query.trang_thai ? eq(hopDong.trangThai, query.trang_thai) : undefined,
          query.khach_hang_id ? eq(hopDong.khachHangId, query.khach_hang_id) : undefined,
          query.loai_hd ? eq(hopDong.loaiHd, query.loai_hd) : undefined,
          query.cach_tinh_gia ? eq(hopDong.cachTinhGia, query.cach_tinh_gia) : undefined,
          locKhachTt(hopDong.khachHangId, query.khach_tt),
          truocCursor(hopDong.code, query.cursor),
        ),
      )
      .orderBy(...moiNhatTruoc(hopDong.code))
      .limit(query.limit + 1);
    const page = paginate(
      rows.map((r) => ({ ...r, code: r.hd.code })),
      query.limit,
    );
    return {
      rows: page.rows.map(({ hd, maKh, tenKh }) => ({
        ...raApi(hd, ['gia_tri']),
        ma_khach_hang: maKh,
        ten_khach_hang: tenKh,
      })),
      next_cursor: page.next_cursor,
    };
  }

  /** `POST /v1/contracts`: khách phải trong phạm vi của người tạo; nhật ký `hop_dong.tao`. */
  async create(
    tx: DbOrTx,
    actor: UserActor,
    input: z.infer<typeof ContractCreateBody>,
    ctx: RequestContext,
  ) {
    chiNhanVien(actor);
    const [kh] = await tx
      .select({ id: khachHang.id })
      .from(khachHang)
      .where(and(eq(khachHang.id, input.khach_hang_id), khachTrongPhamVi(this.scope, actor)));
    if (!kh) throw outOfScope('Bạn không có quyền với khách hàng này.');
    const homNay = ngay_viet_nam();
    const tuNgay = input.tu_ngay ?? homNay;
    const denNgay = input.den_ngay ?? den_ngay_mac_dinh(tuNgay, input.loai_hd as LoaiHopDong);
    if (tuNgay > denNgay) throw invalid('Từ ngày phải trước đến ngày.');
    const row = await taoHopDongNhap(tx, this.audit, {
      actor,
      ctx,
      khachHangId: kh.id,
      baoGiaId: null,
      donHangId: null,
      loai: input.loai_hd as LoaiHopDong,
      ngayKy: input.ngay_ky ?? homNay,
      tuNgay,
      denNgay,
      giaTri: input.gia_tri,
      ghiChu: input.ghi_chu ?? undefined,
      mauVb: input.mau_vb ?? null,
      xetRang: input.xet_rang ?? null,
      cachTinhGia: input.cach_tinh_gia,
    });
    return this.view(tx, row);
  }

  async get(actor: UserActor, id: string, tx: DbOrTx = this.db) {
    return this.view(tx, await this.find(actor, id, tx));
  }

  private async ghi(
    tx: DbOrTx,
    actor: UserActor,
    cur: HopDong,
    patch: Partial<typeof hopDong.$inferInsert>,
    action: string,
    ctx: RequestContext,
  ) {
    const [row] = await tx
      .update(hopDong)
      .set({ ...patch, version: cur.version + 1, updatedAt: new Date(), updatedBy: actor.id })
      .where(eq(hopDong.id, cur.id))
      .returning();
    await this.audit.record(
      { actor, action, entity: 'sales.hop_dong', entityId: cur.id, before: cur, after: row, ctx },
      tx,
    );
    return this.view(tx, row!);
  }

  async update(
    actor: UserActor,
    id: string,
    version: number,
    input: z.infer<typeof ContractPatchBody>,
    ctx: RequestContext,
  ) {
    return this.db.transaction(async (tx) => {
      const cur = await this.khoa(actor, id, version, tx);
      const doi = Object.entries(input).filter(([, v]) => v !== undefined);
      if (cur.trangThai !== 'nhap' && doi.some(([k]) => !SUA_SAU_NHAP.has(k))) {
        throw new ProblemError(
          409,
          'hop_dong_khong_sua',
          'Hợp đồng đã qua Nháp, chỉ sửa được ghi chú và đường dẫn file.',
        );
      }
      const tu = input.tu_ngay === undefined ? cur.tuNgay : input.tu_ngay;
      const den = input.den_ngay === undefined ? cur.denNgay : input.den_ngay;
      if (tu && den && tu > den) throw invalid('Từ ngày phải trước đến ngày.');
      // File tải lên chỉ dùng cho bản ký; `link_file` vẫn là link thường.
      await kiemThamChieuTep(tx, 'hop_dong', id, [input.link_ban_ky]);
      await kiemThamChieuTep(tx, 'hop_dong', null, [input.link_file]);
      return this.ghi(
        tx,
        actor,
        cur,
        vaoCot<typeof hopDong.$inferInsert>(input, ['gia_tri']),
        'hop_dong.sua',
        ctx,
      );
    });
  }

  /** Nháp → Hiệu lực. */
  async activate(tx: DbOrTx, actor: UserActor, id: string, version: number, ctx: RequestContext) {
    const cur = await this.khoa(actor, id, version, tx);
    await khoaGhi(tx, 'hop_dong.so');
    const [trung] = cur.soHd
      ? await tx
          .select({ id: hopDong.id })
          .from(hopDong)
          .where(and(isNull(hopDong.deletedAt), eq(hopDong.soHd, cur.soHd), ne(hopDong.id, id)))
          .limit(1)
      : [];
    const [kh] = cur.khachHangId
      ? await tx
          .select({ id: khachHang.id })
          .from(khachHang)
          .where(and(eq(khachHang.id, cur.khachHangId), isNull(khachHang.deletedAt)))
      : [];
    kiem_kich_hoat_hop_dong({
      trang_thai: cur.trangThai,
      co_khach: !!kh,
      so_hd: cur.soHd,
      trung_so: !!trung,
      ngay_ky: cur.ngayKy,
      tu_ngay: cur.tuNgay,
      den_ngay: cur.denNgay,
      gia_tri: cur.giaTri === null ? null : Number(cur.giaTri),
      hom_nay: ngay_viet_nam(),
    });
    return this.ghi(tx, actor, cur, { trangThai: 'hieu_luc' }, 'hop_dong.kich_hoat', ctx);
  }

  async liquidate(
    tx: DbOrTx,
    actor: UserActor,
    id: string,
    version: number,
    input: z.infer<typeof LiquidateBody>,
    ctx: RequestContext,
  ) {
    const cur = await this.khoa(actor, id, version, tx);
    if (cur.trangThai === 'thanh_ly') {
      throw new ProblemError(409, 'hop_dong_da_thanh_ly', 'Hợp đồng đã thanh lý.');
    }
    const ngayTl = input.ngay_thanh_ly ?? ngay_viet_nam();
    if (cur.ngayKy && ngayTl < cur.ngayKy) throw invalid('Ngày thanh lý không được trước ngày ký.');
    return this.ghi(
      tx,
      actor,
      cur,
      { trangThai: 'thanh_ly', ngayThanhLy: ngayTl, lyDoThanhLy: input.ly_do },
      'hop_dong.thanh_ly',
      ctx,
    );
  }
}
