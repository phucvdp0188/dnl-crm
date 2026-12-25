/**
 * Đơn hàng và thu tiền, viết lại `Sales.js:don_save_` (tính dòng), `don_calc_`, `don_ttStatus_`,
 * `don_daThu_`, `don_pay_`, `don_refund_`, `sale_end_`, `gt_amount_`.
 * Mã trạng thái theo `ENUM_NGHIEP_VU.TT_DON`, `TT_TT_DON`, `TT_HHNCC`.
 */
import { lam_tron_tien, ti_le_vat } from './bao-gia.js';
import { hoa_hong_ngt_phan_ncc } from './hoa-hong.js';
import { cong_ngay } from './ky.js';
import { cong_thang } from './lich-lam-viec.js';
import { LoiNghiepVu } from './loi.js';

export type TrangThaiDon = 'moi' | 'dang_xu_ly' | 'cho_ho_so' | 'da_giao' | 'hoan_thanh' | 'huy';

/** `Sales.js:DON_DONG`. */
export const don_da_dong = (tt: string | null) => tt === 'hoan_thanh' || tt === 'huy';

/** Khoản mục phiếu thu hoa hồng NCC trả công ty (`Sales.js:GT_KM`). */
export const KHOAN_MUC_HOA_HONG_GT = 'Hoa hồng giới thiệu';

/**
 * `gt_amount_`: "10%" của `co_so`, hoặc số tiền ("150.000", "150000đ"); trống là 0;
 * sai định dạng trả null.
 */
export function so_tien_hoa_hong(muc: string | null | undefined, co_so: number): number | null {
  const t = (muc ?? '').replace(/\s/g, '');
  if (!t) return 0;
  const pt = /^(\d+(?:[.,]\d+)?)%$/.exec(t);
  if (pt) return lam_tron_tien((co_so * Number(pt[1]!.replace(',', '.'))) / 100);
  const n = t.replace(/[.,](?=\d{3}(\D|$))/g, '').replace(/đ$/i, '');
  return /^\d+$/.test(n) ? Number(n) : null;
}

/** `sale_end_`: bắt đầu + n tháng − 1 ngày; không có thời hạn thì null. */
export function ngay_het_han(bat_dau: string | null, thoi_han_thang: number | null): string | null {
  if (!bat_dau || !thoi_han_thang || thoi_han_thang <= 0) return null;
  return cong_ngay(cong_thang(bat_dau, thoi_han_thang), -1);
}

export interface DongDonNhap {
  so_luong: number | null;
  don_gia: number;
  don_gia_nhap: number;
  thue_vat: string | null;
  ncc_thu: boolean;
  hhncc_muc: string | null;
}

export interface DongDonTinh {
  so_luong: number;
  thanh_tien: number;
  tien_vat: number;
  don_gia_nhap: number;
  thanh_tien_nhap: number;
  /** Chỉ dòng NCC thu trực tiếp. */
  hhncc: number | null;
}

/**
 * Mức hoa hồng NCC của dòng "NCC thu trực tiếp" (`Sales.js:don_save_`): nhập tay → mức đang giữ của dòng
 * (người gọi chỉ đưa khi cùng dịch vụ, cùng nhà cung cấp) → dịch vụ → đối tác. Chuỗi rỗng tính là trống.
 */
export function muc_hoa_hong_ncc(p: {
  nhap?: string | null | undefined;
  giu?: string | null | undefined;
  dich_vu?: string | null | undefined;
  doi_tac?: string | null | undefined;
}): string | null {
  return p.nhap?.trim() || p.giu || p.dich_vu || p.doi_tac || null;
}

/** Phần tính tiền một dòng của `don_save_`. Dòng NCC thu trực tiếp không có giá nhập. */
export function tinh_dong_don(d: DongDonNhap): DongDonTinh {
  const so_luong = d.so_luong && d.so_luong > 0 ? d.so_luong : 1;
  const thanh_tien = lam_tron_tien(so_luong * (d.don_gia || 0));
  const tien_vat = lam_tron_tien((thanh_tien * ti_le_vat(d.thue_vat)) / 100);
  if (d.ncc_thu) {
    const hhncc = so_tien_hoa_hong(d.hhncc_muc, thanh_tien);
    if (hhncc === null) {
      throw new LoiNghiepVu(
        'hoa_hong_ncc_sai',
        'Hoa hồng NCC ghi dạng 10% hoặc số tiền (ví dụ 150000).',
      );
    }
    return { so_luong, thanh_tien, tien_vat, don_gia_nhap: 0, thanh_tien_nhap: 0, hhncc };
  }
  const gia_nhap = d.don_gia_nhap || 0;
  return {
    so_luong,
    thanh_tien,
    tien_vat,
    don_gia_nhap: gia_nhap,
    thanh_tien_nhap: lam_tron_tien(so_luong * gia_nhap),
    hhncc: null,
  };
}

/** `don_ttStatus_`. */
export function trang_thai_thanh_toan(tong: number, da_thu: number): string {
  if (da_thu <= 0) return tong > 0 ? 'chua_thanh_toan' : 'da_thanh_toan';
  return da_thu >= tong ? 'da_thanh_toan' : 'thanh_toan_mot_phan';
}

export interface PhieuDon {
  loai: string | null;
  so_tien: number;
  khoan_muc?: string | null;
}

/** `don_daThu_`: thu cộng, chi (hoàn tiền) trừ. Người gọi chỉ đưa phiếu của khách hàng. */
export function da_thu(phieu: readonly PhieuDon[]): number {
  return phieu.reduce((a, p) => a + (p.loai === 'chi' ? -1 : 1) * (p.so_tien || 0), 0);
}

export interface DongDonDaLuu {
  ncc_thu: boolean;
  thanh_tien: number;
  tien_vat: number;
  thanh_tien_nhap: number;
  hhncc: number;
  /** Ngày NCC xác nhận khách đã trả (`NCCDaThu`). */
  ncc_da_thu: boolean;
}

export interface TongDon {
  tong_tien_hang: number;
  tien_vat: number;
  tong_tien: number;
  tong_gia_nhap: number;
  hoa_hong: number;
  loi_nhuan: number;
  da_thu: number;
  con_lai: number;
  trang_thai_tt: string;
  gia_tri_gt: number;
  hoa_hong_ncc: number;
  hhncc_da_xn: number;
  hhncc_da_nhan: number;
  tt_hoa_hong_ncc: string | null;
  hhngt_gt: number;
}

/** `don_calc_`. */
export function tinh_don(p: {
  trang_thai: string | null;
  co_nguoi_gioi_thieu: boolean;
  ty_le_hh: number;
  /** `hhngt_gt` đang lưu, chỉ dùng khi đã sửa tay (`HHNGT_GT_Tay`). */
  hhngt_gt: number;
  hhngt_gt_tay: boolean;
  /** Cách tính riêng của người giới thiệu cho phần NCC (`HHGT_Kieu`, `HHGT_Muc`). */
  hhgt_kieu: string | null;
  hhgt_muc: number | null;
  dong: readonly DongDonDaLuu[];
  da_thu: number;
  /** Hoa hồng NCC công ty đã nhận (`gt_nhan_`). */
  hh_da_nhan: number;
}): TongDon {
  let hang = 0;
  let vat = 0;
  let nhap = 0;
  let gt = 0;
  let gtHang = 0;
  let hhNcc = 0;
  let hhXn = 0;
  for (const l of p.dong) {
    if (l.ncc_thu) {
      gt += l.thanh_tien + l.tien_vat;
      gtHang += l.thanh_tien;
      hhNcc += l.hhncc;
      if (l.ncc_da_thu) hhXn += l.hhncc;
    } else {
      hang += l.thanh_tien;
      vat += l.tien_vat;
      nhap += l.thanh_tien_nhap;
    }
  }
  const huy = p.trang_thai === 'huy';
  const tong = hang + vat;
  const tinh_hh = p.co_nguoi_gioi_thieu && !huy;
  const hh = tinh_hh ? lam_tron_tien((hang * (p.ty_le_hh || 0)) / 100) : 0;
  const hhGt = !(tinh_hh && hhNcc > 0)
    ? 0
    : p.hhngt_gt_tay
      ? p.hhngt_gt || 0
      : hoa_hong_ngt_phan_ncc({
          kieu: p.hhgt_kieu,
          muc: p.hhgt_muc,
          ty_le_don: p.ty_le_hh,
          hoa_hong_ncc: hhNcc,
          gia_tri_hang: gtHang,
        });
  if (huy) {
    hhNcc = 0;
    hhXn = 0;
  }
  const tt_hoa_hong_ncc = !hhNcc
    ? null
    : p.hh_da_nhan >= hhNcc
      ? 'da_nhan_du'
      : hhXn > p.hh_da_nhan
        ? p.hh_da_nhan > 0
          ? 'nhan_mot_phan'
          : 'cho_nhan_hoa_hong'
        : 'cho_ncc_xac_nhan';
  return {
    tong_tien_hang: hang,
    tien_vat: vat,
    tong_tien: tong,
    tong_gia_nhap: nhap,
    hoa_hong: hh + hhGt,
    loi_nhuan: huy ? 0 : hang - nhap - hh + hhNcc - hhGt,
    da_thu: p.da_thu,
    con_lai: huy ? 0 : tong - p.da_thu,
    trang_thai_tt:
      !tong && gt > 0 && p.da_thu <= 0
        ? 'ncc_thu_truc_tiep'
        : trang_thai_thanh_toan(tong, p.da_thu),
    gia_tri_gt: gt,
    hoa_hong_ncc: hhNcc,
    hhncc_da_xn: hhXn,
    hhncc_da_nhan: p.hh_da_nhan,
    tt_hoa_hong_ncc,
    hhngt_gt: hhGt,
  };
}

// ── Đổi trạng thái ───────────────────────────────────────────────────

/**
 * `don_save_`: hệ cũ không có bảng chuyển trạng thái, giữ nguyên. Hủy khi đã thu tiền thì phải
 * hoàn tiền trước; mở lại đơn đã hủy cần quyền GIA_NHAP.
 */
export function kiem_doi_trang_thai_don(p: {
  hien_tai: string | null;
  moi: string;
  da_thu: number;
  mo_lai_duoc: boolean;
}): void {
  if (p.moi === 'huy' && p.hien_tai !== 'huy' && p.da_thu > 0) {
    throw new LoiNghiepVu(
      'don_da_thu_tien',
      `Đơn đã thu ${p.da_thu.toLocaleString('vi-VN')} đ. Hoàn tiền cho khách trước khi hủy.`,
    );
  }
  if (p.hien_tai === 'huy' && p.moi !== 'huy' && !p.mo_lai_duoc) {
    throw new LoiNghiepVu('don_da_huy', 'Đơn đã hủy. Chỉ quản lý mở lại được.');
  }
}

// ── Thu, hoàn tiền ────────────────────────────────────────────────────

function kiem_ngay(ngay: string, hom_nay: string): void {
  if (ngay > hom_nay) {
    throw new LoiNghiepVu('ngay_tuong_lai', `Ngày ${ngay} không hợp lệ (không được sau hôm nay).`);
  }
}

/** `don_pay_` cho một đơn: không gửi số tiền thì thu hết phần còn lại. */
export function so_tien_thu(p: {
  trang_thai: string | null;
  con_lai: number;
  so_tien?: number | null;
  ngay: string;
  hom_nay: string;
}): number {
  if (p.trang_thai === 'huy') throw new LoiNghiepVu('don_da_huy', 'Đơn đã hủy, không thu tiền.');
  const con = Math.max(0, p.con_lai);
  if (con <= 0) throw new LoiNghiepVu('don_da_thu_du', 'Đơn đã thu đủ.');
  const tien = p.so_tien == null ? con : lam_tron_tien(p.so_tien);
  if (tien <= 0) throw new LoiNghiepVu('so_tien_khong_hop_le', 'Số tiền phải lớn hơn 0.');
  if (tien > con) {
    throw new LoiNghiepVu(
      'vuot_so_con_lai',
      `Số tiền thu vượt số còn phải thu (${con.toLocaleString('vi-VN')} đ).`,
    );
  }
  kiem_ngay(p.ngay, p.hom_nay);
  return tien;
}

/** `don_refund_`: 0 < số tiền ≤ đã thu. Hệ cũ không kiểm ngày; ở đây không nhận ngày tương lai. */
export function so_tien_hoan(p: {
  da_thu: number;
  so_tien: number;
  ngay: string;
  hom_nay: string;
}): number {
  const tien = lam_tron_tien(p.so_tien);
  if (tien <= 0 || tien > p.da_thu) {
    throw new LoiNghiepVu(
      'so_tien_hoan_khong_hop_le',
      `Số tiền hoàn phải lớn hơn 0 và không vượt số đã thu (${Math.max(0, p.da_thu).toLocaleString('vi-VN')} đ).`,
    );
  }
  kiem_ngay(p.ngay, p.hom_nay);
  return tien;
}
