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
  };
}

/** Người không phải quản lý dự án chỉ được sửa kết luận (API trả 403 với trường khác). */
export function bodySua(moi: NhapDuAn, goc: NhapDuAn, duocSua: boolean): S['ProjectUpdate'] {
  const body = thayDoi(thanhBody(moi), thanhBody(goc));
  if (duocSua) return body;
  return body.ket_luan === undefined ? {} : { ket_luan: body.ket_luan };
}

/** Lỗi trước khi gửi. Doanh thu nhập tay (dự án không gắn báo giá, đơn) phải có lý do. */
export function kiemSua(
  moi: NhapDuAn,
  goc: NhapDuAn,
  p: Pick<S['Project'], 'bao_gia_id' | 'don_hang_id'>,
): string | null {
  if (!moi.quan_ly_da) return 'Dự án phải có quản lý.';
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
