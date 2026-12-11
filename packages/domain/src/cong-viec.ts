/**
 * Công việc, viết lại `Tasks.js:task_save_`, `task_check_`, `cl_fromLines_`,
 * `Workflow.js:cv_assertUnlocked_`, `cv_openDeps_`, `wf_onTaskDone_`.
 * Mã trạng thái theo `ENUM_NGHIEP_VU.TT_CV`.
 */
import { LoiNghiepVu } from './loi.js';
import { cong_ngay } from './ky.js';
import { ngay_lam_viec_ke_tiep } from './lich-lam-viec.js';

export type TrangThaiCongViec =
  'chua_bat_dau' | 'dang_lam' | 'cho_khach_bo_sung' | 'cho_duyet' | 'hoan_thanh' | 'huy';

/** `Workflow.js:WF_DONG`. */
export const cong_viec_da_dong = (tt: string | null) => tt === 'hoan_thanh' || tt === 'huy';

const CAN_MO_KHOA = ['dang_lam', 'cho_khach_bo_sung', 'cho_duyet', 'hoan_thanh'];

/** `cv_assertUnlocked_`: bước chờ chưa được làm khi bước trước còn mở. */
export function kiem_buoc_truoc(
  trang_thai_moi: string,
  viec_truoc: readonly { code: string; tieu_de: string | null; trang_thai: string | null }[],
): void {
  if (!CAN_MO_KHOA.includes(trang_thai_moi)) return;
  const mo = viec_truoc.filter((v) => !cong_viec_da_dong(v.trang_thai));
  if (!mo.length) return;
  const ds = mo.map((v) => `${v.code} – ${v.tieu_de ?? ''}`).join('; ');
  throw new LoiNghiepVu(
    'cho_buoc_truoc',
    `Bước này đang chờ bước trước: ${ds}. Hoàn thành bước trước rồi mới làm bước này.`,
  );
}

/** Tiến độ theo checklist; không có đầu mục thì null. */
export function tien_do_checklist(dau_muc: readonly { xong: boolean }[]): number | null {
  if (!dau_muc.length) return null;
  return Math.round((dau_muc.filter((d) => d.xong).length * 100) / dau_muc.length);
}

/** `task_save_`: hoàn thành phải xong hết checklist. */
export function kiem_hoan_thanh(dau_muc: readonly { xong: boolean }[]): void {
  const con = dau_muc.filter((d) => !d.xong).length;
  if (con) {
    throw new LoiNghiepVu(
      'checklist_chua_xong',
      `Còn ${con} đầu mục checklist chưa xong. Đánh dấu xong hết rồi mới hoàn thành việc.`,
    );
  }
}

/** `task_check_`: không tick việc đã đóng; tick đầu tiên đưa Chưa bắt đầu → Đang làm. */
export function trang_thai_sau_tick(
  hien_tai: string | null,
  xong: boolean,
): TrangThaiCongViec | null {
  if (cong_viec_da_dong(hien_tai)) {
    throw new LoiNghiepVu('cong_viec_da_dong', 'Công việc đã đóng, không sửa checklist được.');
  }
  return xong && hien_tai === 'chua_bat_dau' ? 'dang_lam' : null;
}

/** `cl_fromLines_`: mỗi dòng một đầu mục, bỏ ký hiệu đánh số đầu dòng. */
export function tach_checklist(dong: readonly string[]): string[] {
  return dong
    .flatMap((d) => d.split(/\r?\n/))
    .map((d) => d.replace(/^\s*[-•*\d.)]+\s*/, '').trim())
    .filter(Boolean);
}

/**
 * `wf_onTaskDone_`: bước vừa được mở bắt đầu từ hôm nay; có số ngày của bước thì tính lại hạn,
 * không vượt hạn dự án (dự án đã quá hạn thì lấy hôm nay).
 */
export function lich_buoc_vua_mo(p: {
  so_ngay_buoc: number | null;
  han_du_an: string | null;
  hom_nay: string;
  ngay_le: ReadonlySet<string>;
}): { bat_dau: string; han_xu_ly?: string } {
  const out: { bat_dau: string; han_xu_ly?: string } = { bat_dau: p.hom_nay };
  if (!p.so_ngay_buoc) return out;
  let han = ngay_lam_viec_ke_tiep(cong_ngay(p.hom_nay, Math.max(0, p.so_ngay_buoc - 1)), p.ngay_le);
  if (p.han_du_an && han > p.han_du_an) {
    han = p.han_du_an < p.hom_nay ? p.hom_nay : p.han_du_an;
  }
  out.han_xu_ly = han;
  return out;
}

export const LOC_HAN = ['hom_nay', '7_ngay'] as const;

/**
 * Nút lọc nhanh "Hôm nay" và "7 ngày tới" (`AppCore.html`, v3.15.2): khoảng hạn xử lý, tính cả hai đầu.
 * "7 ngày tới" gồm hôm nay và 7 ngày sau đó.
 */
export function khoang_han(
  loai: (typeof LOC_HAN)[number],
  hom_nay: string,
): { tu: string; den: string } {
  return { tu: hom_nay, den: loai === 'hom_nay' ? hom_nay : cong_ngay(hom_nay, 7) };
}
