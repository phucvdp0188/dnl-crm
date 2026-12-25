/**
 * Bàn giao hồ sơ cho khách (`Handover.js`): Nháp → Đã bàn giao. Danh mục gợi ý từ mẫu và dữ liệu khách,
 * sửa được từng dòng. Xác nhận bàn giao không đụng việc nội bộ (`cong_viec`).
 */
import { chuan_dong_ho_so, goi_y_ho_so, ngay_viet_nam, nhan_enum } from '@dnl/domain';
import { Inject, Injectable } from '@nestjs/common';
import { and, asc, eq, isNull, ne, or, sql } from 'drizzle-orm';
import { z } from 'zod';
import { AuditService, type RequestContext } from '../audit/audit.service.js';
import type { UserActor } from '../auth/actor.js';
import { KH_COLS, notFound, tenNguoiDung, text, uuidRef } from '../common/chung.js';
import { nextCode } from '../common/code-sequence.js';
import { pageQuery, paginate } from '../common/cursor.js';
import { chiNhanVien } from '../common/du-lieu.js';
import { ProblemError } from '../common/problem.js';
import { versionConflict } from '../common/version.js';
import { DB, type Db, type DbOrTx } from '../db/client.js';
import { banGiaoKh, khachHang, khDichVu } from '../db/schema/index.js';
import { ScopeService } from '../scope/scope.service.js';
import { kiemThamChieuTep } from '../tep/tham-chieu.js';
import { canCoQuyen, nhanVienDangLam, sauCursor, thuTuMoi } from './chung.js';
import { duLieuHoSoKhach } from './du-lieu.js';
import { MauBanGiaoService } from './mau-ban-giao.service.js';

const LY_DO = [
  'ket_thuc_hop_dong',
  'khach_tu_lam_ke_toan',
  'chuyen_sang_don_vi_khac',
  'ban_giao_dinh_ky',
  'khach_yeu_cau',
  'khac',
] as const;

const ky = z
  .string()
  .trim()
  .regex(/^(\d{4}(-(0[1-9]|1[0-2])|-Q[1-4])?)?$/, 'Kỳ phải dạng 2026, 2026-09 hoặc 2026-Q3.')
  .nullable()
  .transform((v) => v || null)
  .optional();

const o = z.string().max(400).default('');
const dong = z.strictObject({
  nhom: o,
  ten_ho_so: o,
  ky_nam: o,
  so_luong: o,
  don_vi: o,
  hinh_thuc: o,
  ghi_chu: o,
});

const noiDung = {
  ly_do: z.enum(LY_DO).optional(),
  ngay_ban_giao: z.iso.date().optional(),
  tu_ky: ky,
  den_ky: ky,
  nguoi_giao: uuidRef,
  ben_nhan: text(200),
  chuc_vu_nhan: text(100),
  sdt_nhan: text(50),
  chi_tiet: z.array(dong).max(300).optional(),
  cam_ket: text(4000),
  ghi_chu: text(2000),
};

export const CustomerHandoverBody = z.strictObject({ ...noiDung, khach_hang_id: z.uuid() });
export const CustomerHandoverPatch = z.strictObject({ ...noiDung, file_ky: text(500) });
export const CompleteBody = z.strictObject({
  thanh_ly: z.boolean().optional(),
  ket_thuc_dich_vu: z.boolean().optional(),
  file_ky: text(500),
});
export const SuggestionQuery = z.object({
  khach_hang_id: z.uuid(),
  tu_ky: ky,
  den_ky: ky,
});
export const CustomerHandoverQuery = z.object({
  khach_hang_id: z.uuid().optional(),
  trang_thai: z.enum(['nhap', 'da_ban_giao']).optional(),
  ...pageQuery,
});

type Row = typeof banGiaoKh.$inferSelect;

@Injectable()
export class BanGiaoKhService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly scope: ScopeService,
    private readonly audit: AuditService,
    private readonly mau: MauBanGiaoService,
  ) {}

  private quyenXem(actor: UserActor): void {
    chiNhanVien(actor);
    canCoQuyen(actor, 'KH_XEM');
  }

  private quyenGhi(actor: UserActor): void {
    chiNhanVien(actor);
    canCoQuyen(actor, 'BG_KH');
  }

  private dieuKien(actor: UserActor) {
    return this.scope.khachCondition(actor, sql`ops.ban_giao_kh.khach_hang_id`);
  }

  async tim(tx: DbOrTx, actor: UserActor, id: string, khoa = false): Promise<Row> {
    this.quyenXem(actor);
    const q = tx
      .select()
      .from(banGiaoKh)
      .where(and(eq(banGiaoKh.id, id), isNull(banGiaoKh.deletedAt), this.dieuKien(actor)));
    const [row] = khoa ? await q.for('update') : await q;
    if (!row) throw notFound();
    return row;
  }

  async choTep(tx: DbOrTx, actor: UserActor, id: string) {
    const r = await this.tim(tx, actor, id);
    return { khach_hang_id: r.khachHangId, khong_tai: null };
  }

  private async views(tx: DbOrTx, ds: readonly Row[]) {
    const ten = await tenNguoiDung(
      tx,
      ds.flatMap((r) => [r.nguoiGiao, r.nguoiLap]),
    );
    const kh = new Map<string, { code: string; ten: string | null }>();
    for (const id of new Set(ds.map((r) => r.khachHangId))) {
      const [k] = await tx
        .select({ code: khachHang.code, ten: khachHang.tenDn })
        .from(khachHang)
        .where(eq(khachHang.id, id));
      if (k) kh.set(id, k);
    }
    return ds.map((r) => ({
      id: r.id,
      code: r.code,
      version: r.version,
      khach_hang_id: r.khachHangId,
      ma_khach: kh.get(r.khachHangId)?.code ?? null,
      ten_khach: kh.get(r.khachHangId)?.ten ?? null,
      ly_do: r.lyDo,
      ngay_ban_giao: r.ngayBanGiao,
      tu_ky: r.tuKy,
      den_ky: r.denKy,
      nguoi_giao: r.nguoiGiao,
      ten_nguoi_giao: ten(r.nguoiGiao),
      ben_nhan: r.benNhan,
      chuc_vu_nhan: r.chucVuNhan,
      sdt_nhan: r.sdtNhan,
      chi_tiet: r.chiTiet,
      cam_ket: r.camKet,
      trang_thai: r.trangThai!,
      file_ky: r.fileKy,
      nguoi_lap: r.nguoiLap,
      ten_nguoi_lap: ten(r.nguoiLap),
      ngay_lap: r.ngayLap?.toISOString() ?? null,
      ghi_chu: r.ghiChu,
    }));
  }

  private async view(tx: DbOrTx, r: Row) {
    return (await this.views(tx, [r]))[0]!;
  }

  async get(actor: UserActor, id: string) {
    return this.view(this.db, await this.tim(this.db, actor, id));
  }

  async list(actor: UserActor, query: z.infer<typeof CustomerHandoverQuery>) {
    this.quyenXem(actor);
    const rows = await this.db
      .select()
      .from(banGiaoKh)
      .where(
        and(
          isNull(banGiaoKh.deletedAt),
          this.dieuKien(actor),
          query.khach_hang_id ? eq(banGiaoKh.khachHangId, query.khach_hang_id) : undefined,
          query.trang_thai ? eq(banGiaoKh.trangThai, query.trang_thai) : undefined,
          sauCursor(banGiaoKh.code, query.cursor),
        ),
      )
      .orderBy(...thuTuMoi(banGiaoKh.code))
      .limit(query.limit + 1);
    const page = paginate(rows, query.limit);
    return { rows: await this.views(this.db, page.rows), next_cursor: page.next_cursor };
  }

  private kiemKhach(tx: DbOrTx, actor: UserActor, khachId: string) {
    return this.scope.assertCustomer(actor, khachHang, KH_COLS, khachId, tx);
  }

  private async goiYCuaKhach(tx: DbOrTx, khachId: string, tu: string | null, den: string | null) {
    return goi_y_ho_so(
      await this.mau.dangDung(tx),
      await duLieuHoSoKhach(tx, khachId),
      tu ?? '',
      den ?? '',
      (ma) => nhan_enum('HINH_THUC_HS', ma) ?? ma,
    );
  }

  async suggestions(actor: UserActor, query: z.infer<typeof SuggestionQuery>) {
    this.quyenGhi(actor);
    await this.kiemKhach(this.db, actor, query.khach_hang_id);
    return {
      rows: await this.goiYCuaKhach(
        this.db,
        query.khach_hang_id,
        query.tu_ky ?? null,
        query.den_ky ?? null,
      ),
    };
  }

  private ghiNhatKy(
    tx: DbOrTx,
    actor: UserActor,
    action: string,
    before: Row | null,
    after: Row,
    ctx: RequestContext,
  ) {
    return this.audit.record(
      { actor, action, entity: 'ops.ban_giao_kh', entityId: after.id, before, after, ctx },
      tx,
    );
  }

  private async sua(
    tx: DbOrTx,
    actor: UserActor,
    cur: Row,
    patch: Partial<Row>,
    action: string,
    ctx: RequestContext,
  ): Promise<Row> {
    const [row] = await tx
      .update(banGiaoKh)
      .set({ ...patch, version: cur.version + 1, updatedAt: new Date(), updatedBy: actor.id })
      .where(eq(banGiaoKh.id, cur.id))
      .returning();
    await this.ghiNhatKy(tx, actor, action, cur, row!, ctx);
    return row!;
  }

  async create(
    tx: DbOrTx,
    actor: UserActor,
    input: z.infer<typeof CustomerHandoverBody>,
    ctx: RequestContext,
  ) {
    this.quyenGhi(actor);
    await this.kiemKhach(tx, actor, input.khach_hang_id);
    const [kh] = await tx
      .select()
      .from(khachHang)
      .where(and(eq(khachHang.id, input.khach_hang_id), isNull(khachHang.deletedAt)));
    if (!kh) throw new ProblemError(400, 'validation', 'Chọn khách hàng.');
    if (input.nguoi_giao) await nhanVienDangLam(tx, input.nguoi_giao, 'Người bàn giao');
    const chiTiet = input.chi_tiet
      ? chuan_dong_ho_so(input.chi_tiet)
      : await this.goiYCuaKhach(tx, kh.id, input.tu_ky ?? null, input.den_ky ?? null);
    const [row] = await tx
      .insert(banGiaoKh)
      .values({
        code: await nextCode(tx, 'ops.ban_giao_kh'),
        khachHangId: kh.id,
        lyDo: input.ly_do ?? 'ket_thuc_hop_dong',
        ngayBanGiao: input.ngay_ban_giao ?? ngay_viet_nam(),
        tuKy: input.tu_ky ?? null,
        denKy: input.den_ky ?? null,
        nguoiGiao: input.nguoi_giao ?? actor.id,
        benNhan: input.ben_nhan ?? kh.nguoiDaiDien,
        chucVuNhan: input.chuc_vu_nhan ?? 'Giám đốc',
        sdtNhan: input.sdt_nhan ?? kh.sdt,
        chiTiet,
        camKet: input.cam_ket ?? (await this.mau.camKet(tx)),
        trangThai: 'nhap',
        nguoiLap: actor.id,
        ngayLap: new Date(),
        ghiChu: input.ghi_chu ?? null,
        createdBy: actor.id,
        updatedBy: actor.id,
      })
      .returning();
    await this.ghiNhatKy(tx, actor, 'ban_giao_kh.tao', null, row!, ctx);
    return this.view(tx, row!);
  }

  async update(
    tx: DbOrTx,
    actor: UserActor,
    id: string,
    version: number,
    input: z.infer<typeof CustomerHandoverPatch>,
    ctx: RequestContext,
  ) {
    this.quyenGhi(actor);
    const cur = await this.tim(tx, actor, id, true);
    if (cur.version !== version) throw versionConflict();
    if (input.file_ky) await kiemThamChieuTep(tx, 'ban_giao_kh', id, [input.file_ky]);
    if (cur.trangThai !== 'nhap') {
      const khac = Object.entries(input).some(([k, v]) => k !== 'file_ky' && v !== undefined);
      if (khac || input.file_ky === undefined) {
        throw new ProblemError(
          409,
          'da_ban_giao',
          'Biên bản đã bàn giao, chỉ cập nhật được file đã ký.',
        );
      }
      return this.view(
        tx,
        await this.sua(tx, actor, cur, { fileKy: input.file_ky }, 'ban_giao_kh.file_ky', ctx),
      );
    }
    if (input.nguoi_giao) await nhanVienDangLam(tx, input.nguoi_giao, 'Người bàn giao');
    const patch: Partial<Row> = {};
    if (input.ly_do !== undefined) patch.lyDo = input.ly_do;
    if (input.ngay_ban_giao !== undefined) patch.ngayBanGiao = input.ngay_ban_giao;
    if (input.tu_ky !== undefined) patch.tuKy = input.tu_ky;
    if (input.den_ky !== undefined) patch.denKy = input.den_ky;
    if (input.nguoi_giao !== undefined) patch.nguoiGiao = input.nguoi_giao;
    if (input.ben_nhan !== undefined) patch.benNhan = input.ben_nhan;
    if (input.chuc_vu_nhan !== undefined) patch.chucVuNhan = input.chuc_vu_nhan;
    if (input.sdt_nhan !== undefined) patch.sdtNhan = input.sdt_nhan;
    if (input.chi_tiet !== undefined) patch.chiTiet = chuan_dong_ho_so(input.chi_tiet);
    if (input.cam_ket !== undefined) patch.camKet = input.cam_ket;
    if (input.ghi_chu !== undefined) patch.ghiChu = input.ghi_chu;
    if (input.file_ky !== undefined) patch.fileKy = input.file_ky;
    return this.view(tx, await this.sua(tx, actor, cur, patch, 'ban_giao_kh.sua', ctx));
  }

  remove(actor: UserActor, id: string, version: number, ctx: RequestContext) {
    return this.db.transaction(async (tx) => {
      this.quyenGhi(actor);
      const cur = await this.tim(tx, actor, id, true);
      if (cur.version !== version) throw versionConflict();
      if (cur.trangThai !== 'nhap') {
        throw new ProblemError(409, 'da_ban_giao', 'Chỉ xóa được biên bản nháp.');
      }
      await this.sua(tx, actor, cur, { deletedAt: new Date() }, 'ban_giao_kh.xoa', ctx);
    });
  }

  async complete(
    tx: DbOrTx,
    actor: UserActor,
    id: string,
    version: number,
    input: z.infer<typeof CompleteBody>,
    ctx: RequestContext,
  ) {
    this.quyenGhi(actor);
    const cur = await this.tim(tx, actor, id, true);
    if (cur.version !== version) throw versionConflict();
    if (cur.trangThai !== 'nhap') {
      throw new ProblemError(409, 'da_ban_giao', 'Biên bản đã xác nhận bàn giao.');
    }
    if (!chuan_dong_ho_so(cur.chiTiet).length) {
      throw new ProblemError(400, 'chua_co_ho_so', 'Biên bản chưa có hồ sơ nào.');
    }
    if (input.thanh_ly || input.ket_thuc_dich_vu) canCoQuyen(actor, 'KH_SUA');
    if (input.file_ky) await kiemThamChieuTep(tx, 'ban_giao_kh', id, [input.file_ky]);
    const row = await this.sua(
      tx,
      actor,
      cur,
      {
        trangThai: 'da_ban_giao',
        ...(input.file_ky ? { fileKy: input.file_ky } : {}),
      },
      'ban_giao_kh.ban_giao',
      ctx,
    );
    const thanhLy = input.thanh_ly ? await this.thanhLy(tx, actor, cur.khachHangId, ctx) : false;
    const soDichVu = input.ket_thuc_dich_vu
      ? await this.ketThucDichVu(tx, actor, cur.khachHangId, cur.ngayBanGiao, ctx)
      : 0;
    return {
      ...(await this.view(tx, row)),
      ket_qua: { thanh_ly: thanhLy, ket_thuc_dich_vu: soDichVu },
    };
  }

  private async thanhLy(tx: DbOrTx, actor: UserActor, khachId: string, ctx: RequestContext) {
    const [kh] = await tx.select().from(khachHang).where(eq(khachHang.id, khachId)).for('update');
    const [row] = await tx
      .update(khachHang)
      .set({
        trangThai: 'da_thanh_ly',
        version: kh!.version + 1,
        updatedAt: new Date(),
        updatedBy: actor.id,
      })
      .where(eq(khachHang.id, khachId))
      .returning();
    await this.audit.record(
      {
        actor,
        action: 'khach_hang.thanh_ly',
        entity: 'crm.khach_hang',
        entityId: khachId,
        before: kh,
        after: row,
        ctx,
      },
      tx,
    );
    return true;
  }

  private async ketThucDichVu(
    tx: DbOrTx,
    actor: UserActor,
    khachId: string,
    ngay: string,
    ctx: RequestContext,
  ): Promise<number> {
    const ds = await tx
      .select()
      .from(khDichVu)
      .where(
        and(
          eq(khDichVu.khachHangId, khachId),
          isNull(khDichVu.deletedAt),
          or(isNull(khDichVu.trangThai), ne(khDichVu.trangThai, 'ket_thuc')),
        ),
      )
      .orderBy(asc(khDichVu.code))
      .for('update');
    for (const dv of ds) {
      const [row] = await tx
        .update(khDichVu)
        .set({
          trangThai: 'ket_thuc',
          denNgay: ngay,
          version: dv.version + 1,
          updatedAt: new Date(),
          updatedBy: actor.id,
        })
        .where(eq(khDichVu.id, dv.id))
        .returning();
      await this.audit.record(
        {
          actor,
          action: 'kh_dich_vu.ket_thuc',
          entity: 'crm.kh_dich_vu',
          entityId: dv.id,
          before: dv,
          after: row,
          ctx,
        },
        tx,
      );
    }
    return ds.length;
  }
}
