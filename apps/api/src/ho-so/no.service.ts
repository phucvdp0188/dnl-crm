/**
 * Nợ thuế và nợ BHXH, KPCĐ của khách (menu 22, K08). Còn nợ và trạng thái do máy chủ tính (`Api.js:api_save_`);
 * ghi cần `HS_SUA`. Quy tắc ở `@dnl/domain` `ho-so.ts`.
 */
import {
  dong_bh_chuyen_ky,
  ENUM_VIEC_DINH_KY,
  han_nop_bh,
  la_bhxh,
  tinh_no,
  type Ky,
  type NgayNopBh,
} from '@dnl/domain';
import { Inject, Injectable } from '@nestjs/common';
import { and, eq, gt, isNull, lt, sql, type SQL } from 'drizzle-orm';
import { z } from 'zod';
import { AuditService, type RequestContext } from '../audit/audit.service.js';
import type { UserActor } from '../auth/actor.js';
import { nextCode } from '../common/code-sequence.js';
import { invalid, khoaGhi, ngay, notFound, text, tienVnd } from '../common/chung.js';
import { raApi, vaoCot } from '../common/cot.js';
import { decodeCursor, pageQuery, paginate } from '../common/cursor.js';
import { caiDatChu } from '../common/du-lieu.js';
import { versionConflict } from '../common/version.js';
import { DB, type Db, type DbOrTx } from '../db/client.js';
import { khachHang, noBaoHiem, noThue } from '../db/schema/index.js';
import { kiemThamChieuTep } from '../tep/tham-chieu.js';
import { khachTheoId } from '../gia-han-dich-vu/chung.js';
import { ScopeService } from '../scope/scope.service.js';
import { chiKeToan, khachDeGhi, trungDong } from './chung.js';

export const maLoaiThue = ENUM_VIEC_DINH_KY.LOAI_THUE.ma as [string, ...string[]];
const maTtNo = ENUM_VIEC_DINH_KY.TT_NO.ma as [string, ...string[]];
const maTtNoBh = ENUM_VIEC_DINH_KY.TT_NO_BH.ma as [string, ...string[]];
const maKhoan = ENUM_VIEC_DINH_KY.KHOAN_BH.ma as [string, ...string[]];

const THANG = /^\d{4}-(0[1-9]|1[0-2])$/;
const kyThang = z.string().regex(THANG, 'Kỳ phải dạng YYYY-MM.');
/** Kỳ thuế: tháng, quý, năm hoặc ngày phát sinh (`Db.js:ky_norm_`). */
export const kyThue = z
  .string()
  .regex(
    /^\d{4}(-(0[1-9]|1[0-2])(-(0[1-9]|[12]\d|3[01]))?|-Q[1-4])?$/,
    'Kỳ phải dạng YYYY-MM, YYYY-Qn, YYYY hoặc YYYY-MM-DD.',
  );
const tienCo = z.number().int().min(0).max(999_999_999_999_999);
/** "Kỳ trước mang sang" là thiếu − thừa nên có thể âm. */
const tienCoDau = z
  .number()
  .int()
  .min(-999_999_999_999_999)
  .max(999_999_999_999_999)
  .nullable()
  .optional();

const thueChung = {
  so_da_nop: tienCo.optional(),
  tien_phat: tienCo.optional(),
  han_nop: ngay,
  ghi_chu: text(2000),
};
export const TaxDebtCreateBody = z.strictObject({
  khach_hang_id: z.uuid(),
  loai_thue: z.enum(maLoaiThue),
  ky: kyThue,
  so_phai_nop: tienCo,
  ...thueChung,
});
export const TaxDebtPatchBody = z.strictObject({
  loai_thue: z.enum(maLoaiThue).optional(),
  ky: kyThue.optional(),
  so_phai_nop: tienCo.optional(),
  ...thueChung,
});

const bhChung = {
  so_da_nop: tienCo.optional(),
  so_lao_dong: z.number().int().min(0).max(1_000_000).nullable().optional(),
  han_nop: ngay,
  ky_truoc_no: tienCoDau,
  phat_sinh: tienCoDau,
  tien_lai: tienVnd,
  so_thua: tienVnd,
  quy_luong: tienVnd,
  ma_don_vi: text(50),
  ngay_thong_bao: ngay,
  /** `tep:<id>` của thông báo C12 đã tải lên cho dòng này, hoặc link. */
  file_thong_bao: z.array(z.string().trim().min(1).max(1000)).max(10).optional(),
  ghi_chu: text(2000),
};
export const InsuranceDebtCreateBody = z.strictObject({
  khach_hang_id: z.uuid(),
  ky: kyThang,
  khoan: z.enum(maKhoan).default('bhxh_bhyt_bhtn'),
  so_phai_nop: tienCo,
  ...bhChung,
});
export const InsuranceDebtPatchBody = z.strictObject({
  ky: kyThang.optional(),
  khoan: z.enum(maKhoan).optional(),
  so_phai_nop: tienCo.optional(),
  ...bhChung,
});

const locChung = {
  khach_hang_id: z.uuid().optional(),
  /** Chỉ dòng còn nợ đã quá hạn nộp. */
  qua_han: z.enum(['true', 'false']).optional(),
  ...pageQuery,
};
export const TaxDebtQuery = z.object({
  ...locChung,
  ky: kyThue.optional(),
  loai_thue: z.enum(maLoaiThue).optional(),
  trang_thai: z.enum(maTtNo).optional(),
});
export const InsuranceDebtQuery = z.object({
  ...locChung,
  ky: kyThang.optional(),
  khoan: z.enum(maKhoan).optional(),
  trang_thai: z.enum(maTtNoBh).optional(),
});

const COT_SO_THUE = ['so_phai_nop', 'so_da_nop', 'con_no', 'tien_phat'];
const COT_SO_BH = [
  'so_phai_nop',
  'so_da_nop',
  'con_no',
  'ky_truoc_no',
  'phat_sinh',
  'tien_lai',
  'so_thua',
  'quy_luong',
];
const soTien = (v: string | null | undefined) => Number(v ?? 0);

/** Nguồn chung cho danh sách: mã khách, tên khách kèm theo mỗi dòng. */
async function kemKhach<T extends { khachHangId: string | null }>(
  tx: DbOrTx,
  rows: readonly T[],
  cotSo: readonly string[],
) {
  const kh = await khachTheoId(
    tx,
    rows.map((r) => r.khachHangId),
  );
  return rows.map((r) => ({
    ...raApi(r, cotSo),
    khach_hang_code: kh.get(r.khachHangId!)?.code ?? null,
    ten_khach_hang: kh.get(r.khachHangId!)?.ten_dn ?? null,
  }));
}

const sauCursor = (col: SQL, after: string | undefined) =>
  after ? sql`(length(${col}), ${col}) > (length(${after}), ${after})` : undefined;

@Injectable()
export class NoThueService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly scope: ScopeService,
    private readonly audit: AuditService,
  ) {}

  private trongPhamVi(actor: UserActor): SQL {
    chiKeToan(actor);
    return and(
      isNull(noThue.deletedAt),
      this.scope.khachCondition(actor, sql`fin.no_thue.khach_hang_id`),
    )!;
  }

  private async tim(tx: DbOrTx, actor: UserActor, id: string, khoa = false) {
    const q = tx
      .select()
      .from(noThue)
      .where(and(eq(noThue.id, id), this.trongPhamVi(actor)));
    const [row] = await (khoa ? q.for('update') : q);
    if (!row) throw notFound('Không tìm thấy khoản nợ thuế hoặc bạn không có quyền.');
    return row;
  }

  private async view(tx: DbOrTx, row: typeof noThue.$inferSelect) {
    return (await kemKhach(tx, [row], COT_SO_THUE))[0]!;
  }

  async list(actor: UserActor, q: z.infer<typeof TaxDebtQuery>, homNay: string) {
    const loc = and(
      this.trongPhamVi(actor),
      q.khach_hang_id ? eq(noThue.khachHangId, q.khach_hang_id) : undefined,
      q.ky ? eq(noThue.ky, q.ky) : undefined,
      q.loai_thue ? eq(noThue.loaiThue, q.loai_thue) : undefined,
      q.trang_thai ? eq(noThue.trangThai, q.trang_thai) : undefined,
      q.qua_han === 'true' ? and(lt(noThue.hanNop, homNay), gt(noThue.conNo, '0')) : undefined,
    );
    const rows = await this.db
      .select()
      .from(noThue)
      .where(and(loc, sauCursor(sql`${noThue.code}`, decodeCursor(q.cursor))))
      .orderBy(sql`length(${noThue.code})`, noThue.code)
      .limit(q.limit + 1);
    const [tong] = await this.db
      .select({ t: sql<string>`coalesce(sum(greatest(${noThue.conNo}, 0)), 0)` })
      .from(noThue)
      .where(loc);
    const page = paginate(rows, q.limit);
    return {
      rows: await kemKhach(this.db, page.rows, COT_SO_THUE),
      next_cursor: page.next_cursor,
      tong_con_no: Number(tong!.t),
    };
  }

  async get(actor: UserActor, id: string) {
    return this.view(this.db, await this.tim(this.db, actor, id));
  }

  private async kiemTrung(
    tx: DbOrTx,
    khachHangId: string,
    loaiThue: string | null,
    ky: string | null,
    boQua: string | null,
  ) {
    const rows = await tx
      .select({ id: noThue.id })
      .from(noThue)
      .where(
        and(
          isNull(noThue.deletedAt),
          eq(noThue.khachHangId, khachHangId),
          sql`${noThue.loaiThue} is not distinct from ${loaiThue}`,
          sql`${noThue.ky} is not distinct from ${ky}`,
        ),
      );
    if (rows.some((r) => r.id !== boQua)) {
      throw trungDong('Khách đã có khoản nợ loại thuế này ở kỳ này. Hãy sửa dòng đã có.');
    }
  }

  async create(
    tx: DbOrTx,
    actor: UserActor,
    input: z.infer<typeof TaxDebtCreateBody>,
    ctx: RequestContext,
  ) {
    chiKeToan(actor);
    await khachDeGhi(tx, this.scope, actor, input.khach_hang_id);
    await khoaGhi(tx, `ho_so.${input.khach_hang_id}`);
    await this.kiemTrung(tx, input.khach_hang_id, input.loai_thue, input.ky, null);
    const tinh = tinh_no({
      so_phai_nop: input.so_phai_nop,
      so_da_nop: input.so_da_nop ?? 0,
      tien_phat: input.tien_phat ?? 0,
    });
    const [row] = await tx
      .insert(noThue)
      .values({
        ...vaoCot<typeof noThue.$inferInsert>(
          { so_da_nop: 0, tien_phat: 0, ...input, con_no: tinh.con_no },
          COT_SO_THUE,
        ),
        trangThai: tinh.trang_thai,
        code: await nextCode(tx, 'fin.no_thue'),
        createdBy: actor.id,
        updatedBy: actor.id,
      })
      .returning();
    await this.audit.record(
      { actor, action: 'no_thue.tao', entity: 'fin.no_thue', entityId: row!.id, after: row, ctx },
      tx,
    );
    return this.view(tx, row!);
  }

  async update(
    actor: UserActor,
    id: string,
    version: number,
    input: z.infer<typeof TaxDebtPatchBody>,
    ctx: RequestContext,
  ) {
    return this.db.transaction(async (tx) => {
      const cu = await this.tim(tx, actor, id, true);
      if (cu.version !== version) throw versionConflict();
      const khach = cu.khachHangId!;
      if (input.loai_thue !== undefined || input.ky !== undefined) {
        await khoaGhi(tx, `ho_so.${khach}`);
        await this.kiemTrung(tx, khach, input.loai_thue ?? cu.loaiThue, input.ky ?? cu.ky, id);
      }
      const tinh = tinh_no({
        so_phai_nop: input.so_phai_nop ?? soTien(cu.soPhaiNop),
        so_da_nop: input.so_da_nop ?? soTien(cu.soDaNop),
        tien_phat: input.tien_phat ?? soTien(cu.tienPhat),
      });
      const [row] = await tx
        .update(noThue)
        .set({
          ...vaoCot<typeof noThue.$inferInsert>({ ...input, con_no: tinh.con_no }, COT_SO_THUE),
          trangThai: tinh.trang_thai,
          version: cu.version + 1,
          updatedAt: new Date(),
          updatedBy: actor.id,
        })
        .where(eq(noThue.id, id))
        .returning();
      await this.audit.record(
        { actor, action: 'no_thue.sua', entity: 'fin.no_thue', entityId: id, before: cu, after: row, ctx }, // prettier-ignore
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
        .update(noThue)
        .set({ deletedAt: new Date(), version: cu.version + 1, updatedBy: actor.id })
        .where(eq(noThue.id, id));
      await this.audit.record(
        { actor, action: 'no_thue.xoa', entity: 'fin.no_thue', entityId: id, before: cu, ctx },
        tx,
      );
    });
  }
}

@Injectable()
export class NoBaoHiemService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly scope: ScopeService,
    private readonly audit: AuditService,
  ) {}

  private trongPhamVi(actor: UserActor): SQL {
    chiKeToan(actor);
    return and(
      isNull(noBaoHiem.deletedAt),
      this.scope.khachCondition(actor, sql`fin.no_bao_hiem.khach_hang_id`),
    )!;
  }

  private async tim(tx: DbOrTx, actor: UserActor, id: string, khoa = false) {
    const q = tx
      .select()
      .from(noBaoHiem)
      .where(and(eq(noBaoHiem.id, id), this.trongPhamVi(actor)));
    const [row] = await (khoa ? q.for('update') : q);
    if (!row) throw notFound('Không tìm thấy khoản nợ bảo hiểm hoặc bạn không có quyền.');
    return row;
  }

  async choTep(tx: DbOrTx, actor: UserActor, id: string) {
    const row = await this.tim(tx, actor, id);
    return { khach_hang_id: row.khachHangId, khong_tai: null };
  }

  private async view(tx: DbOrTx, row: typeof noBaoHiem.$inferSelect) {
    return (await kemKhach(tx, [row], COT_SO_BH))[0]!;
  }

  async list(actor: UserActor, q: z.infer<typeof InsuranceDebtQuery>, homNay: string) {
    const loc = and(
      this.trongPhamVi(actor),
      q.khach_hang_id ? eq(noBaoHiem.khachHangId, q.khach_hang_id) : undefined,
      q.ky ? eq(noBaoHiem.ky, q.ky) : undefined,
      q.khoan ? eq(noBaoHiem.khoan, q.khoan) : undefined,
      q.trang_thai ? eq(noBaoHiem.trangThai, q.trang_thai) : undefined,
      q.qua_han === 'true'
        ? and(lt(noBaoHiem.hanNop, homNay), gt(noBaoHiem.conNo, '0'))
        : undefined,
    );
    const rows = await this.db
      .select()
      .from(noBaoHiem)
      .where(and(loc, sauCursor(sql`${noBaoHiem.code}`, decodeCursor(q.cursor))))
      .orderBy(sql`length(${noBaoHiem.code})`, noBaoHiem.code)
      .limit(q.limit + 1);
    const [tong] = await this.db
      .select({ t: sql<string>`coalesce(sum(greatest(${noBaoHiem.conNo}, 0)), 0)` })
      .from(noBaoHiem)
      .where(loc);
    const page = paginate(rows, q.limit);
    return {
      rows: await kemKhach(this.db, page.rows, COT_SO_BH),
      next_cursor: page.next_cursor,
      tong_con_no: Number(tong!.t),
    };
  }

  async get(actor: UserActor, id: string) {
    return this.view(this.db, await this.tim(this.db, actor, id));
  }

  private async kiemTrung(
    tx: DbOrTx,
    khachHangId: string,
    khoan: string,
    ky: string | null,
    boQua: string | null,
  ) {
    const rows = await tx
      .select({ id: noBaoHiem.id, khoan: noBaoHiem.khoan })
      .from(noBaoHiem)
      .where(
        and(
          isNull(noBaoHiem.deletedAt),
          eq(noBaoHiem.khachHangId, khachHangId),
          sql`${noBaoHiem.ky} is not distinct from ${ky}`,
        ),
      );
    // Dòng cũ không ghi khoản được coi là BHXH.
    if (
      rows.some((r) => r.id !== boQua && (la_bhxh(r.khoan) ? la_bhxh(khoan) : r.khoan === khoan))
    ) {
      throw trungDong('Khách đã có khoản này ở kỳ này. Hãy sửa dòng đã có.');
    }
  }

  /** `nb_han_`: ngày nộp theo hồ sơ khách, rồi cài đặt `BH_HanNop`, mặc định 30. */
  private async hanMacDinh(tx: DbOrTx, hanKhach: string | null, ky: string | null) {
    if (!ky || !THANG.test(ky)) return null;
    const cai = hanKhach === 'ngay_20' ? '20' : hanKhach === 'ngay_30' ? '30' : null;
    const ngayNop: NgayNopBh = (cai ?? (await caiDatChu(tx, 'BH_HanNop', '30'))) === '20' ? 20 : 30;
    return han_nop_bh(ky as Ky, ngayNop);
  }

  async create(
    tx: DbOrTx,
    actor: UserActor,
    input: z.infer<typeof InsuranceDebtCreateBody>,
    ctx: RequestContext,
  ) {
    chiKeToan(actor);
    await kiemThamChieuTep(tx, 'no_bao_hiem', null, input.file_thong_bao ?? []);
    const kh = await khachDeGhi(tx, this.scope, actor, input.khach_hang_id);
    await khoaGhi(tx, `ho_so.${kh.id}`);
    await this.kiemTrung(tx, kh.id, input.khoan, input.ky, null);
    const tinh = tinh_no({
      so_phai_nop: input.so_phai_nop,
      so_da_nop: input.so_da_nop ?? 0,
      tien_phat: 0,
    });
    const [row] = await tx
      .insert(noBaoHiem)
      .values({
        ...vaoCot<typeof noBaoHiem.$inferInsert>(
          {
            so_da_nop: 0,
            ...input,
            han_nop: input.han_nop ?? (await this.hanMacDinh(tx, kh.hanNopBh, input.ky)),
            con_no: tinh.con_no,
          },
          COT_SO_BH,
        ),
        trangThai: tinh.trang_thai,
        code: await nextCode(tx, 'fin.no_bao_hiem'),
        createdBy: actor.id,
        updatedBy: actor.id,
      })
      .returning();
    await this.audit.record(
      { actor, action: 'no_bao_hiem.tao', entity: 'fin.no_bao_hiem', entityId: row!.id, after: row, ctx }, // prettier-ignore
      tx,
    );
    return this.view(tx, row!);
  }

  async update(
    actor: UserActor,
    id: string,
    version: number,
    input: z.infer<typeof InsuranceDebtPatchBody>,
    ctx: RequestContext,
  ) {
    return this.db.transaction(async (tx) => {
      const cu = await this.tim(tx, actor, id, true);
      if (cu.version !== version) throw versionConflict();
      const khach = cu.khachHangId!;
      const ky = input.ky ?? cu.ky;
      if (input.file_thong_bao) {
        await kiemThamChieuTep(tx, 'no_bao_hiem', id, input.file_thong_bao);
      }
      if (input.ky !== undefined || input.khoan !== undefined) {
        await khoaGhi(tx, `ho_so.${khach}`);
        await this.kiemTrung(tx, khach, input.khoan ?? cu.khoan ?? 'bhxh_bhyt_bhtn', ky, id);
      }
      const moi = {
        so_phai_nop: input.so_phai_nop ?? soTien(cu.soPhaiNop),
        so_da_nop: input.so_da_nop ?? soTien(cu.soDaNop),
        tien_phat: 0,
      };
      const doiSo =
        moi.so_phai_nop !== soTien(cu.soPhaiNop) || moi.so_da_nop !== soTien(cu.soDaNop);
      const tinh = tinh_no(moi, cu.trangThai === 'da_chuyen_ky_sau' && !doiSo);
      let han = input.han_nop === undefined ? cu.hanNop : input.han_nop;
      if (!han) {
        const [kh] = await tx
          .select({ han: khachHang.hanNopBh })
          .from(khachHang)
          .where(eq(khachHang.id, khach));
        han = await this.hanMacDinh(tx, kh?.han ?? null, ky);
      }
      const [row] = await tx
        .update(noBaoHiem)
        .set({
          ...vaoCot<typeof noBaoHiem.$inferInsert>(
            { ...input, han_nop: han, con_no: tinh.con_no },
            COT_SO_BH,
          ),
          trangThai: tinh.trang_thai,
          version: cu.version + 1,
          updatedAt: new Date(),
          updatedBy: actor.id,
        })
        .where(eq(noBaoHiem.id, id))
        .returning();
      await this.audit.record(
        { actor, action: 'no_bao_hiem.sua', entity: 'fin.no_bao_hiem', entityId: id, before: cu, after: row, ctx }, // prettier-ignore
        tx,
      );
      return this.view(tx, row!);
    });
  }

  /**
   * "Chuyển kỳ sau" (`nb_c12Save_`): dòng BHXH kỳ K đã gồm nợ cũ, nên đánh dấu các dòng BHXH còn nợ của kỳ
   * trước là đã chuyển, còn nợ 0. Không cộng số tiền nào; gọi lại không đổi gì.
   */
  async chuyenKy(tx: DbOrTx, actor: UserActor, id: string, ctx: RequestContext) {
    const dich = await this.tim(tx, actor, id);
    if (!la_bhxh(dich.khoan) || !dich.ky || !THANG.test(dich.ky)) {
      throw invalid('Chỉ chuyển kỳ từ dòng BHXH có kỳ theo tháng.');
    }
    await khoaGhi(tx, `ho_so.${dich.khachHangId!}`);
    const ds = await tx
      .select()
      .from(noBaoHiem)
      .where(and(isNull(noBaoHiem.deletedAt), eq(noBaoHiem.khachHangId, dich.khachHangId!)))
      .orderBy(noBaoHiem.ky, noBaoHiem.code)
      .for('update');
    const chon = dong_bh_chuyen_ky(
      ds.map((r) => ({ id: r.id, ky: r.ky, khoan: r.khoan, trang_thai: r.trangThai, cu: r })),
      dich.ky as Ky,
    );
    const nhanKy = `${dich.ky.slice(5, 7)}/${dich.ky.slice(0, 4)}`;
    for (const { cu } of chon) {
      const ghiChu = [`Chuyển sang thông báo C12 kỳ ${nhanKy}`, cu.ghiChu].filter(Boolean);
      const [row] = await tx
        .update(noBaoHiem)
        .set({
          trangThai: 'da_chuyen_ky_sau',
          conNo: '0',
          ghiChu: ghiChu.join('; ').slice(0, 2000),
          version: cu.version + 1,
          updatedAt: new Date(),
          updatedBy: actor.id,
        })
        .where(eq(noBaoHiem.id, cu.id))
        .returning();
      await this.audit.record(
        { actor, action: 'no_bao_hiem.chuyen_ky', entity: 'fin.no_bao_hiem', entityId: cu.id, before: cu, after: row, ctx }, // prettier-ignore
        tx,
      );
    }
    return { so_dong_chuyen: chon.length };
  }

  async remove(actor: UserActor, id: string, version: number, ctx: RequestContext) {
    await this.db.transaction(async (tx) => {
      const cu = await this.tim(tx, actor, id, true);
      if (cu.version !== version) throw versionConflict();
      await tx
        .update(noBaoHiem)
        .set({ deletedAt: new Date(), version: cu.version + 1, updatedBy: actor.id })
        .where(eq(noBaoHiem.id, id));
      await this.audit.record(
        { actor, action: 'no_bao_hiem.xoa', entity: 'fin.no_bao_hiem', entityId: id, before: cu, ctx }, // prettier-ignore
        tx,
      );
    });
  }
}
