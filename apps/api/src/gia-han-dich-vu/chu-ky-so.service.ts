/**
 * Chữ ký số của khách: tạo, sửa, gia hạn, thay thế, ngừng, rà soát (S18).
 * Viết lại `Assets.js:cks_beforeSave_`, `cks_detail_`, `cks_renew_`, `cks_stop_`, `cks_review_`, `cks_bulk_`.
 * Đọc `KH_XEM`, ghi `TK_SUA`, phạm vi khách; chữ ký số thuộc nhóm `Sản phẩm số` (chung cho mọi mảng).
 */
import { chiNhanVien } from '../common/du-lieu.js';
import {
  CKS_NGAY_CANH_BAO,
  chuan_cks,
  con_lai,
  ENUM_NGHIEP_VU,
  ky_gia_han_cks,
  tinh_trang_cks,
  type TinhTrangCks,
} from '@dnl/domain';
import { Inject, Injectable } from '@nestjs/common';
import { and, desc, eq, ilike, isNull, or, sql } from 'drizzle-orm';
import { z } from 'zod';
import { AuditService, type RequestContext } from '../audit/audit.service.js';
import type { UserActor } from '../auth/actor.js';
import { nextCode } from '../common/code-sequence.js';
import {
  daGui,
  invalid,
  iso,
  KH_COLS,
  like,
  maEnum,
  ngay,
  notFound,
  text,
  uuidRef,
} from '../common/chung.js';
import { decodeCursor, pageQuery, paginate } from '../common/cursor.js';
import { ProblemError } from '../common/problem.js';
import { versionConflict } from '../common/version.js';
import { DB, type Db, type DbOrTx } from '../db/client.js';
import { chuKySo, donHang, khachHang } from '../db/schema/index.js';
import { ScopeService } from '../scope/scope.service.js';
import {
  docLichSu,
  homNay,
  khachTheoId,
  themLichSu,
  type KhachTom,
  type MucLichSu,
} from './chung.js';
import { dongViecNhac } from './viec-nhac.js';

const E = ENUM_NGHIEP_VU;

const BodyChung = {
  nha_cung_cap: text(100),
  ten_tren_cks: text(300),
  so_serial: text(100),
  goi_nam: maEnum(E.GOI_CKS.ma),
  tu_ngay: ngay,
  den_ngay: ngay,
  nguoi_giu_token: text(200),
  file_chung_thu: text(500),
  ghi_chu: text(2000),
  don_hang_id: uuidRef,
};
export const CksCreateBody = z.strictObject({ khach_hang_id: z.uuid(), ...BodyChung });
export const CksUpdateBody = z.strictObject(BodyChung);
export type CksCreateInput = z.infer<typeof CksCreateBody>;
export type CksUpdateInput = z.infer<typeof CksUpdateBody>;

export const CksQuery = z.object({
  khach_hang_id: z.uuid().optional(),
  q: z.string().trim().max(100).optional(),
  nha_cung_cap: z.string().trim().max(100).optional(),
  /** Mặc định `dang_dung` như hệ cũ (`Api.js:496`); `tat_ca` để xem cả bản ngừng, đã thay thế. */
  trang_thai_sd: z.enum(['tat_ca', ...E.TT_SD_CKS.ma] as [string, ...string[]]).optional(),
  tinh_trang: z.enum(['het_han', 'sap_het_han', 'con_han']).optional(),
  ...pageQuery,
});

export const CksRenewBody = z.strictObject({
  /** `cung`: cùng chứng thư (ghi đè hạn); `moi`: cấp chứng thư mới, bản cũ thành `da_thay_the`. */
  cach: z.enum(['cung', 'moi']),
  tu_ngay: ngay,
  den_ngay: ngay,
  goi_nam: maEnum(E.GOI_CKS.ma),
  so_serial: text(100),
  nha_cung_cap: text(100),
  /** Khách tự gia hạn ở nơi khác. */
  noi_khac: z.boolean().optional(),
  ghi_chu: text(300),
});
export const CksStopBody = z.strictObject({
  ly_do: z
    .string({ error: 'Chọn lý do ngừng sử dụng.' })
    .trim()
    .min(1, 'Chọn lý do ngừng sử dụng.')
    .max(200),
  ngay: ngay,
});
export const CksReviewQuery = z.object({
  ngay: z.coerce.number().int().min(0).max(3650).default(90),
  nv: z.uuid().optional(),
});
export const CksBulkBody = z.strictObject({
  ids: z.array(z.uuid()).min(1).max(500),
  hanh_dong: z.enum(['ngung', 'noi_khac']),
  ly_do: text(200),
});

type Cks = typeof chuKySo.$inferSelect;

export function toCks(r: Cks, kh: KhachTom | undefined, hom_nay: string, chiTiet = false) {
  const sd = r.trangThaiSd ?? 'dang_dung';
  const tinh_trang: TinhTrangCks | null = tinh_trang_cks(sd, r.denNgay, hom_nay);
  return {
    id: r.id,
    code: r.code,
    version: r.version,
    khach_hang_id: r.khachHangId,
    khach_hang_code: kh?.code ?? null,
    ten_khach_hang: kh?.ten_dn ?? null,
    nha_cung_cap: r.nhaCungCap,
    ten_tren_cks: r.tenTrenCks,
    so_serial: r.soSerial,
    goi_nam: r.goiNam,
    tu_ngay: r.tuNgay,
    den_ngay: r.denNgay,
    nguoi_giu_token: r.nguoiGiuToken,
    file_chung_thu: r.fileChungThu,
    ghi_chu: r.ghiChu,
    don_hang_id: r.donHangId,
    trang_thai_lh: r.trangThaiLh ?? 'chua_lien_he',
    lan_nhac_cuoi: iso(r.lanNhacCuoi),
    kenh_nhac_cuoi: r.kenhNhacCuoi,
    trang_thai_sd: sd,
    ngay_ngung: r.ngayNgung,
    ly_do_ngung: r.lyDoNgung,
    thay_bang_id: r.thayBangId,
    tinh_trang,
    /** Số ngày còn lại; âm khi đã quá hạn; null khi đã ngừng, đã thay thế hoặc chưa có hạn. */
    con_lai: sd === 'dang_dung' && r.denNgay ? con_lai(r.denNgay, hom_nay) : null,
    ...(chiTiet ? { lich_su: docLichSu(r.lichSu) } : {}),
    created_at: iso(r.createdAt),
    updated_at: iso(r.updatedAt),
  };
}

@Injectable()
export class ChuKySoService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly scope: ScopeService,
    private readonly audit: AuditService,
  ) {}

  private phamVi(actor: UserActor) {
    return and(
      isNull(chuKySo.deletedAt),
      this.scope.khachCondition(actor, sql`crm.chu_ky_so.khach_hang_id`),
    );
  }

  async list(actor: UserActor, query: z.infer<typeof CksQuery>) {
    chiNhanVien(actor);
    const hn = homNay();
    const after = decodeCursor(query.cursor);
    const sd = query.trang_thai_sd ?? 'dang_dung';
    const dang_dung = or(isNull(chuKySo.trangThaiSd), eq(chuKySo.trangThaiSd, 'dang_dung'));
    const q = query.q;
    const rows = await this.db
      .select()
      .from(chuKySo)
      .where(
        and(
          this.phamVi(actor),
          query.khach_hang_id ? eq(chuKySo.khachHangId, query.khach_hang_id) : undefined,
          query.nha_cung_cap ? eq(chuKySo.nhaCungCap, query.nha_cung_cap) : undefined,
          sd === 'tat_ca'
            ? undefined
            : sd === 'dang_dung'
              ? dang_dung
              : eq(chuKySo.trangThaiSd, sd),
          query.tinh_trang
            ? and(
                dang_dung,
                query.tinh_trang === 'het_han'
                  ? sql`${chuKySo.denNgay} <= ${hn}::date`
                  : query.tinh_trang === 'sap_het_han'
                    ? sql`${chuKySo.denNgay} > ${hn}::date and ${chuKySo.denNgay} < ${hn}::date + ${CKS_NGAY_CANH_BAO}`
                    : sql`${chuKySo.denNgay} >= ${hn}::date + ${CKS_NGAY_CANH_BAO}`,
              )
            : undefined,
          q
            ? or(
                ...[chuKySo.code, chuKySo.soSerial, chuKySo.tenTrenCks, chuKySo.nhaCungCap].map(
                  (c) => ilike(c, like(q)),
                ),
                sql`${chuKySo.khachHangId} in (select id from crm.khach_hang
                  where ten_dn ilike ${like(q)} or mst ilike ${like(q)} or code ilike ${like(q)})`,
              )
            : undefined,
          after
            ? sql`(length(${chuKySo.code}), ${chuKySo.code}) < (length(${after}), ${after})`
            : undefined,
        ),
      )
      .orderBy(desc(sql`length(${chuKySo.code})`), desc(chuKySo.code))
      .limit(query.limit + 1);
    const page = paginate(rows, query.limit);
    const khach = await khachTheoId(
      this.db,
      page.rows.map((r) => r.khachHangId),
    );
    return {
      next_cursor: page.next_cursor,
      rows: page.rows.map((r) => toCks(r, khach.get(r.khachHangId), hn)),
    };
  }

  /** Bản ghi trong phạm vi; `lock` để sửa. */
  async find(actor: UserActor, id: string, tx: DbOrTx = this.db, lock = false): Promise<Cks> {
    chiNhanVien(actor);
    const q = tx
      .select()
      .from(chuKySo)
      .where(and(eq(chuKySo.id, id), this.phamVi(actor)));
    const [row] = await (lock ? q.for('update') : q);
    if (!row) throw notFound('Không tìm thấy chữ ký số hoặc bạn không có quyền với khách này.');
    return row;
  }

  async get(actor: UserActor, id: string) {
    const r = await this.find(actor, id);
    const khach = await khachTheoId(this.db, [r.khachHangId]);
    return {
      ...toCks(r, khach.get(r.khachHangId), homNay(), true),
      chuoi_thay_the: await this.chuoiThayThe(actor, r),
    };
  }

  /** `cks_detail_`: bản cũ trỏ tới bản này và các bản mới hơn (chống vòng). */
  private async chuoiThayThe(actor: UserActor, r: Cks) {
    const out: Array<{
      id: string;
      code: string;
      vai: 'thay_cho' | 'thay_bang';
      nha_cung_cap: string | null;
      so_serial: string | null;
      tu_ngay: string | null;
      den_ngay: string | null;
    }> = [];
    const tom = (x: Cks, vai: 'thay_cho' | 'thay_bang') => ({
      id: x.id,
      code: x.code,
      vai,
      nha_cung_cap: x.nhaCungCap,
      so_serial: x.soSerial,
      tu_ngay: x.tuNgay,
      den_ngay: x.denNgay,
    });
    const cu = await this.db
      .select()
      .from(chuKySo)
      .where(and(eq(chuKySo.thayBangId, r.id), this.phamVi(actor)));
    for (const x of cu) out.push(tom(x, 'thay_cho'));
    const da = new Set<string>([r.id]);
    let tiep = r.thayBangId;
    while (tiep && !da.has(tiep)) {
      da.add(tiep);
      const [x] = await this.db
        .select()
        .from(chuKySo)
        .where(and(eq(chuKySo.id, tiep), this.phamVi(actor)));
      if (!x) break;
      out.push(tom(x, 'thay_bang'));
      tiep = x.thayBangId;
    }
    return out;
  }

  private async kiemDon(tx: DbOrTx, donId: string | null | undefined, khachId: string) {
    if (!donId) return;
    const [d] = await tx
      .select({ kh: donHang.khachHangId })
      .from(donHang)
      .where(and(eq(donHang.id, donId), isNull(donHang.deletedAt)));
    if (!d || d.kh !== khachId) throw invalid('Đơn hàng không có hoặc không thuộc khách này.');
  }

  async create(tx: DbOrTx, actor: UserActor, input: CksCreateInput, ctx: RequestContext) {
    await this.scope.assertCustomer(actor, khachHang, KH_COLS, input.khach_hang_id, tx);
    await this.kiemDon(tx, input.don_hang_id, input.khach_hang_id);
    const kq = chuan_cks(
      {
        nha_cung_cap: input.nha_cung_cap ?? null,
        tu_ngay: input.tu_ngay ?? null,
        goi_nam: input.goi_nam ?? null,
        den_ngay: null,
      },
      null,
      input.den_ngay,
    );
    if ('loi' in kq) throw invalid(kq.loi);
    const [row] = await tx
      .insert(chuKySo)
      .values({
        code: await nextCode(tx, 'crm.chu_ky_so'),
        khachHangId: input.khach_hang_id,
        nhaCungCap: input.nha_cung_cap,
        tenTrenCks: input.ten_tren_cks,
        soSerial: input.so_serial,
        goiNam: input.goi_nam,
        tuNgay: input.tu_ngay,
        denNgay: kq.den_ngay,
        nguoiGiuToken: input.nguoi_giu_token,
        fileChungThu: input.file_chung_thu,
        ghiChu: input.ghi_chu,
        donHangId: input.don_hang_id,
        trangThaiLh: 'chua_lien_he',
        trangThaiSd: 'dang_dung',
        lichSu: [],
        createdBy: actor.id,
        updatedBy: actor.id,
      })
      .returning();
    await this.audit.record(
      {
        actor,
        action: 'chu_ky_so.tao',
        entity: 'crm.chu_ky_so',
        entityId: row!.id,
        after: row,
        ctx,
      },
      tx,
    );
    const khach = await khachTheoId(tx, [row!.khachHangId]);
    return toCks(row!, khach.get(row!.khachHangId), homNay(), true);
  }

  async update(
    actor: UserActor,
    id: string,
    version: number,
    input: CksUpdateInput,
    ctx: RequestContext,
  ) {
    return this.db.transaction(async (tx) => {
      const cu = await this.find(actor, id, tx, true);
      if (cu.version !== version) throw versionConflict();
      if (cu.trangThaiSd === 'da_thay_the') {
        throw new ProblemError(
          409,
          'da_thay_the',
          'Chữ ký số này đã được thay bằng bản khác, hãy sửa trên bản mới.',
        );
      }
      const d = daGui(input);
      await this.kiemDon(tx, d.don_hang_id, cu.khachHangId);
      const moi = {
        nha_cung_cap: d.nha_cung_cap !== undefined ? d.nha_cung_cap : cu.nhaCungCap,
        tu_ngay: d.tu_ngay !== undefined ? d.tu_ngay : cu.tuNgay,
        goi_nam: d.goi_nam !== undefined ? d.goi_nam : cu.goiNam,
        den_ngay: cu.denNgay,
      };
      const kq = chuan_cks(
        moi,
        {
          nha_cung_cap: cu.nhaCungCap,
          tu_ngay: cu.tuNgay,
          goi_nam: cu.goiNam,
          den_ngay: cu.denNgay,
        },
        d.den_ngay,
      );
      if ('loi' in kq) throw invalid(kq.loi);
      const [row] = await tx
        .update(chuKySo)
        .set({
          ...(d.nha_cung_cap !== undefined ? { nhaCungCap: d.nha_cung_cap } : {}),
          ...(d.ten_tren_cks !== undefined ? { tenTrenCks: d.ten_tren_cks } : {}),
          ...(d.so_serial !== undefined ? { soSerial: d.so_serial } : {}),
          ...(d.goi_nam !== undefined ? { goiNam: d.goi_nam } : {}),
          ...(d.tu_ngay !== undefined ? { tuNgay: d.tu_ngay } : {}),
          denNgay: kq.den_ngay,
          // Đổi hạn thì trạng thái liên hệ của hạn cũ không còn đúng.
          ...(kq.den_ngay !== cu.denNgay ? { trangThaiLh: 'chua_lien_he' } : {}),
          ...(d.nguoi_giu_token !== undefined ? { nguoiGiuToken: d.nguoi_giu_token } : {}),
          ...(d.file_chung_thu !== undefined ? { fileChungThu: d.file_chung_thu } : {}),
          ...(d.ghi_chu !== undefined ? { ghiChu: d.ghi_chu } : {}),
          ...(d.don_hang_id !== undefined ? { donHangId: d.don_hang_id } : {}),
          version: cu.version + 1,
          updatedAt: new Date(),
          updatedBy: actor.id,
        })
        .where(eq(chuKySo.id, id))
        .returning();
      await this.audit.record(
        {
          actor,
          action: 'chu_ky_so.sua',
          entity: 'crm.chu_ky_so',
          entityId: id,
          before: cu,
          after: row,
          ctx,
        },
        tx,
      );
      const khach = await khachTheoId(tx, [row!.khachHangId]);
      return toCks(row!, khach.get(row!.khachHangId), homNay(), true);
    });
  }

  async remove(actor: UserActor, id: string, version: number, ctx: RequestContext) {
    await this.db.transaction(async (tx) => {
      const cu = await this.find(actor, id, tx, true);
      if (cu.version !== version) throw versionConflict();
      await tx
        .update(chuKySo)
        .set({
          deletedAt: new Date(),
          version: cu.version + 1,
          updatedAt: new Date(),
          updatedBy: actor.id,
        })
        .where(eq(chuKySo.id, id));
      await dongViecNhac(
        tx,
        'CKS',
        cu.code,
        'huy',
        `Đóng: xóa chữ ký số (${actor.hoTen}, ${homNay()})`,
      );
      await this.audit.record(
        { actor, action: 'chu_ky_so.xoa', entity: 'crm.chu_ky_so', entityId: id, before: cu, ctx },
        tx,
      );
    });
  }

  /** `cks_renew_`. */
  async renew(
    tx: DbOrTx,
    actor: UserActor,
    id: string,
    version: number,
    input: z.infer<typeof CksRenewBody>,
    ctx: RequestContext,
  ) {
    const hn = homNay();
    const cu = await this.find(actor, id, tx, true);
    if (cu.version !== version) throw versionConflict();
    if (cu.trangThaiSd === 'da_thay_the') {
      const moi = cu.thayBangId
        ? (
            await tx
              .select({ code: chuKySo.code })
              .from(chuKySo)
              .where(eq(chuKySo.id, cu.thayBangId))
          )[0]
        : undefined;
      throw new ProblemError(
        409,
        'da_thay_the',
        `Chữ ký số này đã được thay bằng ${moi?.code ?? 'chữ ký số khác'}, hãy gia hạn trên bản mới.`,
      );
    }
    const ky = ky_gia_han_cks(
      { den_ngay: cu.denNgay, goi_nam: cu.goiNam },
      { tu_ngay: input.tu_ngay, den_ngay: input.den_ngay, goi_nam: input.goi_nam },
      hn,
    );
    if ('loi' in ky) throw invalid(ky.loi);
    const nguoi = actor.hoTen;
    const ghi = input.noi_khac ? 'Khách tự gia hạn nơi khác' : 'Gia hạn';
    const note = `${ghi} (${nguoi}, ${hn})${input.ghi_chu ? `: ${input.ghi_chu.slice(0, 300)}` : ''}`;
    const serial = input.so_serial?.trim() || null;
    let out: { id: string; code: string; thay_the: string | null };
    if (input.cach === 'moi') {
      const ncc = input.nha_cung_cap || cu.nhaCungCap;
      const muc: MucLichSu = {
        luc: hn,
        nguon: input.noi_khac ? 'Khách tự gia hạn nơi khác' : 'Cấp chứng thư mới',
        tu: ky.tu_ngay,
        den: ky.den_ngay,
        goi: ky.goi_nam,
        serial: serial ?? '',
        ncc: ncc ?? '',
        thay_cho: cu.code,
        nguoi,
      };
      const [moi] = await tx
        .insert(chuKySo)
        .values({
          code: await nextCode(tx, 'crm.chu_ky_so'),
          khachHangId: cu.khachHangId,
          nhaCungCap: ncc,
          tenTrenCks: cu.tenTrenCks,
          soSerial: serial,
          goiNam: ky.goi_nam,
          tuNgay: ky.tu_ngay,
          denNgay: ky.den_ngay,
          nguoiGiuToken: cu.nguoiGiuToken,
          ghiChu: note,
          trangThaiLh: 'chua_lien_he',
          trangThaiSd: 'dang_dung',
          lichSu: [muc],
          createdBy: actor.id,
          updatedBy: actor.id,
        })
        .returning();
      await tx
        .update(chuKySo)
        .set({
          trangThaiSd: 'da_thay_the',
          thayBangId: moi!.id,
          ngayNgung: hn,
          lyDoNgung:
            (ncc !== cu.nhaCungCap ? `Chuyển sang ${ncc}` : 'Cấp chứng thư mới') +
            (input.noi_khac ? ' (khách tự gia hạn)' : ''),
          trangThaiLh: 'da_gia_han',
          version: cu.version + 1,
          updatedAt: new Date(),
          updatedBy: actor.id,
        })
        .where(eq(chuKySo.id, id));
      out = { id: moi!.id, code: moi!.code, thay_the: cu.id };
    } else {
      await tx
        .update(chuKySo)
        .set({
          tuNgay: ky.tu_ngay,
          denNgay: ky.den_ngay,
          goiNam: ky.goi_nam,
          trangThaiSd: 'dang_dung',
          ngayNgung: null,
          lyDoNgung: null,
          // Kỳ mới chưa liên hệ, để còn được nhắc (lịch sử giữ dấu vết lần gia hạn).
          trangThaiLh: 'chua_lien_he',
          lichSu: themLichSu(cu.lichSu, {
            luc: hn,
            nguon: input.noi_khac ? 'Khách tự gia hạn nơi khác' : 'Gia hạn cùng chứng thư',
            tu_cu: cu.tuNgay ?? '',
            den_cu: cu.denNgay ?? '',
            goi_cu: cu.goiNam ?? '',
            tu: ky.tu_ngay,
            den: ky.den_ngay,
            goi: ky.goi_nam,
            serial: serial ?? cu.soSerial ?? '',
            nguoi,
            ghi_chu: input.ghi_chu ?? '',
          }),
          ...(serial ? { soSerial: serial } : {}),
          ...(input.nha_cung_cap ? { nhaCungCap: input.nha_cung_cap } : {}),
          version: cu.version + 1,
          updatedAt: new Date(),
          updatedBy: actor.id,
        })
        .where(eq(chuKySo.id, id));
      out = { id, code: cu.code, thay_the: null };
    }
    const dong = await dongViecNhac(tx, 'CKS', cu.code, 'hoan_thanh', note, hn);
    await this.audit.record(
      {
        actor,
        action: 'chu_ky_so.gia_han',
        entity: 'crm.chu_ky_so',
        entityId: id,
        before: { den_ngay: cu.denNgay, trang_thai_sd: cu.trangThaiSd },
        after: { cach: input.cach, ...ky, moi: out.thay_the ? out.id : null, viec_da_dong: dong },
        ctx,
      },
      tx,
    );
    const [ban_moi] = await tx.select().from(chuKySo).where(eq(chuKySo.id, out.id));
    const khach = await khachTheoId(tx, [ban_moi!.khachHangId]);
    return {
      ...toCks(ban_moi!, khach.get(ban_moi!.khachHangId), hn, true),
      thay_the: out.thay_the,
      viec_da_dong: dong,
    };
  }

  /** `cks_stop_`. */
  async stop(
    tx: DbOrTx,
    actor: UserActor,
    id: string,
    version: number,
    input: z.infer<typeof CksStopBody>,
    ctx: RequestContext,
  ) {
    const hn = homNay();
    const cu = await this.find(actor, id, tx, true);
    if (cu.version !== version) throw versionConflict();
    const [row] = await tx
      .update(chuKySo)
      .set({
        trangThaiSd: 'ngung_su_dung',
        ngayNgung: input.ngay ?? hn,
        lyDoNgung: input.ly_do,
        trangThaiLh: 'khong_gia_han',
        version: cu.version + 1,
        updatedAt: new Date(),
        updatedBy: actor.id,
      })
      .where(eq(chuKySo.id, id))
      .returning();
    const dong = await dongViecNhac(
      tx,
      'CKS',
      cu.code,
      'huy',
      `Đóng: chữ ký số ngừng sử dụng – ${input.ly_do} (${actor.hoTen}, ${hn})`,
      hn,
    );
    await this.audit.record(
      {
        actor,
        action: 'chu_ky_so.ngung',
        entity: 'crm.chu_ky_so',
        entityId: id,
        before: cu,
        after: row,
        ctx,
      },
      tx,
    );
    const khach = await khachTheoId(tx, [row!.khachHangId]);
    return { ...toCks(row!, khach.get(row!.khachHangId), hn, true), viec_da_dong: dong };
  }

  /** Dùng lại một chữ ký số đã ngừng (không áp dụng cho bản đã thay thế). */
  async resume(tx: DbOrTx, actor: UserActor, id: string, version: number, ctx: RequestContext) {
    const cu = await this.find(actor, id, tx, true);
    if (cu.version !== version) throw versionConflict();
    if (cu.trangThaiSd !== 'ngung_su_dung') {
      throw new ProblemError(
        409,
        'khong_phai_ngung',
        'Chỉ dùng lại được chữ ký số đang ngừng sử dụng.',
      );
    }
    const [row] = await tx
      .update(chuKySo)
      .set({
        trangThaiSd: 'dang_dung',
        ngayNgung: null,
        lyDoNgung: null,
        // Ngừng đã đặt `khong_gia_han`; dùng lại thì phải được nhắc lại (S24 mục 4).
        trangThaiLh: cu.trangThaiLh === 'khong_gia_han' ? 'chua_lien_he' : cu.trangThaiLh,
        version: cu.version + 1,
        updatedAt: new Date(),
        updatedBy: actor.id,
      })
      .where(eq(chuKySo.id, id))
      .returning();
    await this.audit.record(
      {
        actor,
        action: 'chu_ky_so.dung_lai',
        entity: 'crm.chu_ky_so',
        entityId: id,
        before: cu,
        after: row,
        ctx,
      },
      tx,
    );
    const khach = await khachTheoId(tx, [row!.khachHangId]);
    return toCks(row!, khach.get(row!.khachHangId), homNay(), true);
  }

  /** `cks_review_`: đang dùng nhưng đã hết hạn quá N ngày. */
  async review(actor: UserActor, query: z.infer<typeof CksReviewQuery>) {
    const hn = homNay();
    const rows = await this.db
      .select({ r: chuKySo, k: khachHang })
      .from(chuKySo)
      .innerJoin(khachHang, and(eq(khachHang.id, chuKySo.khachHangId), isNull(khachHang.deletedAt)))
      .where(
        and(
          this.phamVi(actor),
          or(isNull(chuKySo.trangThaiSd), eq(chuKySo.trangThaiSd, 'dang_dung')),
          sql`${chuKySo.denNgay} < ${hn}::date`,
          sql`${chuKySo.denNgay} <= ${hn}::date - ${query.ngay}::int`,
          query.nv ? eq(khachHang.nvPhuTrach, query.nv) : undefined,
        ),
      )
      .orderBy(chuKySo.denNgay, chuKySo.code)
      .limit(2000);
    return {
      ngay: query.ngay,
      tong: rows.length,
      rows: rows.map(({ r, k }) => ({
        id: r.id,
        code: r.code,
        version: r.version,
        khach_hang_id: k.id,
        khach_hang_code: k.code,
        ten_khach_hang: k.tenDn,
        trang_thai_khach: k.trangThai,
        nv_phu_trach: k.nvPhuTrach,
        nha_cung_cap: r.nhaCungCap,
        so_serial: r.soSerial,
        den_ngay: r.denNgay,
        tre_ngay: -con_lai(r.denNgay!, hn),
        trang_thai_lh: r.trangThaiLh ?? 'chua_lien_he',
      })),
    };
  }

  /** `cks_bulk_`: ngừng hàng loạt hoặc ghi "khách đã gia hạn nơi khác". Bản ghi ngoài phạm vi bị bỏ qua. */
  async bulkStop(
    tx: DbOrTx,
    actor: UserActor,
    input: z.infer<typeof CksBulkBody>,
    ctx: RequestContext,
  ) {
    const hn = homNay();
    const noi_khac = input.hanh_dong === 'noi_khac';
    const lyDo = noi_khac
      ? 'Khách đã gia hạn nơi khác'
      : (input.ly_do ?? 'Khách không sử dụng nữa');
    const rows = await tx
      .select()
      .from(chuKySo)
      .where(
        and(
          this.phamVi(actor),
          sql`${chuKySo.id} in ${input.ids}`,
          or(isNull(chuKySo.trangThaiSd), eq(chuKySo.trangThaiSd, 'dang_dung')),
        ),
      )
      .orderBy(chuKySo.id)
      .for('update');
    let viec = 0;
    for (const r of rows) {
      await tx
        .update(chuKySo)
        .set({
          trangThaiSd: 'ngung_su_dung',
          ngayNgung: hn,
          lyDoNgung: lyDo,
          trangThaiLh: noi_khac ? 'da_gia_han' : 'khong_gia_han',
          version: r.version + 1,
          updatedAt: new Date(),
          updatedBy: actor.id,
        })
        .where(eq(chuKySo.id, r.id));
      viec += await dongViecNhac(
        tx,
        'CKS',
        r.code,
        'huy',
        `Đóng khi rà soát chữ ký số: ${lyDo}`,
        hn,
      );
    }
    await this.audit.record(
      {
        actor,
        action: 'chu_ky_so.ngung_hang_loat',
        entity: 'crm.chu_ky_so',
        after: { ly_do: lyDo, codes: rows.map((r) => r.code), viec_da_dong: viec },
        ctx,
      },
      tx,
    );
    return { so_ban_ghi: rows.length, viec_da_dong: viec };
  }
}
