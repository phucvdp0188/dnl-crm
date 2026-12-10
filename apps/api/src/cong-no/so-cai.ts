/**
 * Nạp dữ liệu cho sổ chi tiết, số liệu đối chiếu và khoản quá hạn (`@dnl/domain` `doi-chieu.ts`,
 * `nhac-no.ts`, `rui-ro-no.ts`). Chỉ đọc; phía gọi giữ transaction và kiểm phạm vi.
 */
import {
  ngay_viet_nam,
  so_chi_tiet,
  type CongNoQuaHan,
  type CongNoSo,
  type DonHangQuaHan,
  type DonHangSo,
  type DongSo,
  type HenTraDaGhi,
  type PhieuThanhToanSo,
  type TrangThaiCongNo,
} from '@dnl/domain';
import { and, eq, inArray, isNotNull, isNull, sql, type SQL } from 'drizzle-orm';
import { danhMucDichVu } from '../common/chung.js';
import type { DbOrTx } from '../db/client.js';
import { congNo, donHang, nhacNo, phanBoThanhToan, thanhToan } from '../db/schema/index.js';

const so = (v: string | null | undefined) => Number(v ?? 0);

/** Sổ chi tiết của một khách: mọi dòng công nợ (cả lưu trữ, Q10), phiếu thu chi, đơn hàng. */
export async function dungSoCai(tx: DbOrTx, khachId: string, homNay: string): Promise<DongSo[]> {
  const cn = await tx
    .select()
    .from(congNo)
    .where(and(eq(congNo.khachHangId, khachId), isNull(congNo.deletedAt)))
    .orderBy(sql`length(${congNo.code})`, congNo.code);
  const dv = await danhMucDichVu(
    tx,
    cn.map((c) => c.maDv ?? ''),
  );
  const don = await tx
    .select()
    .from(donHang)
    .where(and(eq(donHang.khachHangId, khachId), isNull(donHang.deletedAt)))
    .orderBy(sql`length(${donHang.code})`, donHang.code);
  const maDon = new Map(don.map((d) => [d.id, d.code]));
  const phieu = await tx
    .select()
    .from(thanhToan)
    .where(and(eq(thanhToan.khachHangId, khachId), isNull(thanhToan.deletedAt)))
    .orderBy(thanhToan.ngayTt, sql`length(${thanhToan.code})`, thanhToan.code);
  const pb = phieu.length
    ? await tx
        .select()
        .from(phanBoThanhToan)
        .where(
          inArray(
            phanBoThanhToan.thanhToanId,
            phieu.map((p) => p.id),
          ),
        )
        .orderBy(phanBoThanhToan.thanhToanId, phanBoThanhToan.stt)
    : [];

  const congNoSo: CongNoSo[] = cn.map((c) => ({
    id: c.id,
    ma: c.code,
    nguon: c.nguon as CongNoSo['nguon'],
    ky: c.ky,
    tong_tien: so(c.tongTien),
    da_thu: so(c.daThu),
    giam_tru: so(c.giamTru),
    loai_giam_tru: c.loaiGiamTru as CongNoSo['loai_giam_tru'],
    han_tt: c.hanTt,
    trang_thai: c.trangThai as TrangThaiCongNo,
    ten_dv: c.maDv ? (dv.get(c.maDv)?.ten ?? c.maDv) : null,
    dien_giai: c.dienGiai,
    so_hd_xuat: c.soHdXuat,
  }));
  const phieuSo: PhieuThanhToanSo[] = phieu.map((p) => ({
    ma: p.code,
    ngay: p.ngayTt ?? homNay,
    loai: p.loai as 'thu' | 'chi',
    so_tien: so(p.soTien),
    hinh_thuc: p.hinhThuc,
    doi_tuong: p.doiTuong,
    don_hang_id: p.donHangId ? (maDon.get(p.donHangId) ?? null) : null,
    phan_bo: pb
      .filter((x) => x.thanhToanId === p.id)
      .map((x) => ({ cong_no_ma: x.congNoCode, so_tien: so(x.soTien) })),
  }));
  const donSo: DonHangSo[] = don.map((d) => ({
    ma: d.code,
    ngay: d.ngayDangKy ?? ngay_viet_nam(d.createdAt),
    tong_tien: so(d.tongTien),
    da_thu: so(d.daThu),
    da_huy: d.trangThai === 'huy',
  }));
  return so_chi_tiet({ cong_no: congNoSo, phieu: phieuSo, don_hang: donSo, hom_nay: homNay });
}

/**
 * Công nợ và đơn hàng còn nợ để tìm khoản quá hạn. `khachCond` (điều kiện SQL viết bằng tên đầy đủ `crm.khach_hang.*`)
 * giới hạn khách; null = mọi khách (job). Dòng lưu trữ không còn nợ nên không cần loại riêng.
 */
export async function docKhoanNo(
  tx: DbOrTx,
  khachCond: SQL | null,
  /** false: bỏ đơn hàng (rủi ro nợ chỉ xét công nợ phí). */
  gomDon = true,
): Promise<{ cong_no: CongNoQuaHan[]; don_hang: DonHangQuaHan[] }> {
  const khachOk = khachCond
    ? sql`${congNo.khachHangId} in (select crm.khach_hang.id from crm.khach_hang
        where crm.khach_hang.deleted_at is null and ${khachCond})`
    : undefined;
  const cn = await tx
    .select()
    .from(congNo)
    .where(and(isNull(congNo.deletedAt), sql`${congNo.conLai} > 0`, khachOk));
  const dv = await danhMucDichVu(
    tx,
    cn.map((c) => c.maDv ?? ''),
  );
  const khachOkDon = khachCond
    ? sql`${donHang.khachHangId} in (select crm.khach_hang.id from crm.khach_hang
        where crm.khach_hang.deleted_at is null and ${khachCond})`
    : undefined;
  const don = !gomDon
    ? []
    : await tx
        .select()
        .from(donHang)
        .where(
          and(
            isNull(donHang.deletedAt),
            isNotNull(donHang.khachHangId),
            sql`${donHang.conLai} > 0`,
            sql`coalesce(${donHang.trangThai}, '') <> 'huy'`,
            khachOkDon,
          ),
        );
  return {
    cong_no: cn.map((c) => ({
      id: c.id,
      ma: c.code,
      khach_hang_id: c.khachHangId,
      ky: c.ky,
      con_lai: so(c.conLai),
      han_tt: c.hanTt,
      han_gia_han: c.hanGiaHan,
      trang_thai: c.trangThai as TrangThaiCongNo,
      ten_dv: c.maDv ? (dv.get(c.maDv)?.ten ?? c.maDv) : null,
    })),
    don_hang: don.map((d) => ({
      id: d.id,
      ma: d.code,
      khach_hang_id: d.khachHangId!,
      ngay_giao: d.ngayGiao,
      ngay_dang_ky: d.ngayDangKy,
      con_lai: so(d.conLai),
      da_huy: false,
    })),
  };
}

/** Hẹn trả đã ghi trong nhật ký nhắc nợ (để đếm lỡ hẹn của rủi ro). */
export async function docHenTra(tx: DbOrTx, khachId: string | null = null): Promise<HenTraDaGhi[]> {
  const rows = await tx
    .select({ khach_hang_id: nhacNo.khachHangId, hen_tra: nhacNo.henTra })
    .from(nhacNo)
    .where(
      and(
        isNull(nhacNo.deletedAt),
        isNotNull(nhacNo.henTra),
        khachId ? eq(nhacNo.khachHangId, khachId) : undefined,
      ),
    );
  return rows;
}
