/**
 * Danh sách phiếu thu của khách (`Sales.js:tc_*` phần thu; menu 27 tab "Phiếu thu").
 * Chỉ đọc. Phiếu thu công nợ và phiếu thu đơn hàng đều là `fin.thanh_toan` `loai = thu`, `doi_tuong = khach_hang`.
 * Phạm vi: khách trong phạm vi của người gọi. Người bị giới hạn mảng chỉ thấy phiếu có phân bổ vào khoản
 * công nợ thuộc mảng của mình, và số tiền, phân bổ chỉ tính phần đó (không lộ tổng tiền mảng kia).
 */
import { Inject, Injectable } from '@nestjs/common';
import { and, eq, ilike, inArray, isNull, or, sql } from 'drizzle-orm';
import { z } from 'zod';
import type { UserActor } from '../auth/actor.js';
import { like, mangCuaActor, ngay, tenNguoiDung } from '../common/chung.js';
import { moiNhatTruoc, truocCursor } from '../common/cursor-ma.js';
import { pageQuery, paginate } from '../common/cursor.js';
import { chiNhanVien } from '../common/du-lieu.js';
import { DB, type Db } from '../db/client.js';
import { congNo, khachHang, phanBoThanhToan, thanhToan } from '../db/schema/index.js';
import { mangCongNo } from '../scope/mang-sql.js';
import { ScopeService } from '../scope/scope.service.js';
import { sanitize } from '../serialize/sanitize.js';

export const ReceiptQuery = z.object({
  q: z.string().trim().max(100).optional(),
  khach_hang_id: z.uuid().optional(),
  tu: ngay.optional(),
  den: ngay.optional(),
  hinh_thuc: z.string().trim().max(50).optional(),
  nguoi_thu: z.uuid().optional(),
  /** `cong_no`: có phân bổ vào công nợ; `don_hang`: thu theo đơn hàng. */
  nguon: z.enum(['cong_no', 'don_hang']).optional(),
  ...pageQuery,
});

@Injectable()
export class PhieuThuService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly scope: ScopeService,
  ) {}

  async list(actor: UserActor, query: z.infer<typeof ReceiptQuery>) {
    chiNhanVien(actor);
    const mang = mangCuaActor(actor);
    const q = query.q ? like(query.q) : undefined;
    const cungMang = mangCongNo(mang);
    const phanBoThay = cungMang
      ? sql`exists (select 1 from fin.phan_bo_thanh_toan pb
          join fin.cong_no on fin.cong_no.id = pb.cong_no_id
          where pb.thanh_toan_id = fin.thanh_toan.id and ${cungMang})`
      : undefined;
    const coPhanBo = sql`exists (select 1 from fin.phan_bo_thanh_toan pb where pb.thanh_toan_id = fin.thanh_toan.id)`;
    const where = and(
      isNull(thanhToan.deletedAt),
      eq(thanhToan.loai, 'thu'),
      eq(thanhToan.doiTuong, 'khach_hang'),
      this.scope.khachCondition(actor, sql`fin.thanh_toan.khach_hang_id`),
      phanBoThay,
      query.khach_hang_id ? eq(thanhToan.khachHangId, query.khach_hang_id) : undefined,
      query.tu ? sql`${thanhToan.ngayTt} >= ${query.tu}::date` : undefined,
      query.den ? sql`${thanhToan.ngayTt} <= ${query.den}::date` : undefined,
      query.hinh_thuc ? eq(thanhToan.hinhThuc, query.hinh_thuc) : undefined,
      query.nguoi_thu ? eq(thanhToan.nguoiThu, query.nguoi_thu) : undefined,
      query.nguon === 'cong_no' ? coPhanBo : undefined,
      query.nguon === 'don_hang' ? sql`not ${coPhanBo}` : undefined,
      q
        ? or(
            ilike(thanhToan.code, q),
            ilike(thanhToan.ghiChu, q),
            sql`fin.thanh_toan.khach_hang_id in (select k.id from crm.khach_hang k
              where k.code ilike ${q} or k.ten_dn ilike ${q} or k.mst ilike ${q})`,
          )
        : undefined,
    );
    const rows = await this.db
      .select()
      .from(thanhToan)
      .where(and(where, truocCursor(thanhToan.code, query.cursor)))
      .orderBy(...moiNhatTruoc(thanhToan.code))
      .limit(query.limit + 1);
    const page = paginate(rows, query.limit);
    const ids = page.rows.map((r) => r.id);
    const pb = ids.length
      ? await this.db
          .select({
            thanh_toan_id: phanBoThanhToan.thanhToanId,
            stt: phanBoThanhToan.stt,
            cong_no_id: phanBoThanhToan.congNoId,
            cong_no_code: phanBoThanhToan.congNoCode,
            ky: congNo.ky,
            so_tien: phanBoThanhToan.soTien,
          })
          .from(phanBoThanhToan)
          .leftJoin(congNo, eq(congNo.id, phanBoThanhToan.congNoId))
          .where(
            and(inArray(phanBoThanhToan.thanhToanId, ids), mang && cungMang ? cungMang : undefined),
          )
          .orderBy(phanBoThanhToan.thanhToanId, phanBoThanhToan.stt)
      : [];
    const kh = new Map(
      (page.rows.length
        ? await this.db
            .select({ id: khachHang.id, code: khachHang.code, ten: khachHang.tenDn })
            .from(khachHang)
            .where(
              inArray(khachHang.id, [
                ...new Set(page.rows.map((r) => r.khachHangId).filter((x): x is string => !!x)),
              ]),
            )
        : []
      ).map((k) => [k.id, k]),
    );
    const ten = await tenNguoiDung(
      this.db,
      page.rows.map((r) => r.nguoiThu),
    );
    const [tong] = await this.db
      .select({
        so_phieu: sql<number>`count(*)::int`,
        tong_tien: sql<string>`coalesce(sum(${thanhToan.soTien}), 0)`,
      })
      .from(thanhToan)
      .where(where);
    return {
      rows: sanitize(
        actor,
        'thanh_toan',
        page.rows.map((r) => {
          const phan = pb
            .filter((p) => p.thanh_toan_id === r.id)
            .map((p) => ({
              cong_no_id: p.cong_no_id,
              code: p.cong_no_code,
              ky: p.ky,
              so_tien: Number(p.so_tien),
            }));
          return {
            id: r.id,
            code: r.code,
            khach_hang_id: r.khachHangId,
            ma_khach_hang: (r.khachHangId && kh.get(r.khachHangId)?.code) || null,
            ten_khach_hang: (r.khachHangId && kh.get(r.khachHangId)?.ten) || null,
            ngay_tt: r.ngayTt,
            // Người giới hạn mảng chỉ thấy phần phân bổ vào mảng mình.
            so_tien: mang ? phan.reduce((a, p) => a + p.so_tien, 0) : Number(r.soTien ?? 0),
            hinh_thuc: r.hinhThuc,
            nguoi_thu: r.nguoiThu,
            ten_nguoi_thu: ten(r.nguoiThu),
            ghi_chu: r.ghiChu,
            link_chung_tu: r.linkChungTu,
            don_hang_id: r.donHangId,
            phan_bo: phan,
            created_at: r.createdAt.toISOString(),
          };
        }),
      ),
      next_cursor: page.next_cursor,
      tong: {
        so_phieu: tong!.so_phieu,
        // Tổng chỉ chính xác với người không giới hạn mảng; người giới hạn mảng không nhận tổng.
        tong_tien: mang ? null : Number(tong!.tong_tien),
      },
    };
  }
}
