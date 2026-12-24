/** Quy tắc thuần của màn đối tác, người giới thiệu, hoa hồng: chuyển ô nhập ↔ thân yêu cầu. */
import { hoacNull, phanTichTien } from '../../lib/dinh-dang';
import type { S } from '../../lib/kieu';
import { thayDoi } from '../../lib/thay-doi';

/** Số tiền có dấu (nợ đầu kỳ, điều chỉnh hoa hồng có thể âm). Rỗng → `null`; sai → `undefined`. */
export function docTienCoDau(s: string): number | null | undefined {
  const t = s.trim();
  const am = t.startsWith('-') || t.startsWith('−');
  const r = phanTichTien(am ? t.slice(1) : t);
  if (r.loi) return undefined;
  if (r.gia_tri === null) return am ? undefined : null;
  return am ? -r.gia_tri : r.gia_tri;
}

/** Tỷ lệ 0–100, tối đa hai chữ số thập phân, dấu phẩy hoặc chấm. Rỗng → `null`; sai → `undefined`. */
export function docTyLe(s: string): number | null | undefined {
  const t = s.trim();
  if (!t) return null;
  if (!/^\d{1,3}([.,]\d{1,2})?$/.test(t)) return undefined;
  const v = Number(t.replace(',', '.'));
  return v <= 100 ? v : undefined;
}

const chuoi = (v: number | null | undefined) => (v === null || v === undefined ? '' : String(v));
const boRong = <T extends object>(o: T): T =>
  Object.fromEntries(Object.entries(o).filter(([, x]) => x !== null && x !== undefined)) as T;

// ── Đối tác ─────────────────────────────────────────────────────────────────

export function tuDoiTac(d?: S['Partner']) {
  return {
    ten_dt: d?.ten_dt ?? '',
    mst: d?.mst ?? '',
    dia_chi: d?.dia_chi ?? '',
    nguoi_dai_dien: d?.nguoi_dai_dien ?? '',
    sdt: d?.sdt ?? '',
    email: d?.email ?? '',
    ngan_hang: d?.ngan_hang ?? '',
    so_tk: d?.so_tk ?? '',
    chu_tk: d?.chu_tk ?? '',
    cong_no_dau_ky: chuoi(d?.cong_no_dau_ky),
    ngay_dau_ky: d?.ngay_dau_ky ?? '',
    hh_gioi_thieu: d?.hh_gioi_thieu ?? '',
    trang_thai: d ? (d.trang_thai ?? '') : 'dang_hop_tac',
    ghi_chu: d?.ghi_chu ?? '',
  };
}
export type NhapDoiTac = ReturnType<typeof tuDoiTac>;

export function kiemDoiTac(v: NhapDoiTac): string | null {
  if (!v.ten_dt.trim()) return 'Nhập tên đối tác.';
  if (docTienCoDau(v.cong_no_dau_ky) === undefined) {
    return 'Công nợ đầu kỳ phải là số nguyên (VND), ví dụ 1.200.000.';
  }
  return null;
}

function thanhDoiTac(v: NhapDoiTac): S['PartnerWrite'] {
  const { cong_no_dau_ky, ...chu } = v;
  return {
    ...(Object.fromEntries(
      Object.entries(chu).map(([k, x]) => [k, hoacNull(x)]),
    ) as S['PartnerWrite']),
    cong_no_dau_ky: docTienCoDau(cong_no_dau_ky) ?? 0,
  };
}

export const bodyTaoDoiTac = (v: NhapDoiTac): S['PartnerWrite'] => boRong(thanhDoiTac(v));
export const bodySuaDoiTac = (v: NhapDoiTac, goc: NhapDoiTac): S['PartnerWrite'] =>
  thayDoi(thanhDoiTac(v), thanhDoiTac(goc));

// ── Người giới thiệu ────────────────────────────────────────────────────────

export function tuNguoiGt(n?: S['Referrer']) {
  return {
    ho_ten: n?.ho_ten ?? '',
    sdt: n?.sdt ?? '',
    email: n?.email ?? '',
    quan_he: n?.quan_he ?? '',
    ty_le_hh: chuoi(n?.ty_le_hh),
    ngan_hang: n?.ngan_hang ?? '',
    so_tk: n?.so_tk ?? '',
    chu_tk: n?.chu_tk ?? '',
    trang_thai: n ? (n.trang_thai ?? '') : 'dang_hop_tac',
    hhgt_kieu: n?.hhgt_kieu ?? '',
    hhgt_muc: chuoi(n?.hhgt_muc),
    ghi_chu: n?.ghi_chu ?? '',
  };
}
export type NhapNguoiGt = ReturnType<typeof tuNguoiGt>;

/** `khong_tinh` và "theo tỷ lệ đơn" (để trống) không cần mức. */
export const canMuc = (kieu: string) => kieu !== '' && kieu !== 'khong_tinh';
/** Mức là tiền (mỗi đơn) hay tỷ lệ %. */
export const mucLaTien = (kieu: string) => kieu === 'so_tien_moi_don';

function docMuc(v: NhapNguoiGt): number | null | undefined {
  if (!canMuc(v.hhgt_kieu)) return null;
  if (!mucLaTien(v.hhgt_kieu)) return docTyLe(v.hhgt_muc);
  const r = phanTichTien(v.hhgt_muc);
  return r.loi ? undefined : r.gia_tri;
}

export function kiemNguoiGt(v: NhapNguoiGt): string | null {
  if (!v.ho_ten.trim()) return 'Nhập họ tên người giới thiệu.';
  if (docTyLe(v.ty_le_hh) === undefined) return 'Tỷ lệ hoa hồng từ 0 đến 100.';
  const muc = docMuc(v);
  if (muc === undefined || (canMuc(v.hhgt_kieu) && muc === null)) {
    return mucLaTien(v.hhgt_kieu)
      ? 'Nhập số tiền mỗi đơn (VND).'
      : 'Nhập tỷ lệ cho cách tính NCC thu trực tiếp (0–100).';
  }
  return null;
}

function thanhNguoiGt(v: NhapNguoiGt): S['ReferrerWrite'] {
  const { ty_le_hh, ...chu } = v;
  return {
    ...(Object.fromEntries(
      Object.entries(chu).map(([k, x]) => [k, hoacNull(x)]),
    ) as S['ReferrerWrite']),
    ty_le_hh: docTyLe(ty_le_hh) ?? null,
    hhgt_muc: docMuc(v) ?? null,
  };
}

export const bodyTaoNguoiGt = (v: NhapNguoiGt, themLienHe: boolean): S['ReferrerWrite'] => ({
  ...boRong(thanhNguoiGt(v)),
  them_lien_he: themLienHe,
});
export const bodySuaNguoiGt = (v: NhapNguoiGt, goc: NhapNguoiGt): S['ReferrerWrite'] =>
  thayDoi(thanhNguoiGt(v), thanhNguoiGt(goc));

// ── Phiếu với đối tác ───────────────────────────────────────────────────────

export interface NhapPhieu {
  so_tien: string;
  ngay: string;
  hinh_thuc: string;
  ghi_chu: string;
}

export function kiemPhieu(v: NhapPhieu, homNay: string): string | null {
  const r = phanTichTien(v.so_tien);
  if (r.loi || !r.gia_tri) return 'Nhập số tiền lớn hơn 0 (VND).';
  if (v.ngay && v.ngay > homNay) return 'Ngày phiếu ở tương lai.';
  return null;
}

/** Phần chung của phiếu; chỉ gọi sau khi `kiemPhieu` trả `null`. */
export function thanhPhieu(v: NhapPhieu) {
  const r = phanTichTien(v.so_tien);
  return {
    so_tien: r.loi ? 0 : (r.gia_tri ?? 0),
    ...(v.ngay ? { ngay: v.ngay } : {}),
    hinh_thuc: v.hinh_thuc as S['PartnerPayCreate']['hinh_thuc'],
    ...(v.ghi_chu.trim() ? { ghi_chu: v.ghi_chu.trim() } : {}),
  };
}

// ── Chốt kỳ ─────────────────────────────────────────────────────────────────

export interface NhapChot {
  tu_ngay: string;
  den_ngay: string;
  ngt_code: string;
  dieu_chinh: string;
  ghi_chu: string;
}

export function kiemChot(v: NhapChot): string | null {
  if (!v.den_ngay) return 'Chọn "Đến ngày".';
  if (v.tu_ngay && v.tu_ngay > v.den_ngay) return 'Từ ngày phải trước đến ngày.';
  if (v.ngt_code && docTienCoDau(v.dieu_chinh) === undefined) {
    return 'Số điều chỉnh phải là số nguyên (VND), có thể âm.';
  }
  return null;
}

/** Điều chỉnh chỉ gửi khi chốt riêng một người (API bỏ qua khi chốt chung). */
export function thanhChot(v: NhapChot): S['CommissionClose'] {
  const dc = v.ngt_code ? docTienCoDau(v.dieu_chinh) : null;
  return {
    den_ngay: v.den_ngay,
    ...(v.tu_ngay ? { tu_ngay: v.tu_ngay } : {}),
    ...(v.ngt_code ? { ngt_code: v.ngt_code } : {}),
    ...(dc ? { dieu_chinh: dc } : {}),
    ...(v.ghi_chu.trim() ? { ghi_chu: v.ghi_chu.trim() } : {}),
  };
}
