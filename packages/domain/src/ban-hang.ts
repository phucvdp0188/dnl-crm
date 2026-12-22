/**
 * Tổng quan bán hàng (menu 11, S55/K14). Quy tắc thuần: SQL chỉ lọc theo phạm vi và kỳ, ở đây gộp.
 *
 * - Doanh thu = tiền hàng (chưa VAT) của đơn **không hủy** có ngày đăng ký trong kỳ (cùng cách tính
 *   `tong-quan.ts`, S50). Đơn hủy chỉ vào `don_huy`.
 * - Đã thu = phiếu thu trừ phiếu chi (hoàn tiền) của đơn, **theo ngày thu thực tế** (`ngay_tt`):
 *   đơn thu hai lần ở hai kỳ thì mỗi kỳ chỉ tính phần thu trong kỳ. Hoàn tiền của đơn hủy vẫn trừ.
 * - Giá vốn, lợi nhuận chỉ trả khi `co_gia_nhap` (quyền `GIA_NHAP`); thiếu quyền thì `null`.
 */
import { cong_ngay } from './ky.js';

export interface DonBanHang {
  id: string;
  code: string;
  khach_hang_id: string | null;
  ten_khach: string | null;
  nguon_khach: string | null;
  nguoi_phu_trach: string | null;
  ngay_dang_ky: string | null;
  ngay_giao: string | null;
  trang_thai: string | null;
  tong_tien_hang: number;
  tong_tien: number;
  tong_gia_nhap: number;
  loi_nhuan: number;
  con_lai: number;
}

export interface PhieuBanHang {
  don_hang_id: string;
  loai: string | null;
  ngay_tt: string | null;
  so_tien: number;
}

export interface DongBanHang {
  don_hang_id: string;
  nhom_dv: string | null;
  thanh_tien: number;
}

export interface DichVuHetHan {
  don_hang_id: string;
  ma_don: string;
  khach_hang_id: string | null;
  ten_khach: string | null;
  ten_dv: string | null;
  ngay_het_han: string;
}

export interface DauVaoBanHang {
  tu: string;
  den: string;
  hom_nay: string;
  co_gia_nhap: boolean;
  /** Đơn có ngày đăng ký trong kỳ (kể cả hủy). */
  don_trong_ky: readonly DonBanHang[];
  /** Phiếu của đơn trong phạm vi, ngày thu trong kỳ. */
  phieu_trong_ky: readonly PhieuBanHang[];
  /** Dòng của đơn trong kỳ (để chia theo nhóm dịch vụ). */
  dong_trong_ky: readonly DongBanHang[];
  /** Đơn còn phải thu (mọi ngày, không hủy). */
  don_con_no: readonly DonBanHang[];
  /** Đơn chưa xong có ngày giao đã qua; đơn đã đóng thì loại ở SQL. */
  don_mo: readonly DonBanHang[];
  dich_vu_het_han: readonly DichVuHetHan[];
}

export interface MucXep {
  khoa: string | null;
  ten: string | null;
  so_don: number;
  doanh_thu: number;
}

export interface TongHopBanHang {
  tu: string;
  den: string;
  don_moi: number;
  don_huy: number;
  doanh_thu: number;
  /** Gồm VAT. */
  tong_tien: number;
  da_thu: number;
  da_hoan: number;
  con_phai_thu: number;
  gia_von: number | null;
  loi_nhuan: number | null;
  theo_nhom_dv: { nhom_dv: string | null; doanh_thu: number }[];
  top_khach: MucXep[];
  theo_nhan_vien: MucXep[];
  theo_nguon: MucXep[];
  khach_no_lon: {
    khach_hang_id: string | null;
    ten: string | null;
    con_lai: number;
    so_don: number;
  }[];
  don_giao_tre: {
    id: string;
    code: string;
    ten_khach: string | null;
    ngay_giao: string;
    so_ngay_tre: number;
  }[];
  dich_vu_sap_het_han: (DichVuHetHan & { con_ngay: number })[];
}

export const SO_NGAY_SAP_HET_HAN = 30;
const TOP = 5;

const huy = (d: DonBanHang) => d.trang_thai === 'huy';
const la_don_dong = (tt: string | null) => tt === 'hoan_thanh' || tt === 'huy';

function xep_theo<T>(
  ds: readonly T[],
  khoa: (d: T) => string | null,
  ten: (d: T) => string | null,
  tien: (d: T) => number,
  gioi_han?: number,
): MucXep[] {
  const m = new Map<string, MucXep>();
  for (const d of ds) {
    const k = khoa(d) ?? '';
    const cur = m.get(k) ?? { khoa: khoa(d), ten: ten(d), so_don: 0, doanh_thu: 0 };
    cur.so_don += 1;
    cur.doanh_thu += tien(d);
    m.set(k, cur);
  }
  const out = [...m.values()].sort(
    (a, b) => b.doanh_thu - a.doanh_thu || (a.ten ?? '').localeCompare(b.ten ?? ''),
  );
  return gioi_han ? out.slice(0, gioi_han) : out;
}

const so_ngay = (den: string, tu: string) =>
  Math.round((Date.parse(`${den}T00:00:00Z`) - Date.parse(`${tu}T00:00:00Z`)) / 86_400_000);

export function tong_hop_ban_hang(d: DauVaoBanHang): TongHopBanHang {
  const don = d.don_trong_ky.filter((x) => !huy(x));
  const doanh_thu = don.reduce((s, x) => s + x.tong_tien_hang, 0);
  const trong = (n: string | null) => !!n && n >= d.tu && n <= d.den;
  const phieu = d.phieu_trong_ky.filter((p) => trong(p.ngay_tt));
  const thu = phieu.filter((p) => p.loai !== 'chi').reduce((s, p) => s + p.so_tien, 0);
  const chi = phieu.filter((p) => p.loai === 'chi').reduce((s, p) => s + p.so_tien, 0);
  const id_don = new Set(don.map((x) => x.id));

  const nhom = new Map<string | null, number>();
  for (const l of d.dong_trong_ky) {
    if (!id_don.has(l.don_hang_id)) continue;
    nhom.set(l.nhom_dv, (nhom.get(l.nhom_dv) ?? 0) + l.thanh_tien);
  }

  const no = new Map<
    string,
    { khach_hang_id: string | null; ten: string | null; con_lai: number; so_don: number }
  >();
  for (const x of d.don_con_no) {
    if (huy(x) || x.con_lai <= 0) continue;
    const k = x.khach_hang_id ?? x.id;
    const cur = no.get(k) ?? {
      khach_hang_id: x.khach_hang_id,
      ten: x.ten_khach,
      con_lai: 0,
      so_don: 0,
    };
    cur.con_lai += x.con_lai;
    cur.so_don += 1;
    no.set(k, cur);
  }

  return {
    tu: d.tu,
    den: d.den,
    don_moi: don.length,
    don_huy: d.don_trong_ky.length - don.length,
    doanh_thu,
    tong_tien: don.reduce((s, x) => s + x.tong_tien, 0),
    da_thu: thu - chi,
    da_hoan: chi,
    con_phai_thu: [...no.values()].reduce((s, x) => s + x.con_lai, 0),
    gia_von: d.co_gia_nhap ? don.reduce((s, x) => s + x.tong_gia_nhap, 0) : null,
    loi_nhuan: d.co_gia_nhap ? don.reduce((s, x) => s + x.loi_nhuan, 0) : null,
    theo_nhom_dv: [...nhom.entries()]
      .map(([nhom_dv, doanh_thu]) => ({ nhom_dv, doanh_thu }))
      .sort((a, b) => b.doanh_thu - a.doanh_thu),
    top_khach: xep_theo(
      don,
      (x) => x.khach_hang_id,
      (x) => x.ten_khach,
      (x) => x.tong_tien_hang,
      TOP,
    ),
    theo_nhan_vien: xep_theo(
      don,
      (x) => x.nguoi_phu_trach,
      () => null,
      (x) => x.tong_tien_hang,
    ),
    theo_nguon: xep_theo(
      don,
      (x) => x.nguon_khach,
      (x) => x.nguon_khach,
      (x) => x.tong_tien_hang,
    ),
    khach_no_lon: [...no.values()].sort((a, b) => b.con_lai - a.con_lai).slice(0, TOP),
    don_giao_tre: d.don_mo
      .filter((x) => x.ngay_giao && x.ngay_giao < d.hom_nay && !la_don_dong(x.trang_thai))
      .map((x) => ({
        id: x.id,
        code: x.code,
        ten_khach: x.ten_khach,
        ngay_giao: x.ngay_giao!,
        so_ngay_tre: so_ngay(d.hom_nay, x.ngay_giao!),
      }))
      .sort((a, b) => b.so_ngay_tre - a.so_ngay_tre),
    dich_vu_sap_het_han: d.dich_vu_het_han
      .filter((x) => x.ngay_het_han <= cong_ngay(d.hom_nay, SO_NGAY_SAP_HET_HAN))
      .map((x) => ({ ...x, con_ngay: so_ngay(x.ngay_het_han, d.hom_nay) }))
      .sort((a, b) => a.con_ngay - b.con_ngay),
  };
}
