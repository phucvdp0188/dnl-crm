/** Báo cáo lãi lỗ (menu 31): đọc số, tính ở `@dnl/domain` `lai-lo.ts`. Số toàn công ty, như `pl_need_`. */
import { bao_cao_lai_lo, khoang_lai_lo, ngay_viet_nam, nhan_enum } from '@dnl/domain';
import { Inject, Injectable } from '@nestjs/common';
import { and, eq, inArray, isNull, sql } from 'drizzle-orm';
import { z } from 'zod';
import { can, type UserActor } from '../auth/actor.js';
import { danhMucDichVu } from '../common/chung.js';
import { chiNhanVien } from '../common/du-lieu.js';
import { ProblemError } from '../common/problem.js';
import { DB, type Db } from '../db/client.js';
import {
  chiTietDon,
  congNo,
  donHang,
  hoaHong,
  phanBoThanhToan,
  thanhToan,
} from '../db/schema/index.js';

const thang = z
  .string()
  .regex(/^\d{4}-(0[1-9]|1[0-2])$/)
  .optional();
export const ProfitLossQuery = z.object({
  tu: thang,
  den: thang,
  so_sanh: z.enum(['nam', 'truoc']).optional(),
});

const so = (v: string | null) => Number(v ?? 0);

@Injectable()
export class LaiLoService {
  constructor(@Inject(DB) private readonly db: Db) {}

  async report(actor: UserActor, query: z.infer<typeof ProfitLossQuery>) {
    chiNhanVien(actor);
    if (!can(actor, 'GIA_NHAP') && !can(actor, 'DT_QL')) {
      throw new ProblemError(403, 'forbidden', 'Bạn không có quyền xem báo cáo lãi lỗ công ty.');
    }
    const hom_nay = ngay_viet_nam();
    const k = khoang_lai_lo({ ...query, hom_nay });
    const cacThang = [...k.thang, ...k.thang_so_sanh].sort();
    const dau = `${cacThang[0]}-01`;
    const cuoi = sql`(${`${cacThang.at(-1)}-01`}::date + interval '1 month')`;
    // Kỳ năm, quý bắt đầu trước khoảng vẫn đóng góp: lấy từ đầu năm.
    const dauNam = `${cacThang[0]!.slice(0, 4)}-01-01`;

    const cn = await this.db
      .select({
        nguon: congNo.nguon,
        soTien: congNo.soTien,
        ky: congNo.ky,
        maDv: congNo.maDv,
      })
      .from(congNo)
      .where(
        and(
          isNull(congNo.deletedAt),
          sql`${congNo.ngayDauKy} >= ${dauNam}::date`,
          sql`${congNo.ngayDauKy} < ${cuoi}`,
        ),
      )
      .orderBy(sql`length(${congNo.code})`, congNo.code);
    const dong = await this.db
      .select({
        ngay: donHang.ngayDangKy,
        cachBan: chiTietDon.cachBan,
        thanhTien: chiTietDon.thanhTien,
        thanhTienNhap: chiTietDon.thanhTienNhap,
        maDv: chiTietDon.maDv,
      })
      .from(chiTietDon)
      .innerJoin(donHang, eq(donHang.id, chiTietDon.donHangId))
      .where(
        and(
          isNull(chiTietDon.deletedAt),
          isNull(donHang.deletedAt),
          sql`${donHang.trangThai} is distinct from 'huy'`,
          sql`${donHang.ngayDangKy} >= ${dau}::date`,
          sql`${donHang.ngayDangKy} < ${cuoi}`,
        ),
      )
      .orderBy(sql`length(${chiTietDon.code})`, chiTietDon.code);
    const phieu = await this.db
      .select()
      .from(thanhToan)
      .where(
        and(
          isNull(thanhToan.deletedAt),
          sql`${thanhToan.ngayTt} >= ${dau}::date`,
          sql`${thanhToan.ngayTt} < ${cuoi}`,
        ),
      )
      .orderBy(sql`length(${thanhToan.code})`, thanhToan.code);
    const ids = phieu.map((p) => p.id);
    const coPhanBo = new Set(
      ids.length
        ? (
            await this.db
              .selectDistinct({ id: phanBoThanhToan.thanhToanId })
              .from(phanBoThanhToan)
              .where(inArray(phanBoThanhToan.thanhToanId, ids))
          ).map((x) => x.id)
        : [],
    );
    const chiHoaHong = new Set(
      ids.length
        ? (
            await this.db
              .select({ id: hoaHong.phieuChiId })
              .from(hoaHong)
              .where(and(inArray(hoaHong.phieuChiId, ids), isNull(hoaHong.deletedAt)))
          ).map((x) => x.id)
        : [],
    );

    const dv = await danhMucDichVu(this.db, [
      ...cn.map((c) => c.maDv ?? ''),
      ...dong.map((l) => l.maDv ?? ''),
    ]);
    const nhom = (maDv: string | null) => {
      const ma = maDv ? dv.get(maDv)?.nhom : null;
      return ma ? (nhan_enum('NHOM_DV', ma) ?? null) : null;
    };

    return bao_cao_lai_lo({
      ...query,
      hom_nay,
      cong_no: cn.map((c) => ({
        nguon: c.nguon,
        so_tien: so(c.soTien),
        ky: c.ky,
        nhom: nhom(c.maDv),
      })),
      dong_don: dong.map((l) => ({
        ngay: l.ngay,
        ncc_thu: l.cachBan === 'gioi_thieu_ncc_thu',
        thanh_tien: so(l.thanhTien),
        thanh_tien_nhap: so(l.thanhTienNhap),
        nhom: nhom(l.maDv),
      })),
      phieu: phieu.map((p) => ({
        ngay: p.ngayTt,
        loai: p.loai,
        so_tien: so(p.soTien),
        doi_tuong: p.doiTuong,
        khoan_muc: p.khoanMuc,
        ghi_chu: p.ghiChu,
        co_don: !!p.donHangId,
        co_phan_bo: coPhanBo.has(p.id),
        co_khach: !!p.khachHangId,
        nguon_cu: p.nguonCu,
        la_chi_hoa_hong: chiHoaHong.has(p.id),
      })),
    });
  }
}
