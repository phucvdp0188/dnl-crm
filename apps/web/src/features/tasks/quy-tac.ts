/** Sửa công việc: chuyển giữa bản ghi API và ô nhập, chỉ gửi trường đã đổi. */
import { hoacNull } from '../../lib/dinh-dang';
import type { S } from '../../lib/kieu';
import { thayDoi } from '../../lib/thay-doi';

/** Mỗi dòng một mục; dòng trống bỏ; trùng nội dung giữ một (API ghép trạng thái tick theo nội dung). */
export function tachChecklist(s: string): string[] {
  return [
    ...new Set(
      s
        .split('\n')
        .map((x) => x.trim())
        .filter(Boolean),
    ),
  ];
}

export function tuViec(t: S['Task']) {
  return {
    tieu_de: t.tieu_de ?? '',
    uu_tien: t.uu_tien ?? '',
    han_xu_ly: t.han_xu_ly ?? '',
    nguoi_thuc_hien: t.nguoi_thuc_hien ?? '',
    nguoi_giam_sat: t.nguoi_giam_sat ?? '',
    nguoi_phoi_hop: [...(t.nguoi_phoi_hop ?? [])].sort(),
    danh_muc: t.danh_muc ?? '',
    file_dinh_kem: t.file_dinh_kem ?? '',
    ghi_chu: t.ghi_chu ?? '',
    checklist: t.checklist.map((c) => c.noi_dung).join('\n'),
  };
}
export type NhapViec = ReturnType<typeof tuViec>;

export function thanhBody(v: NhapViec): S['TaskUpdate'] {
  return {
    tieu_de: v.tieu_de.trim(),
    uu_tien: (v.uu_tien || null) as S['TaskUpdate']['uu_tien'],
    han_xu_ly: v.han_xu_ly || null,
    nguoi_thuc_hien: v.nguoi_thuc_hien || null,
    nguoi_giam_sat: v.nguoi_giam_sat || null,
    nguoi_phoi_hop: [...v.nguoi_phoi_hop].sort(),
    danh_muc: hoacNull(v.danh_muc),
    file_dinh_kem: hoacNull(v.file_dinh_kem),
    ghi_chu: hoacNull(v.ghi_chu),
    checklist: tachChecklist(v.checklist),
  };
}

export const bodySua = (moi: NhapViec, goc: NhapViec): S['TaskUpdate'] =>
  thayDoi(thanhBody(moi), thanhBody(goc));

export function kiemSua(v: NhapViec): string | null {
  if (!v.tieu_de.trim()) return 'Cần nhập tiêu đề.';
  if (!v.nguoi_thuc_hien) return 'Công việc phải có người thực hiện.';
  return null;
}

export type LoaiKy = '' | 'thang' | 'quy' | 'nam' | 'ngay';

/** Kỳ theo dạng API nhận: `YYYY-MM`, `YYYY-Qn`, `YYYY`, `yyyy-MM-dd`; thiếu hoặc sai dạng thì rỗng. */
export function ghepKy(loai: LoaiKy, gia_tri: string, quy: string): string {
  const v = gia_tri.trim();
  if (loai === 'thang') return /^\d{4}-(0[1-9]|1[0-2])$/.test(v) ? v : '';
  if (loai === 'quy') return /^\d{4}$/.test(v) && quy ? `${v}-Q${quy}` : '';
  if (loai === 'nam') return /^\d{4}$/.test(v) ? v : '';
  if (loai === 'ngay') return /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : '';
  return '';
}

export interface NhapViecMoi {
  mau_id: string;
  tieu_de: string;
  khach_hang_id: string;
  du_an_id: string;
  nguoi_thuc_hien: string;
  nguoi_giam_sat: string;
  nguoi_phoi_hop: string[];
  han_xu_ly: string;
  uu_tien: string;
  danh_muc: string;
  loai_bc: string;
  loai_ky: LoaiKy;
  ky_gia_tri: string;
  ky_quy: string;
  checklist: string;
  ghi_chu: string;
}

/** Loại phiếu sẽ lập: ô để trống hoặc thiếu quyền lập thì không lập (kể cả khi mẫu có loại phiếu). */
export const loaiPhieu = (v: NhapViecMoi, lapPhieu: boolean): string =>
  lapPhieu ? v.loai_bc.trim() : '';

export function kiemTao(v: NhapViecMoi, lapPhieu: boolean): string | null {
  if (!v.mau_id && !v.tieu_de.trim()) return 'Cần nhập tiêu đề.';
  if (!v.khach_hang_id && !v.du_an_id) return 'Chọn khách hàng hoặc dự án.';
  const ky = ghepKy(v.loai_ky, v.ky_gia_tri, v.ky_quy);
  if (v.loai_ky && !ky) return 'Kỳ chưa đủ hoặc sai dạng.';
  if (loaiPhieu(v, lapPhieu) && !ky) return 'Có phiếu báo cáo thì phải chọn kỳ.';
  return null;
}

/** Ô để trống không gửi, để máy chủ điền theo mẫu. `mauCoPhieu`: mẫu đang chọn có loại phiếu. */
export function thanhBodyTao(
  v: NhapViecMoi,
  lapPhieu: boolean,
  mauCoPhieu: boolean,
): S['TaskCreate'] {
  const checklist = tachChecklist(v.checklist);
  const ky = ghepKy(v.loai_ky, v.ky_gia_tri, v.ky_quy);
  const loai_bc = loaiPhieu(v, lapPhieu);
  return {
    ...(v.mau_id ? { mau_id: v.mau_id } : {}),
    ...(v.tieu_de.trim() ? { tieu_de: v.tieu_de.trim() } : {}),
    ...(v.khach_hang_id ? { khach_hang_id: v.khach_hang_id } : {}),
    ...(v.du_an_id ? { du_an_id: v.du_an_id } : {}),
    nguoi_thuc_hien: v.nguoi_thuc_hien || null,
    ...(v.nguoi_giam_sat ? { nguoi_giam_sat: v.nguoi_giam_sat } : {}),
    ...(v.nguoi_phoi_hop.length ? { nguoi_phoi_hop: v.nguoi_phoi_hop } : {}),
    ...(v.han_xu_ly ? { han_xu_ly: v.han_xu_ly } : {}),
    ...(v.uu_tien ? { uu_tien: v.uu_tien as S['TaskCreate']['uu_tien'] } : {}),
    ...(v.danh_muc.trim() ? { danh_muc: v.danh_muc.trim() } : {}),
    ...(loai_bc ? { loai_bc } : mauCoPhieu ? { loai_bc: null } : {}),
    ...(ky ? { ky } : {}),
    ...(checklist.length ? { checklist } : {}),
    ...(v.ghi_chu.trim() ? { ghi_chu: v.ghi_chu.trim() } : {}),
  };
}
