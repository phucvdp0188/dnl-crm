/**
 * Số điện thoại, email, MST. Nguồn: `Leads.js:phoneKey_`, `Ux.js:ux_validContact_`,
 * `Business.js:kh_checkMST_`. MST và SĐT luôn là chuỗi (giữ số 0 đầu).
 */
import { LoiNghiepVu } from './loi.js';

/**
 * Khóa so trùng của SĐT (`phoneKey_`): số đầu tiên trong danh sách, chỉ chữ số, `84…` → `0…`.
 * Dưới 9 chữ số thì coi như không có khóa. API viết lại cùng quy tắc bằng SQL.
 */
export function khoa_sdt(sdt: string | null | undefined): string {
  let p = (sdt ?? '').split(/[,;/]/)[0]!.replace(/\D/g, '');
  if (p.startsWith('84') && p.length >= 11) p = `0${p.slice(2)}`;
  return p.length >= 9 ? p : '';
}

/** Nhiều email cách nhau dấu phẩy/chấm phẩy/khoảng trắng; trả chuỗi nối bằng `, `. */
export function chuan_email(gia_tri: string): string {
  const ds = gia_tri.split(/[,;\s]+/).filter(Boolean);
  for (const e of ds) {
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(e)) {
      throw new LoiNghiepVu('email_khong_hop_le', `Email "${e}" không đúng định dạng.`);
    }
  }
  return ds.join(', ');
}

/** Mỗi số 8–12 chữ số (cho phép cách, chấm, gạch, ngoặc, +84); giữ nguyên chuỗi nhập. */
export function chuan_sdt(gia_tri: string): string {
  const ds = gia_tri
    .split(/[,;/]+/)
    .map((x) => x.trim())
    .filter(Boolean);
  for (const so of ds) {
    const d = so.replace(/^\+84/, '0').replace(/[\s.\-()]/g, '');
    if (!/^\d{8,12}$/.test(d)) {
      throw new LoiNghiepVu(
        'sdt_khong_hop_le',
        `Số điện thoại "${so}" không đúng (8–12 chữ số, có thể có khoảng trắng / dấu chấm).`,
      );
    }
  }
  return gia_tri.trim();
}

/** Bỏ dấu cách và dấu chấm; dùng để lưu và so trùng. */
export function khoa_mst(mst: string | null | undefined): string {
  return (mst ?? '').replace(/[\s.]/g, '');
}

/** `kh_checkMST_`: 10 số, 10 số-3 số, 12 số hoặc 13 số. Rỗng thì trả rỗng. */
export function chuan_mst(gia_tri: string): string {
  const m = khoa_mst(gia_tri);
  if (m === '') return '';
  if (!/^(\d{10}|\d{12}|\d{13}|\d{10}-\d{3})$/.test(m)) {
    throw new LoiNghiepVu(
      'mst_khong_hop_le',
      `Mã số thuế "${gia_tri}" không đúng định dạng ` +
        '(10 số, 10 số-3 số chi nhánh, 13 số hoặc 12 số định danh cá nhân).',
    );
  }
  return m;
}
