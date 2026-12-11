/** Quy tắc thuần của màn hình báo cáo thuế (nhãn, link file, form). Quyền thao tác do API trả ở `thao_tac`. */
import { la_ky_thu } from '@dnl/domain';
import type { MauNhan } from '../../components/ui';
import { hoacNull } from '../../lib/dinh-dang';
import type { S } from '../../lib/kieu';
import { thayDoi } from '../../lib/thay-doi';
import { laTep } from '../../lib/tai-len';

export type TrangThaiBc = S['ReportStatus'];
export type MucXacNhan = NonNullable<S['ReportDetail']['muc_xac_nhan']>[number];

export const MAU_BC: Record<TrangThaiBc, MauNhan> = {
  nhap: 'thuong',
  cho_tn_duyet: 'chinh',
  cho_gd_duyet: 'chinh',
  cho_kh_duyet: 'canh',
  tra_ve: 'xau',
  da_duyet: 'chinh',
  da_nop_cho_chap_nhan: 'canh',
  cho_ql_xac_nhan: 'chinh',
  hoan_tat: 'tot',
};

const TEN_CAP: Record<number, string> = {
  1: 'Trưởng nhóm',
  2: 'Ban QL/GĐ',
  3: 'Khách hàng',
  4: 'Cơ quan',
};
export const tenCap = (cap: number | null) => (cap ? (TEN_CAP[cap] ?? `Cấp ${cap}`) : '—');

/** Nhãn mục kiểm tra của quản lý (`Reports.js:bc_checklist_`), theo bộ mục API trả. */
export function nhanMucXacNhan(muc: MucXacNhan, ds: readonly MucXacNhan[]): string {
  switch (muc) {
    case 'ket_qua':
      return 'Đã kiểm tra kết quả công việc, đạt yêu cầu';
    case 'ky':
      if (ds.includes('ket_qua')) return 'Đúng khách hàng, đúng kỳ / phạm vi';
      return ds.includes('ma_gd') ? 'Đúng kỳ, đúng loại tờ khai' : 'Đúng kỳ, đúng loại hồ sơ';
    case 'mst':
      return 'Đúng MST, đúng tên doanh nghiệp';
    case 'ma_gd':
      return 'Mã giao dịch khớp giữa báo cáo đã ký và các thông báo';
    case 'chap_nhan':
      return 'Thông báo ghi "chấp nhận"';
    case 'han_nop':
      return 'Nộp trong hạn';
  }
}

/** Các bước của quy trình đã ghi trên phiếu. */
export function cacBuoc(
  b: Pick<
    S['Report'],
    'can_duyet_gd' | 'can_duyet_kh' | 'can_nop_cq' | 'can_chap_nhan' | 'can_xac_nhan'
  >,
): string[] {
  return [
    'Trưởng nhóm duyệt',
    b.can_duyet_gd ? 'Ban QL/GĐ duyệt' : null,
    b.can_duyet_kh ? 'Khách duyệt' : null,
    b.can_nop_cq ? 'Nộp cơ quan' : null,
    b.can_nop_cq && b.can_chap_nhan ? 'Cơ quan chấp nhận' : null,
    b.can_xac_nhan ? 'Quản lý xác nhận' : null,
  ].filter((x): x is string => x !== null);
}

/** Chỉ link http(s) mới thành thẻ `<a>`: dữ liệu cũ có thể chứa chữ bất kỳ (kể cả `javascript:`). */
export const linkAnToan = (s: string) => /^https?:\/\//i.test(s);

/** `file` của lịch sử: nhiều link cách nhau bằng xuống dòng. Cũng dùng đọc ô nhập mỗi dòng một link. */
export const tachDong = (s: string | null | undefined): string[] =>
  (s ?? '')
    .split('\n')
    .map((x) => x.trim())
    .filter(Boolean);

function hopLe(s: string): boolean {
  if (laTep(s)) return true;
  if (!linkAnToan(s) || s.length > 1000 || /\s/.test(s)) return false;
  try {
    return !!new URL(s).hostname;
  } catch {
    return false;
  }
}

/** Lỗi của ô link file, hoặc `null` khi gửi được. */
export function loiLink(s: string): string | null {
  const ds = tachDong(s);
  const sai = ds.find((x) => !hopLe(x));
  if (sai) return `Link không hợp lệ (cần bắt đầu bằng http:// hoặc https://): ${sai}`;
  return ds.length > 30 ? 'Tối đa 30 link mỗi ô.' : null;
}

export const loiKy = (s: string): string | null =>
  la_ky_thu(s.trim()) ? null : 'Kỳ phải dạng YYYY-MM, YYYY-Qn hoặc YYYY.';

export interface GiaTriSua {
  tinh_trang_ps: string;
  han_nop: string;
  file_dinh_kem: string;
  ghi_chu: string;
}

export const tuPhieu = (b: S['Report']): GiaTriSua => ({
  tinh_trang_ps: b.tinh_trang_ps ?? '',
  han_nop: b.han_nop ?? '',
  file_dinh_kem: (b.file_dinh_kem ?? []).join('\n'),
  ghi_chu: b.ghi_chu ?? '',
});

const thanhBody = (v: GiaTriSua) => ({
  tinh_trang_ps: v.tinh_trang_ps,
  han_nop: v.han_nop || null,
  file_dinh_kem: tachDong(v.file_dinh_kem),
  ghi_chu: hoacNull(v.ghi_chu),
});

/** Body PATCH: chỉ trường đã đổi so với lúc mở form. */
export const bodySua = (v: GiaTriSua, goc: GiaTriSua) =>
  thayDoi(thanhBody(v), thanhBody(goc)) as S['ReportPatch'];
