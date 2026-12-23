/**
 * Văn bản sinh từ mẫu (S55, K14, quyết định C8): đã gửi muốn sửa thì tạo phiên bản mới; đã ký thì
 * khóa, thay đổi bằng phụ lục. Thuần, không I/O.
 */
import { ma_khong_dau } from './enum-tao.js';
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
  /** `MaGoc` của mẫu hệ thống (`BG_TV`, `HD_DK`…). */
  ma_goc?: string | null;
}

/** Nhãn ("Kế toán") và mã (`ke_toan`) của nhóm dịch vụ cùng quy về mã. */
const tach_nhom = (s: string | null) => (s ?? '').split(/[,;]/).map(ma_khong_dau).filter(Boolean);

/** Mẫu chỉ dùng khi được chọn đích danh trên hồ sơ (`doc_pick_`). */
const MAU_PHU = new Set(['BG_TV', 'BG_TH', 'HD_DK', 'HD_NT', 'HD_DT']);

/** `doc_mauBG_`, `doc_mauHD_`: kiểu văn bản chọn trên báo giá / hợp đồng → `MaGoc`. */
export function ma_goc_theo_mau_vb(loai_vb: string, mau_vb: string | null | undefined) {
  const bang: Record<string, Record<string, string>> = {
    bao_gia: { thu_de_xuat_dich_vu: 'BG_TV', bao_gia_thuong_hieu: 'BG_TH' },
    hop_dong: {
      hop_dong_kem_dieu_khoan_chung: 'HD_DK',
      hop_dong_chuan: 'HD',
      nguyen_tac_doi_tac: 'HD_NT',
      dich_vu_doi_tac_tung_vu: 'HD_DT',
    },
  };
  return (mau_vb && bang[loai_vb]?.[mau_vb]) || null;
}

/**
 * `doc_pick_`: mẫu đúng `ma_goc` chọn trên hồ sơ; không thì trong mẫu chính đang bật của loại văn
 * bản, ưu tiên mẫu áp dụng đúng nhóm dịch vụ, rồi mẫu mặc định không giới hạn nhóm, rồi mẫu không
 * giới hạn nhóm đầu tiên theo mã.
 */
export function chon_mau<T extends MauChon>(
  mau: readonly T[],
  p: { loai_vb: string; nhom_dv: readonly (string | null)[]; ma_goc?: string | null },
): T | null {
  const bat = mau
    .filter((m) => m.kich_hoat && m.loai_vb === p.loai_vb)
    .sort((a, b) => a.code.localeCompare(b.code));
  const dung = p.ma_goc ? bat.find((m) => m.ma_goc === p.ma_goc) : undefined;
  if (dung) return dung;
  const chinh = bat.filter((m) => !MAU_PHU.has(m.ma_goc ?? ''));
  const ds = chinh.length ? chinh : bat;
  const nhom = new Set((p.nhom_dv.filter(Boolean) as string[]).map(ma_khong_dau));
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
