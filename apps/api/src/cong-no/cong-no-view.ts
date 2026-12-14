/** Dòng `fin.cong_no` → response API (`CongNo` trong openapi.yaml). */
import { han_hieu_luc, tuoi_no, type ChiTietPhi } from '@dnl/domain';
import { sql, type SQL } from 'drizzle-orm';
import type { congNo } from '../db/schema/index.js';

export type CongNoRow = typeof congNo.$inferSelect;

const so = (v: string | null) => (v === null ? null : Number(v));

export interface ThongTinKhach {
  ma_khach_hang: string | null;
  ten_khach_hang: string | null;
}

export function raCongNo(r: CongNoRow, kh: ThongTinKhach, homNay: string) {
  const conLai = Number(r.conLai ?? 0);
  const tuoi = tuoi_no({ con_lai: conLai, han_tt: r.hanTt, hom_nay: homNay });
  return {
    id: r.id,
    code: r.code,
    version: r.version,
    khach_hang_id: r.khachHangId,
    ma_khach_hang: kh.ma_khach_hang,
    ten_khach_hang: kh.ten_khach_hang,
    nguon: r.nguon,
    kh_dich_vu_id: r.khDichVuId,
    ma_dv: r.maDv,
    ky: r.ky,
    loai_ky: r.loaiKy,
    ngay_dau_ky: r.ngayDauKy,
    so_luong_hd: r.soLuongHd,
    don_gia: Number(r.donGia),
    phu_thu: Number(r.phuThu),
    giam_gia: Number(r.giamGia),
    so_tien: Number(r.soTien),
    thue_vat: r.thueVat,
    tien_vat: Number(r.tienVat),
    tong_tien: Number(r.tongTien),
    da_thu_khi_lap: Number(r.daThuKhiLap),
    da_thu: Number(r.daThu),
    giam_tru: Number(r.giamTru),
    loai_giam_tru: r.loaiGiamTru,
    ly_do_giam_tru: r.lyDoGiamTru,
    giam_tru_boi: r.giamTruBoi,
    giam_tru_luc: r.giamTruLuc ? r.giamTruLuc.toISOString() : null,
    con_lai: conLai,
    han_tt: r.hanTt,
    han_gia_han: r.hanGiaHan,
    han_hieu_luc: han_hieu_luc({ han_tt: r.hanTt, han_gia_han: r.hanGiaHan }) || null,
    gia_han_lan: r.giaHanLan,
    trang_thai: r.trangThai,
    so_ngay_qua_han: tuoi.so_ngay_qua_han,
    tuoi_no: tuoi.tuoi_no,
    quy_thu: r.quyThu,
    dien_giai: r.dienGiai,
    luu_tru: r.luuTru,
    created_at: r.createdAt.toISOString(),
    updated_at: r.updatedAt.toISOString(),
  };
}

export type CongNoApi = ReturnType<typeof raCongNo>;

/** Phần tiền của dòng, dùng để so cũ/mới khi xem trước tính lại. */
export function soTienDong(r: CongNoRow) {
  return {
    so_luong_hd: r.soLuongHd,
    don_gia: Number(r.donGia),
    phu_thu: Number(r.phuThu),
    giam_gia: Number(r.giamGia),
    so_tien: Number(r.soTien),
    thue_vat: r.thueVat,
    tien_vat: Number(r.tienVat),
    tong_tien: Number(r.tongTien),
    con_lai: so(r.conLai) ?? 0,
    trang_thai: r.trangThai,
    han_tt: r.hanTt,
    quy_thu: r.quyThu,
  };
}

/**
 * Điều kiện SQL cho bộ lọc tuổi nợ, cùng quy tắc với `tuoi_no` (`Billing.js:debt_view_`):
 * chỉ dòng còn nợ có hạn mới tính trễ; trễ ≤ 0 là trong hạn.
 */
export function tuoiNoSql(tuoi: string, homNay: string): SQL {
  const tre = sql`(case when fin.cong_no.con_lai > 0 and fin.cong_no.han_tt is not null
    then ${homNay}::date - fin.cong_no.han_tt else 0 end)`;
  switch (tuoi) {
    case '1_30_ngay':
      return sql`${tre} between 1 and 30`;
    case '31_60_ngay':
      return sql`${tre} between 31 and 60`;
    case 'tren_60_ngay':
      return sql`${tre} > 60`;
    default:
      return sql`${tre} <= 0`;
  }
}

const NHAN_KY = (ky: string) => {
  const q = /^(\d{4})-Q([1-4])$/.exec(ky);
  if (q) return `quý ${q[2]}/${q[1]}`;
  const m = /^(\d{4})-(\d{2})$/.exec(ky);
  if (m) return `tháng ${m[2]}/${m[1]}`;
  return `năm ${ky}`;
};

/** Diễn giải hiển thị (hệ cũ ghép trong `DienGiai`): tên dịch vụ, kỳ, ghi chú chờ số liệu. */
export function dienGiai(tenDv: string, ky: string, chiTiet: ChiTietPhi, quyThu: string | null) {
  let s = `${tenDv || 'Phí dịch vụ'} ${NHAN_KY(ky)}`;
  if (chiTiet.kieu === 'bac_thang' && chiTiet.bac.length === 1) {
    s += ` (${chiTiet.bac[0]!.so_hd} hóa đơn)`;
  }
  // Kỳ năm: nhập đủ hóa đơn cũng không tính được (`Billing.js:calcFee_`), đừng ghi "chờ số liệu".
  if (chiTiet.kieu === 'cho_so_lieu_ky_khong_ho_tro') {
    s += ' – không tính được: bậc thang chỉ tính theo tháng / quý';
  } else if (chiTiet.kieu.startsWith('cho_so_lieu')) s += ' – chờ số liệu hóa đơn';
  if (chiTiet.kieu === 'chua_cai_bac_thang') s += ' – chưa cài bậc thang';
  if (quyThu) s += ` · Thu theo ${NHAN_KY(quyThu)}`;
  return s;
}
