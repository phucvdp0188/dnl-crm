/**
 * Cơ quan quản lý của khách (thuế, BHXH, hải quan…) và tài khoản nộp tiền (`Bosung.js:cq_*`, K08). Đọc `KH_XEM`,
 * ghi `HS_SUA` hoặc `KH_SUA` (`cq_canEdit_`), phạm vi khách.
 */
import { cu_phap_nop, ngay_viet_nam, thu_tu_loai_co_quan, type Ky } from '@dnl/domain';
import { Inject, Injectable } from '@nestjs/common';
import { and, eq, isNull, sql } from 'drizzle-orm';
import { z } from 'zod';
import { AuditService, type RequestContext } from '../audit/audit.service.js';
import { can, type UserActor } from '../auth/actor.js';
import { nextCode } from '../common/code-sequence.js';
import { invalid, notFound, text } from '../common/chung.js';
import { raApi, vaoCot } from '../common/cot.js';
import { chiNhanVien } from '../common/du-lieu.js';
import { ProblemError } from '../common/problem.js';
import { versionConflict } from '../common/version.js';
import { DB, type Db, type DbOrTx } from '../db/client.js';
import { coQuanQuanLy, khachHang } from '../db/schema/index.js';
import { ScopeService } from '../scope/scope.service.js';
import { khachDeGhi } from './chung.js';

const TaiKhoan = z.strictObject({
  so: z
    .string()
    .transform((v) => v.replace(/\s+/g, ''))
    .pipe(z.string().regex(/^[0-9A-Za-z.-]{4,40}$/, 'Số tài khoản không hợp lệ.')),
  nh: z.string().trim().max(120).default(''),
  ten: z.string().trim().max(160).default(''),
});

export const AgencyBody = z.strictObject({
  loai: z.string().trim().max(60).optional(),
  ten_co_quan: text(200),
  ma_co_quan: text(40),
  ma_don_vi: z
    .string()
    .max(60)
    .nullable()
    .transform((v) => v?.replace(/\s+/g, '').toUpperCase() || null)
    .optional(),
  cu_phap_nop: text(210),
  tai_khoan: z.array(TaiKhoan).max(10).optional(),
  can_bo: text(120),
  sdt: text(60),
  email: z
    .union([z.email('Email cán bộ chưa đúng định dạng.').max(120), z.literal(''), z.null()])
    .transform((v) => v || null)
    .optional(),
  dia_chi: text(250),
  ghi_chu: text(1500),
  thu_tu: z.number().int().min(0).max(10_000).optional(),
});

type Row = typeof coQuanQuanLy.$inferSelect;
type TaiKhoanLuu = z.infer<typeof TaiKhoan>;

const dsTaiKhoan = (v: unknown): TaiKhoanLuu[] => (Array.isArray(v) ? (v as TaiKhoanLuu[]) : []);

function kiemNoiDung(r: Partial<Pick<Row, 'tenCoQuan' | 'maCoQuan' | 'maDonVi' | 'taiKhoan'>>) {
  if (!r.tenCoQuan && !r.maCoQuan && !r.maDonVi && !dsTaiKhoan(r.taiKhoan).length) {
    throw invalid('Nhập ít nhất tên cơ quan, mã cơ quan, mã đơn vị hoặc một tài khoản.');
  }
}

function view(r: Row, kh: { tenDn: string | null; mst: string | null }) {
  return {
    ...raApi(r),
    tai_khoan: dsTaiKhoan(r.taiKhoan),
    /** Nội dung chuyển khoản đã thay biến, theo tháng hiện tại. */
    cu_phap_xem: cu_phap_nop(r.cuPhapNop, {
      ma_don_vi: r.maDonVi,
      ten_dn: kh.tenDn,
      mst: kh.mst,
      ky: ngay_viet_nam().slice(0, 7) as Ky,
    }),
  };
}

@Injectable()
export class CoQuanService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly scope: ScopeService,
    private readonly audit: AuditService,
  ) {}

  private kiemGhi(actor: UserActor) {
    chiNhanVien(actor);
    if (!can(actor, 'HS_SUA') && !can(actor, 'KH_SUA')) {
      throw new ProblemError(403, 'forbidden', 'Bạn không có quyền sửa cơ quan quản lý.');
    }
  }

  private async khach(tx: DbOrTx, actor: UserActor, id: string) {
    const [kh] = await tx
      .select({ tenDn: khachHang.tenDn, mst: khachHang.mst })
      .from(khachHang)
      .where(
        and(
          eq(khachHang.id, id),
          isNull(khachHang.deletedAt),
          this.scope.khachCondition(actor, sql`crm.khach_hang.id`),
        ),
      );
    if (!kh) throw notFound('Không tìm thấy khách hàng hoặc bạn không có quyền.');
    return kh;
  }

  async list(actor: UserActor, khachHangId: string) {
    chiNhanVien(actor);
    const kh = await this.khach(this.db, actor, khachHangId);
    const rows = await this.db
      .select()
      .from(coQuanQuanLy)
      .where(and(isNull(coQuanQuanLy.deletedAt), eq(coQuanQuanLy.khachHangId, khachHangId)));
    rows.sort(
      (a, b) =>
        thu_tu_loai_co_quan(a.loai) - thu_tu_loai_co_quan(b.loai) ||
        a.thuTu - b.thuTu ||
        a.code.localeCompare(b.code),
    );
    return { rows: rows.map((r) => view(r, kh)) };
  }

  async create(
    tx: DbOrTx,
    actor: UserActor,
    khachHangId: string,
    input: z.infer<typeof AgencyBody>,
    ctx: RequestContext,
  ) {
    this.kiemGhi(actor);
    const kh = await khachDeGhi(tx, this.scope, actor, khachHangId);
    const values = {
      ...vaoCot<typeof coQuanQuanLy.$inferInsert>(input),
      loai: input.loai || 'Khác',
      khachHangId,
    };
    kiemNoiDung(values);
    const [row] = await tx
      .insert(coQuanQuanLy)
      .values({
        ...values,
        code: await nextCode(tx, 'crm.co_quan_quan_ly'),
        createdBy: actor.id,
        updatedBy: actor.id,
      })
      .returning();
    await this.audit.record(
      { actor, action: 'co_quan.tao', entity: 'crm.co_quan_quan_ly', entityId: row!.id, after: row, ctx }, // prettier-ignore
      tx,
    );
    return view(row!, kh);
  }

  private async tim(tx: DbOrTx, actor: UserActor, id: string, version: number) {
    this.kiemGhi(actor);
    const [row] = await tx
      .select()
      .from(coQuanQuanLy)
      .where(
        and(
          eq(coQuanQuanLy.id, id),
          isNull(coQuanQuanLy.deletedAt),
          this.scope.khachCondition(actor, sql`crm.co_quan_quan_ly.khach_hang_id`),
        ),
      )
      .for('update');
    if (!row) throw notFound('Không tìm thấy cơ quan quản lý hoặc bạn không có quyền.');
    if (row.version !== version) throw versionConflict();
    return row;
  }

  async update(
    actor: UserActor,
    id: string,
    version: number,
    input: z.infer<typeof AgencyBody>,
    ctx: RequestContext,
  ) {
    return this.db.transaction(async (tx) => {
      const cu = await this.tim(tx, actor, id, version);
      const doi = vaoCot<typeof coQuanQuanLy.$inferInsert>(input);
      if (input.loai !== undefined) doi.loai = input.loai || 'Khác';
      kiemNoiDung({ ...cu, ...doi });
      const [row] = await tx
        .update(coQuanQuanLy)
        .set({ ...doi, version: cu.version + 1, updatedAt: new Date(), updatedBy: actor.id })
        .where(eq(coQuanQuanLy.id, id))
        .returning();
      await this.audit.record(
        { actor, action: 'co_quan.sua', entity: 'crm.co_quan_quan_ly', entityId: id, before: cu, after: row, ctx }, // prettier-ignore
        tx,
      );
      return view(row!, await this.khach(tx, actor, row!.khachHangId));
    });
  }

  async remove(actor: UserActor, id: string, version: number, ctx: RequestContext) {
    await this.db.transaction(async (tx) => {
      const cu = await this.tim(tx, actor, id, version);
      await tx
        .update(coQuanQuanLy)
        .set({ deletedAt: new Date(), version: cu.version + 1, updatedBy: actor.id })
        .where(eq(coQuanQuanLy.id, id));
      await this.audit.record(
        { actor, action: 'co_quan.xoa', entity: 'crm.co_quan_quan_ly', entityId: id, before: cu, ctx }, // prettier-ignore
        tx,
      );
    });
  }
}
