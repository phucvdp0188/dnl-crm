/** Sửa dự án: chuyển giữa bản ghi API và ô nhập, chỉ gửi trường đã đổi. */
import { hoacNull, phanTichTien, tienHoacNull } from '../../lib/dinh-dang';
import type { S } from '../../lib/kieu';
import { thayDoi } from '../../lib/thay-doi';

export function tuDuAn(p: S['Project']) {
  return {
    ten_da: p.ten_da ?? '',
    quan_ly_da: p.quan_ly_da ?? '',
    thanh_vien: [...(p.thanh_vien ?? [])].sort(),
    ngay_bat_dau: p.ngay_bat_dau ?? '',
    han_hoan_thanh: p.han_hoan_thanh ?? '',
    gia_tri: p.gia_tri === null || p.gia_tri === undefined ? '' : String(p.gia_tri),
    dt_ly_do: p.dt_ly_do ?? '',
    mo_ta: p.mo_ta ?? '',
    ket_luan: p.ket_luan ?? '',
    ngay_nhan_hs: p.ngay_nhan_hs ?? '',
    phu_trach_hs: p.phu_trach_hs ?? '',
    ck_so: p.ck_so === null || p.ck_so === undefined ? '' : String(p.ck_so),
    ck_don_vi: p.ck_don_vi ?? '',
    ck_nguon: p.ck_nguon ?? '',
  };
}
export type NhapDuAn = ReturnType<typeof tuDuAn>;

export function thanhBody(v: NhapDuAn): S['ProjectUpdate'] {
  return {
    ten_da: hoacNull(v.ten_da),
    quan_ly_da: v.quan_ly_da || null,
    thanh_vien: [...v.thanh_vien].sort(),
    ngay_bat_dau: v.ngay_bat_dau || null,
    han_hoan_thanh: v.han_hoan_thanh || null,
    gia_tri: tienHoacNull(v.gia_tri),
    dt_ly_do: hoacNull(v.dt_ly_do),
    mo_ta: hoacNull(v.mo_ta),
    ket_luan: hoacNull(v.ket_luan),
    ngay_nhan_hs: v.ngay_nhan_hs || null,
    phu_trach_hs: v.phu_trach_hs || null,
    ck_so: v.ck_so.trim() ? Number(v.ck_so) : null,
    ck_don_vi: (v.ck_don_vi || null) as S['ProjectUpdate']['ck_don_vi'],
    ck_nguon: hoacNull(v.ck_nguon),
  };
}

/** Người không phải quản lý dự án chỉ được sửa kết luận (API trả 403 với trường khác). */
export function bodySua(moi: NhapDuAn, goc: NhapDuAn, duocSua: boolean): S['ProjectUpdate'] {
  const body = thayDoi(thanhBody(moi), thanhBody(goc));
  if (duocSua) return body;
  return body.ket_luan === undefined ? {} : { ket_luan: body.ket_luan };
}

/** Số cam kết: để trống hoặc số nguyên 1–3650. */
export function kiemCamKet(ck_so: string): string | null {
  const s = ck_so.trim();
  if (!s || (/^\d+$/.test(s) && Number(s) >= 1 && Number(s) <= 3650)) return null;
  return 'Số cam kết phải là số nguyên từ 1 đến 3650.';
}

/** Lỗi trước khi gửi. Doanh thu nhập tay (dự án không gắn báo giá, đơn) phải có lý do. */
export function kiemSua(
  moi: NhapDuAn,
  goc: NhapDuAn,
  p: Pick<S['Project'], 'bao_gia_id' | 'don_hang_id'>,
): string | null {
  if (!moi.quan_ly_da) return 'Dự án phải có quản lý.';
  const ck = kiemCamKet(moi.ck_so);
  if (ck) return ck;
  if (phanTichTien(moi.gia_tri).loi) {
    return 'Doanh thu phải là số nguyên không âm (VND), ví dụ 5.000.000. Để trống nếu muốn xóa.';
  }
  if (moi.ngay_bat_dau && moi.han_hoan_thanh && moi.ngay_bat_dau > moi.han_hoan_thanh) {
    return 'Ngày bắt đầu phải trước hạn hoàn thành.';
  }
  const doiTien = tienHoacNull(moi.gia_tri) !== tienHoacNull(goc.gia_tri);
  if (doiTien && !p.bao_gia_id && !p.don_hang_id && !moi.dt_ly_do.trim()) {
    return 'Sửa doanh thu tay phải ghi lý do.';
  }
  return null;
}

export interface NhapDuAnMoi {
  khach_hang_id: string;
  loai_da: string;
  ten_da: string;
  quan_ly_da: string;
  thanh_vien: string[];
  ngay_bat_dau: string;
  han_hoan_thanh: string;
  gia_tri: string;
  dt_ly_do: string;
  bao_gia_id: string;
  don_hang_id: string;
  ngay_nhan_hs: string;
  phu_trach_hs: string;
  ck_so: string;
  ck_don_vi: string;
  ck_nguon: string;
  mo_ta: string;
  sinh_viec: boolean;
}

export function kiemTao(v: NhapDuAnMoi): string | null {
  if (!v.khach_hang_id) return 'Chọn khách hàng.';
  const ck = kiemCamKet(v.ck_so);
  if (ck) return ck;
  if (phanTichTien(v.gia_tri).loi) {
    return 'Doanh thu phải là số nguyên không âm (VND), ví dụ 5.000.000.';
  }
  if (tienHoacNull(v.gia_tri) && !v.bao_gia_id && !v.don_hang_id && !v.dt_ly_do.trim()) {
    return 'Nhập doanh thu tay phải ghi lý do.';
  }
  if (v.ngay_bat_dau && v.han_hoan_thanh && v.ngay_bat_dau > v.han_hoan_thanh) {
    return 'Ngày bắt đầu phải trước hạn hoàn thành.';
  }
  return null;
}

export function thanhBodyTao(v: NhapDuAnMoi): S['ProjectCreate'] {
  const gia_tri = tienHoacNull(v.gia_tri);
  const ck_so = v.ck_so.trim() ? Number(v.ck_so) : null;
  return {
    khach_hang_id: v.khach_hang_id,
    loai_da: v.loai_da,
    ten_da: hoacNull(v.ten_da),
    quan_ly_da: v.quan_ly_da || null,
    thanh_vien: v.thanh_vien,
    han_hoan_thanh: v.han_hoan_thanh || null,
    mo_ta: hoacNull(v.mo_ta),
    sinh_viec: v.sinh_viec,
    ...(v.ngay_bat_dau ? { ngay_bat_dau: v.ngay_bat_dau } : {}),
    ...(gia_tri !== null ? { gia_tri, dt_ly_do: hoacNull(v.dt_ly_do) } : {}),
    ...(v.bao_gia_id ? { bao_gia_id: v.bao_gia_id } : {}),
    ...(v.don_hang_id ? { don_hang_id: v.don_hang_id } : {}),
    ...(v.ngay_nhan_hs ? { ngay_nhan_hs: v.ngay_nhan_hs } : {}),
    ...(v.phu_trach_hs ? { phu_trach_hs: v.phu_trach_hs } : {}),
    ...(ck_so
      ? {
          ck_so,
          ck_don_vi: (v.ck_don_vi || null) as S['ProjectCreate']['ck_don_vi'],
          ck_nguon: hoacNull(v.ck_nguon),
        }
      : {}),
  };
}

export const coNhanCamKet = (p: {
  tre_cam_ket: boolean;
  sap_cam_ket: boolean;
}): { nhan: string; mau: 'xau' | 'canh' } | null =>
  p.tre_cam_ket
    ? { nhan: 'Trễ cam kết', mau: 'xau' }
    : p.sap_cam_ket
      ? { nhan: 'Sắp trễ', mau: 'canh' }
      : null;

export const conLai = (n: number | null): string =>
  n === null ? '' : n < 0 ? `quá ${-n} ngày làm việc` : `còn ${n} ngày làm việc`;

export interface DongThoiGian {
  id: string;
  buoc: number;
  ten: string;
  trang_thai: string | null;
  qua_han: boolean;
  bat_dau: string | null;
  han: string | null;
  /** Vị trí thanh theo phần trăm của cả khoảng; không có ngày thì null. */
  trai: number | null;
  rong: number | null;
  /** Số thứ tự các bước phải xong trước. */
  cho: number[];
}

const soNgay = (s: string) => Date.parse(`${s}T00:00:00Z`) / 86_400_000;

/** Dòng thời gian của dự án: thứ tự theo mã việc (thứ tự sinh từ mẫu), đánh số từ 1. */
export function dongThoiGian(rows: S['TaskListItem'][]): DongThoiGian[] {
  const ds = [...rows].sort((a, b) => a.code.localeCompare(b.code, 'vi', { numeric: true }));
  const so = new Map(ds.map((r, i) => [r.id, i + 1]));
  const khoang = ds.map((r) => {
    const tu = r.bat_dau ?? r.han_xu_ly;
    const den = r.han_xu_ly ?? r.bat_dau;
    return tu && den ? (tu <= den ? { tu, den } : { tu: den, den: tu }) : null;
  });
  const co = khoang.filter((k) => k !== null);
  const dau = Math.min(...co.map((k) => soNgay(k.tu)));
  const tong = Math.max(...co.map((k) => soNgay(k.den))) - dau + 1;
  return ds.map((r, i) => {
    const k = khoang[i];
    return {
      id: r.id,
      buoc: i + 1,
      ten: r.tieu_de ?? r.code,
      trang_thai: r.trang_thai,
      qua_han: r.qua_han,
      bat_dau: r.bat_dau,
      han: r.han_xu_ly,
      trai: k ? ((soNgay(k.tu) - dau) * 100) / tong : null,
      rong: k ? ((soNgay(k.den) - soNgay(k.tu) + 1) * 100) / tong : null,
      cho: r.cho_viec.flatMap((id) => so.get(id) ?? []).sort((a, b) => a - b),
    };
  });
}
