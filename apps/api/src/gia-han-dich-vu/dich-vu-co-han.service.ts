/**
 * Dịch vụ có thời hạn ngoài chữ ký số (phần mềm, tên miền…): tạo, sửa, xóa mềm (S18). Hệ cũ: `DichVuCoHan`
 * (`Api.js:640`: mặc định trạng thái `Đang dùng`, liên hệ `Chưa liên hệ`, điền `TenDV` từ danh mục).
 * Đọc `KH_XEM`, ghi `TK_SUA`, phạm vi khách và mảng nghiệp vụ theo nhóm của `ma_dv`; `doi_tac_code` ẩn khi
 * không có `GIA_NHAP` (`sanitize`).
 */
import { chiNhanVien } from '../common/du-lieu.js';
import { con_lai, ENUM_NGHIEP_VU, thuoc_mang, type MangRieng } from '@dnl/domain';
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
  mangCuaActor,
  ngay,
  notFound,
  text,
  uuidRef,
} from '../common/chung.js';
import { decodeCursor, pageQuery, paginate } from '../common/cursor.js';
import { versionConflict } from '../common/version.js';
import { DB, type Db, type DbOrTx } from '../db/client.js';
import { dichVu, dichVuCoHan, donHang, khachHang } from '../db/schema/index.js';
import { mangDichVuCoHan } from '../scope/mang-sql.js';
import { ScopeService } from '../scope/scope.service.js';
import { sanitize } from '../serialize/sanitize.js';
import { homNay, khachTheoId, noiGhiChu, type KhachTom } from './chung.js';
import { dongViecNhac } from './viec-nhac.js';

const E = ENUM_NGHIEP_VU;

const BodyChung = {
  ma_dv: text(100),
  ten_dv: text(300),
  doi_tac_code: text(100),
  nha_cung_cap: text(100),
  so_serial: text(100),
  tu_ngay: ngay,
  den_ngay: z.union([z.iso.date(), z.null()]).optional(),
  don_hang_id: uuidRef,
  trang_thai: maEnum(E.TT_DVCH.ma),
  ghi_chu: text(2000),
};
export const DvchCreateBody = z.strictObject({
  khach_hang_id: z.uuid(),
  ...BodyChung,
  den_ngay: z.iso.date(),
});
export const DvchUpdateBody = z.strictObject(BodyChung);
export type DvchCreateInput = z.infer<typeof DvchCreateBody>;
export type DvchUpdateInput = z.infer<typeof DvchUpdateBody>;

export const DvchQuery = z.object({
  khach_hang_id: z.uuid().optional(),
  q: z.string().trim().max(100).optional(),
  trang_thai: z.enum(E.TT_DVCH.ma as [string, ...string[]]).optional(),
  ...pageQuery,
});

type Dvch = typeof dichVuCoHan.$inferSelect;

export function toDvch(r: Dvch, kh: KhachTom | undefined, hom_nay: string) {
  const trang_thai = r.trangThai ?? 'dang_dung';
  return {
    id: r.id,
    code: r.code,
    version: r.version,
    khach_hang_id: r.khachHangId,
    khach_hang_code: kh?.code ?? null,
    ten_khach_hang: kh?.ten_dn ?? null,
    ma_dv: r.maDv,
    ten_dv: r.tenDv,
    doi_tac_code: r.doiTacCode,
    nha_cung_cap: r.nhaCungCap,
    so_serial: r.soSerial,
    tu_ngay: r.tuNgay,
    den_ngay: r.denNgay,
    don_hang_id: r.donHangId,
    trang_thai,
    trang_thai_lh: r.trangThaiLh ?? 'chua_lien_he',
    lan_nhac_cuoi: iso(r.lanNhacCuoi),
    kenh_nhac_cuoi: r.kenhNhacCuoi,
    ghi_chu: r.ghiChu,
    /** Số ngày còn lại; âm khi quá hạn; null khi đã ngừng hoặc chưa có hạn. */
    con_lai: trang_thai !== 'ngung' && r.denNgay ? con_lai(r.denNgay, hom_nay) : null,
    created_at: iso(r.createdAt),
    updated_at: iso(r.updatedAt),
  };
}

@Injectable()
export class DichVuCoHanService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly scope: ScopeService,
    private readonly audit: AuditService,
  ) {}

  private phamVi(actor: UserActor) {
    return and(
      isNull(dichVuCoHan.deletedAt),
      this.scope.khachCondition(actor, sql`crm.dich_vu_co_han.khach_hang_id`),
      mangDichVuCoHan(mangCuaActor(actor)),
    );
  }

  /** Nhóm của mã dịch vụ có thuộc mảng của người gọi không (`mang_assert_`). */
  private async kiemMang(tx: DbOrTx, actor: UserActor, maDv: string | null | undefined) {
    const mang: MangRieng | null = mangCuaActor(actor);
    if (!mang || !maDv) return;
    const [d] = await tx
      .select({ nhom: dichVu.nhomDv })
      .from(dichVu)
      .where(and(eq(dichVu.maDv, maDv), isNull(dichVu.deletedAt)))
      .orderBy(sql`length(${dichVu.code})`, dichVu.code)
      .limit(1);
    const nhom = d?.nhom ? E.NHOM_DV.nhan_cua_ma[d.nhom] : null;
    if (!thuoc_mang(mang, 'NhomDV', nhom ?? null)) {
      throw invalid('Dịch vụ này thuộc mảng nghiệp vụ khác, bạn không thao tác được.');
    }
  }

  private async tenTuDanhMuc(tx: DbOrTx, maDv: string): Promise<string | null> {
    const [d] = await tx
      .select({ ten: dichVu.tenDv })
      .from(dichVu)
      .where(and(eq(dichVu.maDv, maDv), isNull(dichVu.deletedAt)))
      .orderBy(sql`length(${dichVu.code})`, dichVu.code)
      .limit(1);
    return d?.ten ?? null;
  }

  private async kiemDon(tx: DbOrTx, donId: string | null | undefined, khachId: string) {
    if (!donId) return;
    const [d] = await tx
      .select({ kh: donHang.khachHangId })
      .from(donHang)
      .where(and(eq(donHang.id, donId), isNull(donHang.deletedAt)));
    if (!d || d.kh !== khachId) throw invalid('Đơn hàng không có hoặc không thuộc khách này.');
  }

  private kiemNgay(tu: string | null | undefined, den: string | null | undefined) {
    if (tu && den && den < tu) throw invalid('Ngày hết hạn phải sau ngày bắt đầu.');
  }

  private dau(actor: UserActor, r: ReturnType<typeof toDvch>) {
    return sanitize(actor, 'dich_vu_co_han', r);
  }

  async list(actor: UserActor, query: z.infer<typeof DvchQuery>) {
    chiNhanVien(actor);
    const hn = homNay();
    const after = decodeCursor(query.cursor);
    const q = query.q;
    const rows = await this.db
      .select()
      .from(dichVuCoHan)
      .where(
        and(
          this.phamVi(actor),
          query.khach_hang_id ? eq(dichVuCoHan.khachHangId, query.khach_hang_id) : undefined,
          query.trang_thai ? eq(dichVuCoHan.trangThai, query.trang_thai) : undefined,
          q
            ? or(
                ...[
                  dichVuCoHan.code,
                  dichVuCoHan.maDv,
                  dichVuCoHan.tenDv,
                  dichVuCoHan.soSerial,
                ].map((c) => ilike(c, like(q))),
                sql`${dichVuCoHan.khachHangId} in (select id from crm.khach_hang
                  where ten_dn ilike ${like(q)} or mst ilike ${like(q)} or code ilike ${like(q)})`,
              )
            : undefined,
          after
            ? sql`(length(${dichVuCoHan.code}), ${dichVuCoHan.code}) < (length(${after}), ${after})`
            : undefined,
        ),
      )
      .orderBy(desc(sql`length(${dichVuCoHan.code})`), desc(dichVuCoHan.code))
      .limit(query.limit + 1);
    const page = paginate(rows, query.limit);
    const khach = await khachTheoId(
      this.db,
      page.rows.map((r) => r.khachHangId),
    );
    return {
      next_cursor: page.next_cursor,
      rows: page.rows.map((r) => this.dau(actor, toDvch(r, khach.get(r.khachHangId), hn))),
    };
  }

  async find(actor: UserActor, id: string, tx: DbOrTx = this.db, lock = false): Promise<Dvch> {
    const q = tx
      .select()
      .from(dichVuCoHan)
      .where(and(eq(dichVuCoHan.id, id), this.phamVi(actor)));
    const [row] = await (lock ? q.for('update') : q);
    if (!row) throw notFound('Không tìm thấy dịch vụ hoặc bạn không có quyền với khách này.');
    return row;
  }

  async get(actor: UserActor, id: string) {
    chiNhanVien(actor);
    const r = await this.find(actor, id);
    const khach = await khachTheoId(this.db, [r.khachHangId]);
    return this.dau(actor, toDvch(r, khach.get(r.khachHangId), homNay()));
  }

  async create(tx: DbOrTx, actor: UserActor, input: DvchCreateInput, ctx: RequestContext) {
    await this.scope.assertCustomer(actor, khachHang, KH_COLS, input.khach_hang_id, tx);
    await this.kiemMang(tx, actor, input.ma_dv);
    await this.kiemDon(tx, input.don_hang_id, input.khach_hang_id);
    this.kiemNgay(input.tu_ngay, input.den_ngay);
    const ten = input.ten_dv ?? (input.ma_dv ? await this.tenTuDanhMuc(tx, input.ma_dv) : null);
    if (!ten && !input.ma_dv) throw invalid('Nhập mã dịch vụ hoặc tên dịch vụ.');
    const [row] = await tx
      .insert(dichVuCoHan)
      .values({
        code: await nextCode(tx, 'crm.dich_vu_co_han'),
        khachHangId: input.khach_hang_id,
        maDv: input.ma_dv,
        tenDv: ten,
        doiTacCode: input.doi_tac_code,
        nhaCungCap: input.nha_cung_cap,
        soSerial: input.so_serial,
        tuNgay: input.tu_ngay,
        denNgay: input.den_ngay,
        donHangId: input.don_hang_id,
        trangThai: input.trang_thai ?? 'dang_dung',
        trangThaiLh: 'chua_lien_he',
        ghiChu: input.ghi_chu,
        createdBy: actor.id,
        updatedBy: actor.id,
      })
      .returning();
    await this.audit.record(
      {
        actor,
        action: 'dich_vu_co_han.tao',
        entity: 'crm.dich_vu_co_han',
        entityId: row!.id,
        after: row,
        ctx,
      },
      tx,
    );
    const khach = await khachTheoId(tx, [row!.khachHangId]);
    return this.dau(actor, toDvch(row!, khach.get(row!.khachHangId), homNay()));
  }

  async update(
    actor: UserActor,
    id: string,
    version: number,
    input: DvchUpdateInput,
    ctx: RequestContext,
  ) {
    return this.db.transaction(async (tx) => {
      const cu = await this.find(actor, id, tx, true);
      if (cu.version !== version) throw versionConflict();
      const d = daGui(input);
      if (d.den_ngay === null) throw invalid('Dịch vụ phải có ngày hết hạn.');
      if (d.ma_dv !== undefined) await this.kiemMang(tx, actor, d.ma_dv);
      await this.kiemDon(tx, d.don_hang_id, cu.khachHangId);
      this.kiemNgay(
        d.tu_ngay !== undefined ? d.tu_ngay : cu.tuNgay,
        d.den_ngay !== undefined ? d.den_ngay : cu.denNgay,
      );
      const ten =
        d.ten_dv !== undefined
          ? d.ten_dv
          : d.ma_dv && !cu.tenDv
            ? await this.tenTuDanhMuc(tx, d.ma_dv)
            : undefined;
      const [row] = await tx
        .update(dichVuCoHan)
        .set({
          ...(d.ma_dv !== undefined ? { maDv: d.ma_dv } : {}),
          ...(ten !== undefined ? { tenDv: ten } : {}),
          ...(d.doi_tac_code !== undefined ? { doiTacCode: d.doi_tac_code } : {}),
          ...(d.nha_cung_cap !== undefined ? { nhaCungCap: d.nha_cung_cap } : {}),
          ...(d.so_serial !== undefined ? { soSerial: d.so_serial } : {}),
          ...(d.tu_ngay !== undefined ? { tuNgay: d.tu_ngay } : {}),
          ...(d.den_ngay ? { denNgay: d.den_ngay } : {}),
          // Đổi hạn thì trạng thái liên hệ của hạn cũ không còn đúng.
          ...(d.den_ngay && d.den_ngay !== cu.denNgay ? { trangThaiLh: 'chua_lien_he' } : {}),
          ...(d.don_hang_id !== undefined ? { donHangId: d.don_hang_id } : {}),
          ...(d.trang_thai ? { trangThai: d.trang_thai } : {}),
          ...(d.ghi_chu !== undefined ? { ghiChu: d.ghi_chu } : {}),
          version: cu.version + 1,
          updatedAt: new Date(),
          updatedBy: actor.id,
        })
        .where(eq(dichVuCoHan.id, id))
        .returning();
      // Đổi hạn thì việc nhắc của hạn cũ không còn đúng: đóng, job tạo lại theo hạn mới nếu cần.
      if (d.den_ngay && d.den_ngay !== cu.denNgay) {
        await dongViecNhac(
          tx,
          'GH',
          cu.code,
          'hoan_thanh',
          noiGhiChu(null, actor.hoTen, `Đổi hạn dịch vụ sang ${d.den_ngay}`),
        );
      }
      // Chuyển sang `ngung`: việc nhắc đang mở không còn ý nghĩa (S24 mục 5).
      if (d.trang_thai === 'ngung' && cu.trangThai !== 'ngung') {
        await dongViecNhac(
          tx,
          'GH',
          cu.code,
          'huy',
          noiGhiChu(null, actor.hoTen, 'Đóng: dịch vụ chuyển sang ngừng'),
        );
      }
      await this.audit.record(
        {
          actor,
          action: 'dich_vu_co_han.sua',
          entity: 'crm.dich_vu_co_han',
          entityId: id,
          before: cu,
          after: row,
          ctx,
        },
        tx,
      );
      const khach = await khachTheoId(tx, [row!.khachHangId]);
      return this.dau(actor, toDvch(row!, khach.get(row!.khachHangId), homNay()));
    });
  }

  async remove(actor: UserActor, id: string, version: number, ctx: RequestContext) {
    await this.db.transaction(async (tx) => {
      const cu = await this.find(actor, id, tx, true);
      if (cu.version !== version) throw versionConflict();
      await tx
        .update(dichVuCoHan)
        .set({
          deletedAt: new Date(),
          version: cu.version + 1,
          updatedAt: new Date(),
          updatedBy: actor.id,
        })
        .where(eq(dichVuCoHan.id, id));
      await dongViecNhac(
        tx,
        'GH',
        cu.code,
        'huy',
        `Đóng: xóa dịch vụ (${actor.hoTen}, ${homNay()})`,
      );
      await this.audit.record(
        {
          actor,
          action: 'dich_vu_co_han.xoa',
          entity: 'crm.dich_vu_co_han',
          entityId: id,
          before: cu,
          ctx,
        },
        tx,
      );
    });
  }
}
