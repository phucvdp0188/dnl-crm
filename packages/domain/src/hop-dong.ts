/**
 * Hợp đồng, viết lại `Business.js:nextContractNo_`, `contract_refresh_`, `Links.js:link_loaiHD_`,
 * `link_orderContract_` (ngày kết thúc mặc định). Điều kiện kích hoạt là quy tắc mới (hệ cũ không kiểm).
 */
import { cong_ngay } from './ky.js';
import { LoiNghiepVu } from './loi.js';
import { chi_thuoc_mang } from './mang.js';

export type LoaiHopDong = 'dich_vu_ke_toan' | 'dich_vu_phap_ly_dkkd' | 'khac';

export interface KyHieuHopDong {
  /** Cài đặt `KyHieuHD_KT`. */
  ke_toan?: string | null;
  /** Cài đặt `KyHieuHD_PL`. */
  phap_ly?: string | null;
  /** Cài đặt `TenVietTat`. */
  ten_viet_tat?: string | null;
}

/**
 * `nextContractNo_`: `001/2026/HĐDV-DNL`. Một bộ đếm trong năm cho cả hai ký hiệu.
 * Khác hệ cũ: quá 999 thì số dài thêm, không quay vòng về 000.
 */
export function so_hop_dong_ke_tiep(
  so_da_co: readonly (string | null)[],
  loai: LoaiHopDong,
  nam: string,
  ky_hieu: KyHieuHopDong = {},
): string {
  let max = 0;
  for (const s of so_da_co) {
    const m = /^(\d+)\/(\d{4})\//.exec(s ?? '');
    if (m && m[2] === nam) max = Math.max(max, Number(m[1]));
  }
  const duoi =
    loai === 'dich_vu_phap_ly_dkkd' ? ky_hieu.phap_ly || 'HĐPL' : ky_hieu.ke_toan || 'HĐDV';
  return `${String(max + 1).padStart(3, '0')}/${nam}/${duoi}-${ky_hieu.ten_viet_tat || 'DNL'}`;
}

/** `link_loaiHD_`: toàn dịch vụ pháp lý → pháp lý; có dịch vụ mảng kế toán → kế toán; còn lại Khác. */
export function loai_hop_dong_theo_dich_vu(nhom: readonly (string | null)[]): LoaiHopDong {
  const mang = nhom.map((n) => chi_thuoc_mang('NhomDV', n));
  if (mang.length && mang.every((m) => m === 'phap_ly')) return 'dich_vu_phap_ly_dkkd';
  if (mang.some((m) => m === 'ke_toan')) return 'dich_vu_ke_toan';
  return 'khac';
}

/** Kế toán: một năm; còn lại: 60 ngày (`quote_accept_`, `link_orderContract_`). */
export function den_ngay_mac_dinh(tu_ngay: string, loai: LoaiHopDong): string {
  return cong_ngay(tu_ngay, loai === 'dich_vu_ke_toan' ? 365 - 1 : 60);
}

export type TrangThaiHopDong = 'nhap' | 'hieu_luc' | 'sap_het_han' | 'het_han' | 'thanh_ly';

/** `contract_refresh_`: chỉ đổi hợp đồng Hiệu lực hoặc Sắp hết hạn có ngày kết thúc. */
export function trang_thai_theo_han(
  trang_thai: string | null,
  den_ngay: string | null,
  hom_nay: string,
): TrangThaiHopDong | null {
  if ((trang_thai !== 'hieu_luc' && trang_thai !== 'sap_het_han') || !den_ngay) return null;
  const moi =
    den_ngay < hom_nay
      ? 'het_han'
      : den_ngay <= cong_ngay(hom_nay, 30)
        ? 'sap_het_han'
        : 'hieu_luc';
  return moi === trang_thai ? null : moi;
}

/** Điều kiện Nháp → Hiệu lực (chủ dự án chốt ở S4b). Báo mọi lỗi một lần. */
export function kiem_kich_hoat_hop_dong(p: {
  trang_thai: string | null;
  co_khach: boolean;
  so_hd: string | null;
  trung_so: boolean;
  ngay_ky: string | null;
  tu_ngay: string | null;
  den_ngay: string | null;
  gia_tri: number | null;
  hom_nay: string;
}): void {
  if (p.trang_thai !== 'nhap') {
    throw new LoiNghiepVu('hop_dong_khong_phai_nhap', 'Chỉ kích hoạt hợp đồng đang Nháp.');
  }
  const loi: string[] = [];
  if (!p.co_khach) loi.push('chưa có khách hàng');
  if (!p.so_hd?.trim()) loi.push('chưa có số hợp đồng');
  else if (p.trung_so) loi.push('số hợp đồng bị trùng');
  if (!p.ngay_ky) loi.push('chưa có ngày ký');
  else if (p.ngay_ky > p.hom_nay) loi.push('ngày ký ở tương lai');
  if (!p.tu_ngay || !p.den_ngay) loi.push('chưa đủ từ ngày, đến ngày');
  else if (p.tu_ngay > p.den_ngay) loi.push('từ ngày sau đến ngày');
  else if (p.den_ngay < p.hom_nay) loi.push('hợp đồng đã quá ngày kết thúc');
  if (p.gia_tri === null || p.gia_tri < 0) loi.push('chưa có giá trị hợp đồng');
  if (loi.length) {
    throw new LoiNghiepVu('hop_dong_chua_du', `Chưa kích hoạt được: ${loi.join('; ')}.`);
  }
}
