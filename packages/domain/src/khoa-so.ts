/**
 * Khóa sổ nhập liệu phần mềm kế toán theo tháng, viết lại `BangViec.js:pm_cell_`, `pm_tasks_`, `pm_lock_`,
 * `pm_unlock_`, `pm_assertOpen_`, `pm_kyMac_`. Quyền khóa (`BV_KHOASO`) và mở (`BV_MOKHOA`) do người gọi
 * kiểm rồi truyền vào (ADR-004).
 */
import { LoiNghiepVu } from './loi.js';

export interface ViecNhapLieu {
  trang_thai: string;
  han: string | null;
  tien_do: number | null;
  ngay_gui_duyet: string | null;
  ngay_hoan_thanh: string | null;
  ngay_duyet: string | null;
  /** Hành động cuối cùng trong lịch sử duyệt. */
  hanh_dong_cuoi: string | null;
}

export interface BanGhiKhoa {
  trang_thai: 'da_khoa' | 'da_mo_khoa';
  ngay_khoa: string | null;
}

export type TrangThaiThang =
  'khoa' | 'none' | 'kps' | 'late' | 'done' | 'wait' | 'sua' | 'over' | 'ret' | 'doing' | 'todo';

export interface OThang {
  st: TrangThaiThang;
  /** Ngày khóa hoặc ngày duyệt. */
  ngay?: string;
  tre?: boolean;
  tra_lai?: boolean;
}

export const dang_khoa = (khoa: BanGhiKhoa | null | undefined): boolean =>
  khoa?.trang_thai === 'da_khoa';

const ngay10 = (s: string | null | undefined) => (s ?? '').slice(0, 10);

/** `pm_cell_`: trạng thái một tháng của một khách. */
export function o_thang_nhap_lieu(
  viec: ViecNhapLieu | null,
  khoa: BanGhiKhoa | null,
  hom_nay: string,
): OThang {
  if (dang_khoa(khoa)) return { st: 'khoa', ngay: ngay10(khoa!.ngay_khoa) };
  if (!viec) return { st: 'none' };
  if (viec.trang_thai === 'huy') return { st: 'kps' };
  const han = viec.han ?? '';
  const tre = (d: string) => !!(han && d && d > han);
  if (viec.trang_thai === 'hoan_thanh') {
    const xong = ngay10(viec.ngay_gui_duyet || viec.ngay_hoan_thanh);
    return {
      st: tre(xong) ? 'late' : 'done',
      ngay: ngay10(viec.ngay_duyet || viec.ngay_hoan_thanh),
    };
  }
  if (viec.trang_thai === 'cho_duyet') {
    return { st: 'wait', tre: tre(ngay10(viec.ngay_gui_duyet)) };
  }
  if (viec.hanh_dong_cuoi === 'mo') return { st: 'sua' };
  const qua_han = !!han && han < hom_nay;
  if (viec.hanh_dong_cuoi === 'tl') return { st: qua_han ? 'over' : 'ret', tra_lai: true };
  if (qua_han) return { st: 'over' };
  return { st: (viec.tien_do ?? 0) > 0 || viec.trang_thai === 'dang_lam' ? 'doing' : 'todo' };
}

/** `pm_tasks_`: việc nhập liệu đại diện cho một (khách, tháng): bỏ việc hủy nếu còn việc khác. */
export function chon_viec_nhap_lieu<T extends { trang_thai: string }>(
  viec: readonly T[],
): T | null {
  return viec.find((t) => t.trang_thai !== 'huy') ?? viec[0] ?? null;
}

const can_quyen = (co: boolean, message: string) => {
  if (!co) throw new LoiNghiepVu('khong_co_quyen', message);
};

/** `pm_lock_`: chỉ khóa khi việc nhập liệu đã xác nhận, đã hủy, hoặc không có. */
export function kiem_khoa_so(p: {
  co_quyen: boolean;
  trong_pham_vi: boolean;
  khoa: BanGhiKhoa | null;
  trang_thai_viec: string | null;
}): void {
  can_quyen(p.co_quyen, 'Chỉ trưởng nhóm / quản lý được khóa sổ.');
  can_quyen(p.trong_pham_vi, 'Khách hàng ngoài phạm vi phụ trách.');
  if (dang_khoa(p.khoa)) throw new LoiNghiepVu('da_khoa', 'Tháng này đã khóa sổ.');
  const tt = p.trang_thai_viec;
  if (tt && tt !== 'hoan_thanh' && tt !== 'huy') {
    throw new LoiNghiepVu('viec_chua_xac_nhan', 'Việc nhập liệu chưa được quản lý xác nhận.');
  }
}

/** `pm_unlock_`: mở khóa bắt lý do; việc đã hoàn thành quay về Đang làm. */
export function mo_khoa_so(p: {
  co_quyen: boolean;
  trong_pham_vi: boolean;
  khoa: BanGhiKhoa | null;
  ly_do: string | null;
  trang_thai_viec: string | null;
}): { ly_do: string; viec: { trang_thai: 'dang_lam'; ngay_hoan_thanh: null } | null } {
  can_quyen(p.co_quyen, 'Chỉ Quản lý / Admin được mở khóa sổ.');
  can_quyen(p.trong_pham_vi, 'Khách hàng ngoài phạm vi phụ trách.');
  const ly_do = (p.ly_do ?? '').trim();
  if (!ly_do) throw new LoiNghiepVu('thieu_ly_do', 'Ghi lý do mở khóa.');
  if (!dang_khoa(p.khoa)) throw new LoiNghiepVu('chua_khoa', 'Tháng này chưa khóa sổ.');
  return {
    ly_do: ly_do.slice(0, 300),
    viec:
      p.trang_thai_viec === 'hoan_thanh' ? { trang_thai: 'dang_lam', ngay_hoan_thanh: null } : null,
  };
}

/** `pm_assertOpen_`: tháng đã khóa thì không sửa việc nhập liệu của tháng đó. */
export function kiem_chua_khoa_so(p: {
  la_viec_nhap_lieu: boolean;
  ky: string;
  khoa: BanGhiKhoa | null;
}): void {
  if (!p.la_viec_nhap_lieu || !dang_khoa(p.khoa)) return;
  throw new LoiNghiepVu(
    'thang_da_khoa',
    `Tháng ${p.ky.slice(5)}/${p.ky.slice(0, 4)} đã khóa sổ. Quản lý mở khóa trước khi sửa.`,
  );
}

/** `pm_kyMac_`: mặc định mở tháng trước (số liệu có hạn nhập trong tháng này). */
export function ky_nhap_lieu_mac_dinh(hom_nay: string): string {
  const y = Number(hom_nay.slice(0, 4));
  const m = Number(hom_nay.slice(5, 7)) - 1;
  return m ? `${y}-${String(m).padStart(2, '0')}` : `${y - 1}-12`;
}
