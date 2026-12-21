/**
 * Đọc công nợ (`Billing.js:debt_list_`, `debt_view_`): danh sách có lọc kỳ, trạng thái, tuổi nợ và
 * chi tiết một dòng kèm phiếu thu đã phân bổ. Phạm vi `kh` + mảng nghiệp vụ theo nhóm dịch vụ (ADR-007 mục 6).
 */
import { ENUM_NGHIEP_VU, ngay_viet_nam } from '@dnl/domain';
import { Inject, Injectable } from '@nestjs/common';
import { and, eq, ilike, inArray, isNull, or, sql, type SQL } from 'drizzle-orm';
import { z } from 'zod';
import { KhachTtQuery, kiemNv, locKhachTt, locNv, MangQuery, NvQuery } from '../common/khach-tt.js';
import type { UserActor } from '../auth/actor.js';
import { like, mangCuaActor, notFound, tenNguoiDung } from '../common/chung.js';
import { moiNhatTruoc, truocCursor } from '../common/cursor-ma.js';
import { pageQuery, paginate } from '../common/cursor.js';
import { chiNhanVien } from '../common/du-lieu.js';
import { DB, type Db, type DbOrTx } from '../db/client.js';
import { congNo, khachHang, phanBoThanhToan, thanhToan } from '../db/schema/index.js';
import { mangCongNo } from '../scope/mang-sql.js';
import { ScopeService } from '../scope/scope.service.js';
import { sanitize } from '../serialize/sanitize.js';
import { raCongNo, tuoiNoSql, type CongNoRow } from './cong-no-view.js';

const E = ENUM_NGHIEP_VU;
export const KY_THU = z.string().regex(/^\d{4}(-(0[1-9]|1[0-2])|-Q[1-4])?$/, 'Kỳ không hợp lệ');
export const TUOI_NO = ['trong_han', '1_30_ngay', '31_60_ngay', 'tren_60_ngay'] as const;
const boolStr = z.enum(['true', 'false']).optional();

export const ReceivableQuery = z.object({
  q: z.string().trim().max(100).optional(),
  ky: KY_THU.optional(),
  /** Khoảng theo ngày đầu kỳ, `YYYY-MM` (gồm cả quý, năm bắt đầu trong khoảng). */
  tu_thang: z
    .string()
    .regex(/^\d{4}-(0[1-9]|1[0-2])$/)
    .optional(),
  den_thang: z
    .string()
    .regex(/^\d{4}-(0[1-9]|1[0-2])$/)
    .optional(),
  trang_thai: z.enum(E.TT_CN.ma as [string, ...string[]]).optional(),
  tuoi_no: z.enum(TUOI_NO).optional(),
  khach_hang_id: z.uuid().optional(),
  ma_dv: z.string().trim().max(50).optional(),
  /** `true`: chỉ dòng còn phải thu (`con_lai > 0`). */
  con_no: boolStr,
  /** Mặc định ẩn dòng lưu trữ. */
  luu_tru: boolStr,
  /** `true`: còn phải thu và quá hạn thanh toán (`han_tt` trước hôm nay). */
  qua_han: boolStr,
  /** Chỉ dòng của khách có trạng thái đang tính (như Tổng quan). */
  khach_tt: KhachTtQuery.optional(),
  /** Chỉ dòng của khách do nhân viên này phụ trách (kế toán hoặc pháp lý); trong cây của người gọi. */
  nv: NvQuery.optional(),
  /** Cộng thêm bộ lọc mảng (như Tổng quan). */
  mang: MangQuery.optional(),
  ...pageQuery,
});

@Injectable()
export class ReceivablesService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly scope: ScopeService,
  ) {}

  /** Điều kiện "dòng công nợ trong phạm vi" (dùng cho đọc và khóa dòng khi ghi). */
  trongPhamVi(actor: UserActor): SQL {
    chiNhanVien(actor);
    return and(
      isNull(congNo.deletedAt),
      this.scope.khachCondition(actor, sql`fin.cong_no.khach_hang_id`),
      mangCongNo(mangCuaActor(actor)),
    )!;
  }

  async find(actor: UserActor, id: string, tx: DbOrTx = this.db, lock = false): Promise<CongNoRow> {
    const q = tx
      .select()
      .from(congNo)
      .where(and(eq(congNo.id, id), this.trongPhamVi(actor)));
    const [row] = await (lock ? q.for('update') : q);
    if (!row) throw notFound('Không tìm thấy dòng công nợ hoặc bạn không có quyền.');
    return row;
  }

  /** Response của nhiều dòng, kèm mã và tên khách. */
  async views(tx: DbOrTx, actor: UserActor, rows: readonly CongNoRow[]) {
    const ids = [...new Set(rows.map((r) => r.khachHangId))];
    const kh = new Map(
      (ids.length
        ? await tx
            .select({ id: khachHang.id, code: khachHang.code, ten: khachHang.tenDn })
            .from(khachHang)
            .where(inArray(khachHang.id, ids))
        : []
      ).map((k) => [k.id, k]),
    );
    const homNay = ngay_viet_nam();
    return sanitize(
      actor,
      'cong_no',
      rows.map((r) =>
        raCongNo(
          r,
          {
            ma_khach_hang: kh.get(r.khachHangId)?.code ?? null,
            ten_khach_hang: kh.get(r.khachHangId)?.ten ?? null,
          },
          homNay,
        ),
      ),
    );
  }

  /** Một dòng kèm các phiếu thu còn hiệu lực đã phân bổ vào nó. */
  async detail(tx: DbOrTx, actor: UserActor, row: CongNoRow) {
    const [view] = await this.views(tx, actor, [row]);
    const pb = await tx
      .select({
        thanh_toan_id: thanhToan.id,
        code: thanhToan.code,
        ngay_tt: thanhToan.ngayTt,
        hinh_thuc: thanhToan.hinhThuc,
        nguoi_thu: thanhToan.nguoiThu,
        so_tien: phanBoThanhToan.soTien,
      })
      .from(phanBoThanhToan)
      .innerJoin(thanhToan, eq(thanhToan.id, phanBoThanhToan.thanhToanId))
      .where(and(eq(phanBoThanhToan.congNoId, row.id), isNull(thanhToan.deletedAt)))
      .orderBy(thanhToan.ngayTt, thanhToan.code);
    const ten = await tenNguoiDung(
      tx,
      pb.map((p) => p.nguoi_thu),
    );
    return {
      ...view!,
      phan_bo: pb.map((p) => ({
        ...p,
        so_tien: Number(p.so_tien),
        ten_nguoi_thu: ten(p.nguoi_thu),
      })),
    };
  }

  async get(actor: UserActor, id: string) {
    return this.detail(this.db, actor, await this.find(actor, id));
  }

  async list(actor: UserActor, query: z.infer<typeof ReceivableQuery>) {
    const q = query.q ? like(query.q) : undefined;
    const homNay = ngay_viet_nam();
    await kiemNv(this.scope, this.db, actor, query.nv);
    const where = and(
      this.trongPhamVi(actor),
      query.mang ? mangCongNo(query.mang) : undefined,
      locNv(congNo.khachHangId, query.nv),
      q
        ? or(
            ilike(congNo.code, q),
            ilike(congNo.maDv, q),
            ilike(congNo.dienGiai, q),
            sql`fin.cong_no.khach_hang_id in (select k.id from crm.khach_hang k
              where k.code ilike ${q} or k.ten_dn ilike ${q} or k.mst ilike ${q})`,
          )
        : undefined,
      query.ky ? eq(congNo.ky, query.ky) : undefined,
      query.tu_thang ? sql`${congNo.ngayDauKy} >= ${`${query.tu_thang}-01`}::date` : undefined,
      query.den_thang
        ? sql`${congNo.ngayDauKy} <= (${`${query.den_thang}-01`}::date + interval '1 month - 1 day')`
        : undefined,
      query.trang_thai ? eq(congNo.trangThai, query.trang_thai) : undefined,
      query.tuoi_no ? tuoiNoSql(query.tuoi_no, homNay) : undefined,
      query.khach_hang_id ? eq(congNo.khachHangId, query.khach_hang_id) : undefined,
      query.ma_dv ? eq(congNo.maDv, query.ma_dv) : undefined,
      query.con_no === 'true' ? sql`${congNo.conLai} > 0` : undefined,
      query.con_no === 'false' ? sql`${congNo.conLai} <= 0` : undefined,
      query.qua_han === 'true'
        ? sql`${congNo.conLai} > 0 and ${congNo.hanTt} < ${homNay}::date`
        : undefined,
      locKhachTt(congNo.khachHangId, query.khach_tt),
      eq(congNo.luuTru, query.luu_tru === 'true'),
    );
    const rows = await this.db
      .select()
      .from(congNo)
      .where(and(where, truocCursor(congNo.code, query.cursor)))
      .orderBy(...moiNhatTruoc(congNo.code))
      .limit(query.limit + 1);
    const page = paginate(rows, query.limit);
    // Tổng của cả bộ lọc (không theo trang), cho dòng tổng trên màn hình.
    const [tong] = await this.db
      .select({
        so_dong: sql<number>`count(*)::int`,
        tong_tien: sql<string>`coalesce(sum(${congNo.tongTien}), 0)`,
        da_thu: sql<string>`coalesce(sum(${congNo.daThu}), 0)`,
        giam_tru: sql<string>`coalesce(sum(${congNo.giamTru}), 0)`,
        con_lai: sql<string>`coalesce(sum(${congNo.conLai}), 0)`,
      })
      .from(congNo)
      .where(where);
    return {
      rows: await this.views(this.db, actor, page.rows),
      next_cursor: page.next_cursor,
      tong: {
        so_dong: tong!.so_dong,
        tong_tien: Number(tong!.tong_tien),
        da_thu: Number(tong!.da_thu),
        giam_tru: Number(tong!.giam_tru),
        con_lai: Number(tong!.con_lai),
      },
    };
  }
}
