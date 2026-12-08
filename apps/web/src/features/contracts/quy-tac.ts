/** Quy tắc hiển thị của màn hợp đồng. API (`contracts.service.ts`) là nơi quyết định cuối cùng. */
import type { S } from '../../lib/kieu';
import { docTien, hoacNull } from '../../lib/dinh-dang';
import { thayDoi } from '../../lib/thay-doi';

/** Sau Nháp chỉ sửa được các trường này (khớp `SUA_SAU_NHAP` của API). */
export const TRUONG_SUA_SAU_NHAP = ['link_file', 'link_ban_ky', 'ghi_chu'] as const;

export const coTheSua = (tt: string | null) => tt !== 'thanh_ly';
export const coTheKichHoat = (tt: string | null) => tt === 'nhap';
export const coTheThanhLy = (tt: string | null) => tt !== 'thanh_ly';

export function tuHopDong(h: S['Contract']) {
  return {
    so_hd: h.so_hd ?? '',
    loai_hd: h.loai_hd ?? '',
    mau_vb: h.mau_vb ?? '',
    xet_rang: h.xet_rang ?? '',
    ngay_ky: h.ngay_ky ?? '',
    tu_ngay: h.tu_ngay ?? '',
    den_ngay: h.den_ngay ?? '',
    gia_tri: h.gia_tri === null || h.gia_tri === undefined ? '' : String(h.gia_tri),
    link_file: h.link_file ?? '',
    link_ban_ky: h.link_ban_ky ?? '',
    ghi_chu: h.ghi_chu ?? '',
  };
}
export type NhapHopDong = ReturnType<typeof tuHopDong>;

export function thanhBody(v: NhapHopDong): S['ContractUpdate'] {
  return {
    so_hd: hoacNull(v.so_hd),
    loai_hd: (v.loai_hd || null) as S['ContractUpdate']['loai_hd'],
    mau_vb: (v.mau_vb || null) as S['ContractUpdate']['mau_vb'],
    xet_rang: hoacNull(v.xet_rang),
    ngay_ky: v.ngay_ky || null,
    tu_ngay: v.tu_ngay || null,
    den_ngay: v.den_ngay || null,
    gia_tri: docTien(v.gia_tri),
    link_file: hoacNull(v.link_file),
    link_ban_ky: hoacNull(v.link_ban_ky),
    ghi_chu: hoacNull(v.ghi_chu),
  };
}

/** Chỉ trường đã đổi (PATCH + If-Match). */
export function bodySua(moi: NhapHopDong, goc: NhapHopDong): S['ContractUpdate'] {
  return thayDoi(thanhBody(moi), thanhBody(goc));
}

/** Lỗi phía web trước khi gửi; rỗng nghĩa là gửi được. */
export function kiemSua(v: NhapHopDong): string | null {
  if (v.tu_ngay && v.den_ngay && v.tu_ngay > v.den_ngay) return 'Từ ngày phải trước đến ngày.';
  return null;
}

/** Ngày thanh lý không trước ngày ký (API cũng kiểm). */
export function kiemThanhLy(
  p: { ngay: string; lyDo: string },
  ngayKy: string | null,
): string | null {
  if (!p.lyDo.trim()) return 'Cần ghi lý do thanh lý.';
  if (p.ngay && ngayKy && p.ngay < ngayKy) return 'Ngày thanh lý không được trước ngày ký.';
  return null;
}
