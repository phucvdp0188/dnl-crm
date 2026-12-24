/** Lượt giới thiệu khách cho đối tác: `Sales.js:gtd_list_`, `gtd_update_`. Lọc theo phạm vi khách. */
import { ENUM_NGHIEP_VU, ngay_viet_nam } from '@dnl/domain';
import { Inject, Injectable } from '@nestjs/common';
import { and, asc, eq, inArray, isNull, sql } from 'drizzle-orm';
import { z } from 'zod';
import { AuditService, type RequestContext } from '../audit/audit.service.js';
import type { UserActor } from '../auth/actor.js';
import { invalid, notFound, tenNguoiDung, uuidRef } from '../common/chung.js';
import { raApi } from '../common/cot.js';
import { chiNhanVien } from '../common/du-lieu.js';
import { versionConflict } from '../common/version.js';
import { DB, type Db, type DbOrTx } from '../db/client.js';
import { doiTac, donHang, gioiThieuDt, khachHang, users } from '../db/schema/index.js';
import { ScopeService } from '../scope/scope.service.js';

const E = ENUM_NGHIEP_VU;
const TT = E.TT_GTD.ma as [string, ...string[]];

export const PartnerReferralPatchBody = z.strictObject({
  trang_thai: z.enum(TT).optional(),
  /** Nối thêm vào nhật ký trao đổi. */
  ghi_chu: z.string().trim().max(500).optional(),
  /** Gắn đơn thì trạng thái thành "Khách đồng ý dùng". */
  don_hang_id: uuidRef,
});
export const PartnerReferralQuery = z.object({
  ma_dt: z.string().trim().max(40).optional(),
  khach_hang_id: z.uuid().optional(),
  trang_thai: z.enum(TT).optional(),
  tu: z.iso.date().optional(),
  den: z.iso.date().optional(),
});

type Row = typeof gioiThieuDt.$inferSelect;

@Injectable()
export class GioiThieuDtService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly scope: ScopeService,
    private readonly audit: AuditService,
  ) {}

  private phamVi(actor: UserActor) {
    chiNhanVien(actor);
    return and(
      isNull(gioiThieuDt.deletedAt),
      this.scope.khachCondition(actor, sql`sales.gioi_thieu_dt.khach_hang_id`),
    )!;
  }

  private async view(tx: DbOrTx, rows: Row[]) {
    const idKh = rows.map((r) => r.khachHangId).filter((x): x is string => !!x);
    const idDon = rows.map((r) => r.donHangId).filter((x): x is string => !!x);
    const ma = rows.map((r) => r.doiTacCode).filter((x): x is string => !!x);
    const kh = idKh.length
      ? await tx
          .select({ id: khachHang.id, ten: khachHang.tenDn })
          .from(khachHang)
          .where(inArray(khachHang.id, idKh))
      : [];
    const don = idDon.length
      ? await tx
          .select({ id: donHang.id, code: donHang.code })
          .from(donHang)
          .where(inArray(donHang.id, idDon))
      : [];
    const dt = ma.length
      ? await tx
          .select({ code: doiTac.code, ten: doiTac.tenDt })
          .from(doiTac)
          .where(inArray(doiTac.code, ma))
      : [];
    const ten = await tenNguoiDung(
      tx,
      rows.map((r) => r.nguoiGui),
    );
    return rows.map((r) => ({
      ...raApi(r),
      id: r.id,
      version: r.version,
      ten_khach_hang: kh.find((k) => k.id === r.khachHangId)?.ten ?? null,
      ten_doi_tac: dt.find((d) => d.code === r.doiTacCode)?.ten ?? null,
      ma_don: don.find((d) => d.id === r.donHangId)?.code ?? null,
      ten_nguoi_gui: ten(r.nguoiGui),
    }));
  }

  async list(actor: UserActor, query: z.infer<typeof PartnerReferralQuery>) {
    const ngayGui = sql`(${gioiThieuDt.ngayGui} at time zone 'Asia/Ho_Chi_Minh')::date`;
    const rows = await this.db
      .select()
      .from(gioiThieuDt)
      .where(
        and(
          this.phamVi(actor),
          query.ma_dt ? eq(gioiThieuDt.doiTacCode, query.ma_dt) : undefined,
          query.khach_hang_id ? eq(gioiThieuDt.khachHangId, query.khach_hang_id) : undefined,
          query.trang_thai ? eq(gioiThieuDt.trangThai, query.trang_thai) : undefined,
          query.tu ? sql`${ngayGui} >= ${query.tu}::date` : undefined,
          query.den ? sql`${ngayGui} <= ${query.den}::date` : undefined,
        ),
      )
      .orderBy(sql`${gioiThieuDt.ngayGui} desc nulls last`, asc(gioiThieuDt.code));
    return { rows: await this.view(this.db, rows) };
  }

  async update(
    actor: UserActor,
    id: string,
    version: number,
    input: z.infer<typeof PartnerReferralPatchBody>,
    ctx: RequestContext,
  ) {
    return this.db.transaction(async (tx) => {
      const [cur] = await tx
        .select()
        .from(gioiThieuDt)
        .where(and(eq(gioiThieuDt.id, id), this.phamVi(actor)))
        .for('update');
      if (!cur) throw notFound('Không tìm thấy lượt giới thiệu hoặc bạn không có quyền.');
      if (cur.version !== version) throw versionConflict();
      if (input.don_hang_id) {
        const [don] = await tx
          .select({ khach: donHang.khachHangId })
          .from(donHang)
          .where(and(eq(donHang.id, input.don_hang_id), isNull(donHang.deletedAt)));
        if (!don || don.khach !== cur.khachHangId) {
          throw invalid('Đơn hàng phải thuộc khách của lượt giới thiệu này.');
        }
      }
      let ghiChuDt = cur.ghiChuDt;
      if (input.ghi_chu) {
        const [toi] = await tx.select({ ten: users.hoTen }).from(users).where(eq(users.id, actor.id)); // prettier-ignore
        const dong = `${ngay_viet_nam()} ${toi?.ten ?? ''}: ${input.ghi_chu}`;
        ghiChuDt = [ghiChuDt, dong].filter(Boolean).join('\n');
      }
      const [row] = await tx
        .update(gioiThieuDt)
        .set({
          ...(input.trang_thai ? { trangThai: input.trang_thai } : {}),
          ...(input.don_hang_id !== undefined ? { donHangId: input.don_hang_id } : {}),
          ...(input.don_hang_id ? { trangThai: 'khach_dong_y_dung' } : {}),
          ghiChuDt,
          ngayCapNhat: new Date(),
          version: cur.version + 1,
          updatedAt: new Date(),
          updatedBy: actor.id,
        })
        .where(eq(gioiThieuDt.id, id))
        .returning();
      await this.audit.record(
        { actor, action: 'gioi_thieu_dt.cap_nhat', entity: 'sales.gioi_thieu_dt', entityId: id, before: cur, after: row, ctx }, // prettier-ignore
        tx,
      );
      const [out] = await this.view(tx, [row!]);
      return out!;
    });
  }
}
