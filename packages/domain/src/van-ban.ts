/**
 * Văn bản sinh từ mẫu (S55, K14, quyết định C8): đã gửi muốn sửa thì tạo phiên bản mới; đã ký thì
 * khóa, thay đổi bằng phụ lục. Thuần, không I/O.
 */
import { LoiNghiepVu } from './loi.js';

export type TrangThaiVanBan = 'nhap' | 'da_gui' | 'da_ky' | 'thay_the';

const thuoc = (ds: readonly string[], tt: string | null) => ds.includes(tt ?? '');

/** Chỉ bản Nháp sửa tại chỗ. */
export const van_ban_sua_duoc = (tt: string | null) => tt === 'nhap';
export const van_ban_gui_duoc = (tt: string | null) => tt === 'nhap';
/** Đã gửi mà cần sửa: tạo phiên bản mới, bản cũ thành "Thay thế". */
export const van_ban_tao_phien_ban_duoc = (tt: string | null) => tt === 'da_gui';
export const van_ban_ky_duoc = (tt: string | null) => thuoc(['nhap', 'da_gui'], tt);
/** Đã ký hoặc đã bị thay: nội dung bất biến. */
export const van_ban_bat_bien = (tt: string | null) => thuoc(['da_ky', 'thay_the'], tt);

export function kiem_van_ban_sua(tt: string | null): void {
  if (van_ban_sua_duoc(tt)) return;
  if (tt === 'da_gui') {
    throw new LoiNghiepVu(
      'van_ban_da_gui',
      'Văn bản đã gửi, không sửa tại chỗ. Hãy tạo phiên bản mới.',
    );
  }
  if (tt === 'da_ky') {
    throw new LoiNghiepVu(
      'van_ban_da_ky',
      'Văn bản đã ký, đã khóa. Thay đổi bằng phụ lục hợp đồng.',
    );
  }
  throw new LoiNghiepVu('van_ban_da_thay', 'Văn bản đã được thay bằng phiên bản mới hơn.');
}

export function kiem_van_ban_tao_phien_ban(tt: string | null): void {
  if (van_ban_tao_phien_ban_duoc(tt)) return;
  if (tt === 'nhap') {
    throw new LoiNghiepVu('van_ban_nhap', 'Bản Nháp sửa trực tiếp, không cần phiên bản mới.');
  }
  if (tt === 'da_ky') {
    throw new LoiNghiepVu(
      'van_ban_da_ky',
      'Văn bản đã ký, đã khóa. Thay đổi bằng phụ lục hợp đồng.',
    );
  }
  throw new LoiNghiepVu('van_ban_da_thay', 'Văn bản đã được thay bằng phiên bản mới hơn.');
}

export interface MauChon {
  id: string;
  loai_vb: string;
  /** Nhóm dịch vụ áp dụng, phân tách bằng dấu phẩy; trống = mọi nhóm. */
  ap_dung: string | null;
  mac_dinh: boolean;
  kich_hoat: boolean;
  code: string;
}

const tach_nhom = (s: string | null) =>
  (s ?? '')
    .split(/[,;]/)
    .map((x) => x.trim())
    .filter(Boolean);

/**
 * `doc_pick_`: trong mẫu đang bật của loại văn bản, ưu tiên mẫu áp dụng đúng nhóm dịch vụ của hồ sơ,
 * rồi mẫu mặc định không giới hạn nhóm, rồi mẫu không giới hạn nhóm đầu tiên theo mã.
 */
export function chon_mau<T extends MauChon>(
  mau: readonly T[],
  p: { loai_vb: string; nhom_dv: readonly (string | null)[] },
): T | null {
  const ds = mau
    .filter((m) => m.kich_hoat && m.loai_vb === p.loai_vb)
    .sort((a, b) => a.code.localeCompare(b.code));
  const nhom = new Set(p.nhom_dv.filter(Boolean) as string[]);
  const rieng = ds.filter((m) => tach_nhom(m.ap_dung).some((n) => nhom.has(n)));
  if (rieng.length) return rieng.find((m) => m.mac_dinh) ?? rieng[0]!;
  const chung = ds.filter((m) => tach_nhom(m.ap_dung).length === 0);
  return chung.find((m) => m.mac_dinh) ?? chung[0] ?? null;
}

/** Số phụ lục kế tiếp của một hợp đồng: `<số HĐ>/PL01`, `/PL02`… (không dùng lại số đã có). */
export function so_phu_luc_ke_tiep(
  so_hd: string | null,
  so_da_co: readonly (string | null)[],
): string {
  let max = 0;
  for (const s of so_da_co) {
    const m = /\/PL(\d+)$/.exec(s ?? '');
    if (m) max = Math.max(max, Number(m[1]));
  }
  return `${so_hd ?? 'HD'}/PL${String(max + 1).padStart(2, '0')}`;
}
