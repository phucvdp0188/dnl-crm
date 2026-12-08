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
