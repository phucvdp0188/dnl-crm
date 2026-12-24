/**
 * Tổng quan bán hàng (menu 11, S55/K14): `GET /v1/sales/overview`. SQL chỉ lọc theo phạm vi và kỳ,
 * quy tắc gộp ở `@dnl/domain` `tong_hop_ban_hang` (golden test ranh giới hai kỳ).
 * Phạm vi = đúng phạm vi danh sách đơn hàng (`DH_XEM`, khách trong phạm vi, mảng nghiệp vụ).
 * Giá vốn, lợi nhuận chỉ trả khi có `GIA_NHAP`.
 */
import {
  KY_TONG_QUAN,
  khoang_ky,
  ngay_viet_nam,
  phan_tram_so_ky_truoc,
  SO_NGAY_SAP_HET_HAN,
  cong_ngay,
  tong_hop_ban_hang,
  type DonBanHang,
  type TongHopBanHang,
} from '@dnl/domain';
import { Inject, Injectable } from '@nestjs/common';
import { and, asc, between, eq, gt, inArray, isNotNull, isNull, lte, sql } from 'drizzle-orm';
import { z } from 'zod';
import { can, type UserActor } from '../auth/actor.js';
import { mangCuaActor } from '../common/chung.js';
import { chiNhanVien } from '../common/du-lieu.js';
import { DB, type Db } from '../db/client.js';
import { chiTietDon, dichVu, donHang, khachHang, thanhToan } from '../db/schema/index.js';
import { mangDonHang } from '../scope/mang-sql.js';
import { ScopeService } from '../scope/scope.service.js';

const NGAY = z.iso.date();
export const SalesOverviewQuery = z.object({
  ky: z.enum(KY_TONG_QUAN).default('m0'),
  tu: NGAY.optional(),
  den: NGAY.optional(),
});

const so = (v: string | null) => (v === null ? 0 : Number(v));

@Injectable()
export class BanHangService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly scope: ScopeService,
  ) {}

  private donTrongPhamVi(actor: UserActor) {
    return and(
      isNull(donHang.deletedAt),
      this.scope.khachCondition(actor, sql`sales.don_hang.khach_hang_id`),
      mangDonHang(mangCuaActor(actor), actor.id),
    )!;
  }

  private async docDon(actor: UserActor, dieuKien: ReturnType<typeof and>): Promise<DonBanHang[]> {
    const rows = await this.db
      .select({ d: donHang, ten: khachHang.tenDn, nguon: khachHang.nguonKhach })
      .from(donHang)
      .leftJoin(khachHang, eq(khachHang.id, donHang.khachHangId))
      .where(and(this.donTrongPhamVi(actor), dieuKien));
    return rows.map(({ d, ten, nguon }) => ({
      id: d.id,
      code: d.code,
      khach_hang_id: d.khachHangId,
      ten_khach: ten,
      nguon_khach: nguon,
      nguoi_phu_trach: d.nguoiPhuTrach,
      ngay_dang_ky: d.ngayDangKy,
      ngay_giao: d.ngayGiao,
      trang_thai: d.trangThai,
      tong_tien_hang: so(d.tongTienHang),
      tong_tien: so(d.tongTien),
      tong_gia_nhap: so(d.tongGiaNhap),
      loi_nhuan: so(d.loiNhuan),
      con_lai: so(d.conLai),
    }));
  }

  /** Số liệu của một khoảng; `chiTiet=false` bỏ các danh sách không cần cho kỳ trước. */
  private async tinhKy(
    actor: UserActor,
    tu: string,
    den: string,
    homNay: string,
    chiTiet: boolean,
  ) {
    const donKy = await this.docDon(actor, between(donHang.ngayDangKy, tu, den));
    const phieu = await this.db
      .select({
        don: thanhToan.donHangId,
        loai: thanhToan.loai,
        ngay: thanhToan.ngayTt,
        tien: thanhToan.soTien,
      })
      .from(thanhToan)
      .where(
        and(
          isNull(thanhToan.deletedAt),
          isNotNull(thanhToan.donHangId),
          // Chỉ tiền của khách; hoa hồng NCC trả công ty cũng gắn đơn nhưng là phiếu của đối tác.
          sql`coalesce(${thanhToan.doiTuong}, 'khach_hang') = 'khach_hang'`,
          between(thanhToan.ngayTt, tu, den),
          sql`exists (select 1 from sales.don_hang where sales.don_hang.id = ${thanhToan.donHangId}
            and ${this.donTrongPhamVi(actor)})`,
        ),
      );
    const idDon = donKy.map((d) => d.id);
    const dong =
      chiTiet && idDon.length
        ? await this.db
            .select({ don: chiTietDon.donHangId, ma: chiTietDon.maDv, tien: chiTietDon.thanhTien })
            .from(chiTietDon)
            .where(and(isNull(chiTietDon.deletedAt), inArray(chiTietDon.donHangId, idDon)))
        : [];
    const nhomTheoMa = new Map<string, string | null>();
    const maDv = [...new Set(dong.map((l) => l.ma).filter((m): m is string => !!m))];
    if (maDv.length) {
      const dv = await this.db
        .select({ ma: dichVu.maDv, nhom: dichVu.nhomDv, code: dichVu.code })
        .from(dichVu)
        .where(and(inArray(dichVu.maDv, maDv), isNull(dichVu.deletedAt)))
        .orderBy(asc(dichVu.code));
      for (const r of dv) if (!nhomTheoMa.has(r.ma)) nhomTheoMa.set(r.ma, r.nhom);
    }
    const conNo = chiTiet
      ? await this.docDon(
          actor,
          and(gt(donHang.conLai, '0'), sql`${donHang.trangThai} is distinct from 'huy'`),
        )
      : [];
    const mo = chiTiet
      ? await this.docDon(
          actor,
          and(
            isNotNull(donHang.ngayGiao),
            sql`${donHang.ngayGiao} < ${homNay}::date`,
            sql`${donHang.trangThai} not in ('hoan_thanh', 'huy')`,
          ),
        )
      : [];
    const hetHan = chiTiet
      ? await this.db
          .select({
            don: chiTietDon.donHangId,
            ma: donHang.code,
            khach: donHang.khachHangId,
            tenKh: khachHang.tenDn,
            tenDv: chiTietDon.tenDv,
            han: chiTietDon.ngayHetHan,
          })
          .from(chiTietDon)
          .innerJoin(donHang, eq(donHang.id, chiTietDon.donHangId))
          .leftJoin(khachHang, eq(khachHang.id, donHang.khachHangId))
          .where(
            and(
              isNull(chiTietDon.deletedAt),
              isNotNull(chiTietDon.ngayHetHan),
              lte(chiTietDon.ngayHetHan, cong_ngay(homNay, SO_NGAY_SAP_HET_HAN)),
              sql`${chiTietDon.ngayHetHan} >= ${cong_ngay(homNay, -90)}::date`,
              sql`${donHang.trangThai} is distinct from 'huy'`,
              this.donTrongPhamVi(actor),
            ),
          )
          .orderBy(asc(chiTietDon.ngayHetHan))
          .limit(200)
      : [];
    return tong_hop_ban_hang({
      tu,
      den,
      hom_nay: homNay,
      co_gia_nhap: can(actor, 'GIA_NHAP'),
      don_trong_ky: donKy,
      phieu_trong_ky: phieu.map((p) => ({
        don_hang_id: p.don!,
        loai: p.loai,
        ngay_tt: p.ngay,
        so_tien: so(p.tien),
      })),
      dong_trong_ky: dong.map((l) => ({
        don_hang_id: l.don,
        nhom_dv: l.ma ? (nhomTheoMa.get(l.ma) ?? null) : null,
        thanh_tien: so(l.tien),
      })),
      don_con_no: conNo,
      don_mo: mo,
      dich_vu_het_han: hetHan.map((h) => ({
        don_hang_id: h.don,
        ma_don: h.ma,
        khach_hang_id: h.khach,
        ten_khach: h.tenKh,
        ten_dv: h.tenDv,
        ngay_het_han: h.han!,
      })),
    });
  }

  async tongQuan(actor: UserActor, q: z.infer<typeof SalesOverviewQuery>) {
    chiNhanVien(actor);
    const homNay = ngay_viet_nam();
    const k = khoang_ky(q.ky, homNay, q.tu, q.den);
    const hienTai = await this.tinhKy(actor, k.tu, k.den, homNay, true);
    const truoc = await this.tinhKy(actor, k.truoc_tu, k.truoc_den, homNay, false);
    const goc = (t: TongHopBanHang) => ({
      don_moi: t.don_moi,
      doanh_thu: t.doanh_thu,
      tong_tien: t.tong_tien,
      da_thu: t.da_thu,
    });
    return {
      ...hienTai,
      ky: k.ky,
      truoc_tu: k.truoc_tu,
      truoc_den: k.truoc_den,
      ky_truoc: goc(truoc),
      so_ky_truoc: {
        doanh_thu: phan_tram_so_ky_truoc(hienTai.doanh_thu, truoc.doanh_thu),
        da_thu: phan_tram_so_ky_truoc(hienTai.da_thu, truoc.da_thu),
        don_moi: phan_tram_so_ky_truoc(hienTai.don_moi, truoc.don_moi),
      },
    };
  }
}
