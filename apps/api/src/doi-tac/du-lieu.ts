/**
 * Nạp dòng đơn và phiếu cho công nợ đối tác (`Sales.js:dt_ctx_`) và cơ sở tính hoa hồng (`hh_base_`), dùng chung
 * cho API đối tác, người giới thiệu và chốt hoa hồng. Chỉ đọc; phía gọi kiểm quyền.
 */
import {
  co_so_hoa_hong,
  KHOAN_MUC_HOA_HONG_GT,
  type DongDoiTac,
  type KhoanHoaHong,
  type PhieuDoiTac,
} from '@dnl/domain';
import { and, asc, eq, inArray, isNotNull, isNull, sql } from 'drizzle-orm';
import type { DbOrTx } from '../db/client.js';
import {
  chiTietDon,
  donHang,
  hoaHong,
  hoaHongKhoan,
  khachHang,
  nguoiGioiThieu,
  thanhToan,
} from '../db/schema/index.js';

export const so = (v: string | null | undefined) => Number(v ?? 0);

/** Một dòng đơn chưa hủy gắn đối tác. */
export interface DongDt extends DongDoiTac {
  id: string;
  doi_tac: string;
  don_id: string;
  khach_hang_id: string | null;
  ten_khach: string | null;
  ten_dv: string | null;
  so_luong: number;
  don_gia_nhap: number;
  so_serial: string | null;
  trang_thai_don: string | null;
  ghi_chu: string | null;
  trang_thai_ncc: string | null;
  cach_ban: string | null;
  hhncc_muc: string | null;
  nguoi_phu_trach: string | null;
  ngay_het_han: string | null;
}

/** Dòng theo thứ tự mã dòng. `ma` trống: mọi đối tác. */
export async function dongDoiTac(tx: DbOrTx, ma?: string): Promise<DongDt[]> {
  const rows = await tx
    .select({ l: chiTietDon, d: donHang, tenKh: khachHang.tenDn })
    .from(chiTietDon)
    .innerJoin(donHang, eq(donHang.id, chiTietDon.donHangId))
    .leftJoin(khachHang, eq(khachHang.id, donHang.khachHangId))
    .where(
      and(
        isNull(chiTietDon.deletedAt),
        isNull(donHang.deletedAt),
        sql`${donHang.trangThai} is distinct from 'huy'`,
        ma ? eq(chiTietDon.doiTacCode, ma) : isNotNull(chiTietDon.doiTacCode),
      ),
    )
    .orderBy(sql`length(${chiTietDon.code})`, asc(chiTietDon.code));
  return rows.map(({ l, d, tenKh }) => ({
    id: l.id,
    doi_tac: l.doiTacCode!,
    don: d.code,
    don_id: d.id,
    ngay: d.ngayDangKy,
    khach_hang_id: d.khachHangId,
    ten_khach: tenKh,
    ten_dv: l.tenDv,
    so_luong: so(l.soLuong),
    don_gia_nhap: so(l.donGiaNhap),
    thanh_tien: so(l.thanhTien),
    tien_vat: so(l.tienVat),
    thanh_tien_nhap: so(l.thanhTienNhap),
    so_serial: l.soSerial,
    trang_thai_don: d.trangThai,
    ghi_chu: l.ghiChu,
    trang_thai_ncc: l.trangThaiNcc,
    cach_ban: l.cachBan,
    ncc_thu: l.cachBan === 'gioi_thieu_ncc_thu',
    hhncc: so(l.hhncc),
    hhncc_muc: l.hhnccMuc,
    ncc_da_thu: l.nccDaThu,
    nguoi_phu_trach: d.nguoiPhuTrach,
    ngay_het_han: l.ngayHetHan,
  }));
}

export interface PhieuDt extends PhieuDoiTac {
  id: string;
  code: string;
  doi_tac: string;
  don_id: string | null;
  hinh_thuc: string | null;
  nguoi_thu: string | null;
  link_chung_tu: string | null;
  ghi_chu: string | null;
  /** Khoản mục "Hoa hồng giới thiệu": NCC trả công ty, không phải tiền công ty trả đối tác. */
  la_hoa_hong: boolean;
}

export async function phieuDoiTac(tx: DbOrTx, ma?: string): Promise<PhieuDt[]> {
  const rows = await tx
    .select({ t: thanhToan, don: donHang.code })
    .from(thanhToan)
    .leftJoin(donHang, eq(donHang.id, thanhToan.donHangId))
    .where(
      and(
        isNull(thanhToan.deletedAt),
        eq(thanhToan.doiTuong, 'doi_tac'),
        ma ? eq(thanhToan.maDoiTuong, ma) : isNotNull(thanhToan.maDoiTuong),
      ),
    )
    .orderBy(asc(thanhToan.ngayTt), sql`length(${thanhToan.code})`, asc(thanhToan.code));
  return rows.map(({ t, don }) => ({
    id: t.id,
    code: t.code,
    doi_tac: t.maDoiTuong!,
    loai: t.loai,
    so_tien: so(t.soTien),
    ngay: t.ngayTt,
    don,
    don_id: t.donHangId,
    hinh_thuc: t.hinhThuc,
    nguoi_thu: t.nguoiThu,
    link_chung_tu: t.linkChungTu,
    ghi_chu: t.ghiChu,
    la_hoa_hong: t.khoanMuc === KHOAN_MUC_HOA_HONG_GT,
  }));
}

/** `hh_base_`: khoản thu, chi của mọi đơn có người giới thiệu, kèm bảng đã chốt. */
export async function khoanHoaHong(
  tx: DbOrTx,
  p: { tu?: string | null; den?: string | null; ngt?: string } = {},
): Promise<KhoanHoaHong[]> {
  const rows = await tx
    .select({ t: thanhToan, d: donHang })
    .from(thanhToan)
    .innerJoin(donHang, eq(donHang.id, thanhToan.donHangId))
    .where(
      and(
        isNull(thanhToan.deletedAt),
        isNull(donHang.deletedAt),
        p.ngt ? eq(donHang.ngtCode, p.ngt) : sql`coalesce(${donHang.ngtCode}, '') <> ''`,
      ),
    )
    .orderBy(sql`length(${thanhToan.code})`, asc(thanhToan.code));
  const daChot = await tx
    .select({ phieu: hoaHongKhoan.phieuCode, ma: hoaHong.code })
    .from(hoaHongKhoan)
    .innerJoin(hoaHong, eq(hoaHong.id, hoaHongKhoan.hoaHongId));
  return co_so_hoa_hong({
    phieu: rows.map(({ t, d }) => ({
      ma: t.code,
      ngay: t.ngayTt,
      loai: t.loai,
      so_tien: so(t.soTien),
      doi_tuong: t.doiTuong,
      khoan_muc: t.khoanMuc,
      don: d.code,
    })),
    don: new Map(
      rows.map(({ d }) => [
        d.code,
        {
          ngt_code: d.ngtCode!,
          khach: d.khachHangId,
          tong_tien: so(d.tongTien),
          tong_tien_hang: so(d.tongTienHang),
          ty_le_hh: so(d.tyLeHh),
          hoa_hong_ncc: so(d.hoaHongNcc),
          hhngt_gt: so(d.hhngtGt),
        },
      ]),
    ),
    da_chot: new Map(daChot.map((r) => [r.phieu, r.ma])),
    tu: p.tu,
    den: p.den,
  });
}

/** Người giới thiệu theo mã, kể cả đã xóa (bảng cũ vẫn giữ mã). */
export async function tenNguoiGioiThieu(tx: DbOrTx, ma: readonly string[]) {
  const ds = [...new Set(ma)];
  const rows = ds.length
    ? await tx
        .select({ code: nguoiGioiThieu.code, ten: nguoiGioiThieu.hoTen })
        .from(nguoiGioiThieu)
        .where(inArray(nguoiGioiThieu.code, ds))
    : [];
  const m = new Map(rows.map((r) => [r.code, r.ten]));
  return (code: string) => m.get(code) ?? null;
}
