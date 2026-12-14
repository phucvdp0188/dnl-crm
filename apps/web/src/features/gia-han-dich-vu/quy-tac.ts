/** Quy tắc thuần của màn gia hạn dịch vụ có thời hạn và chữ ký số: quyền, nhãn, thân yêu cầu. */
import { hoacNull } from '../../lib/dinh-dang';
import type { MaQuyen, S } from '../../lib/kieu';

export const TRANG_GIA_HAN = [
  { href: '/renewals', ten: 'Sắp đến hạn' },
  { href: '/digital-signatures', ten: 'Chữ ký số' },
  { href: '/term-services', ten: 'Dịch vụ có thời hạn' },
] as const;

/** Đúng theo quyền API đòi (`gia-han-dich-vu.controller.ts`). */
export function quyenGiaHan(permissions: readonly MaQuyen[]) {
  const co = (ma: MaQuyen) => permissions.includes(ma);
  return {
    sua: co('TK_SUA'),
    lienHe: co('GH_XEM') && co('TK_SUA'),
    doiTac: co('GIA_NHAP'),
    don: co('DH_XEM'),
  };
}

export const TINH_TRANG_CKS = [
  { ma: 'con_han', nhan: 'Còn hạn' },
  { ma: 'sap_het_han', nhan: 'Sắp hết hạn' },
  { ma: 'het_han', nhan: 'Đã hết hạn' },
] as const;

/** Bản đã ngừng, đã thay thế hiện đúng trạng thái sử dụng; còn lại theo số ngày. */
export function nhanTinhTrang(ma: S['DigitalSignature']['tinh_trang']): string {
  if (!ma) return '—';
  if (ma === 'da_thay_the') return 'Đã thay thế';
  if (ma === 'ngung_su_dung') return 'Ngừng sử dụng';
  return TINH_TRANG_CKS.find((x) => x.ma === ma)?.nhan ?? ma;
}

export function chuConLai(n: number | null): string {
  if (n === null) return '—';
  if (n < 0) return `Quá hạn ${-n} ngày`;
  return n === 0 ? 'Hết hạn hôm nay' : `Còn ${n} ngày`;
}

/** Cùng ngưỡng với `tinh_trang_cks`: hết hạn từ ngày cuối, sắp hết khi còn dưới 30 ngày. */
export const mauConLai = (n: number | null) =>
  n === null ? 'thuong' : n <= 0 ? 'xau' : n < 30 ? 'canh' : 'thuong';

export const NHOM_HAN = [
  { ma: 'het', nhan: 'Đã hết hạn' },
  { ma: 'd7', nhan: '1–7 ngày' },
  { ma: 'd15', nhan: '8–15 ngày' },
  { ma: 'd30', nhan: '16–30 ngày' },
  { ma: 'd60', nhan: 'Trên 30 ngày' },
] as const;

export const LOAI_GIA_HAN = [
  { ma: 'cks', nhan: 'Chữ ký số' },
  { ma: 'dv', nhan: 'Dịch vụ' },
];

export const KENH_LIEN_HE = ['Gọi điện', 'Zalo', 'Email'].map((k) => ({ ma: k, nhan: k }));

/** API đòi ít nhất một trong ba trường; trả câu lỗi hoặc thân yêu cầu. */
export function bodyLienHe(v: {
  trang_thai_lh: string;
  kenh: string;
  ghi_chu: string;
}): { loi: string } | { body: S['RenewalContact'] } {
  const body = Object.fromEntries(
    Object.entries(v)
      .map(([k, x]) => [k, x.trim()])
      .filter(([, x]) => x),
  ) as S['RenewalContact'];
  return Object.keys(body).length ? { body } : { loi: 'Chọn trạng thái, kênh hoặc nhập ghi chú.' };
}

export function tuCks(k: S['DigitalSignature'] | undefined) {
  return {
    nha_cung_cap: k?.nha_cung_cap ?? '',
    ten_tren_cks: k?.ten_tren_cks ?? '',
    so_serial: k?.so_serial ?? '',
    goi_nam: k ? (k.goi_nam ?? '') : 'nam_1',
    tu_ngay: k?.tu_ngay ?? '',
    den_ngay: k?.den_ngay ?? '',
    nguoi_giu_token: k?.nguoi_giu_token ?? '',
    file_chung_thu: k?.file_chung_thu ?? '',
    ghi_chu: k?.ghi_chu ?? '',
    don_hang_id: k?.don_hang_id ?? '',
  };
}

export function tuDv(d: S['TermService'] | undefined) {
  return {
    ma_dv: d?.ma_dv ?? '',
    ten_dv: d?.ten_dv ?? '',
    nha_cung_cap: d?.nha_cung_cap ?? '',
    so_serial: d?.so_serial ?? '',
    tu_ngay: d?.tu_ngay ?? '',
    den_ngay: d?.den_ngay ?? '',
    trang_thai: d?.trang_thai ?? 'dang_dung',
    ghi_chu: d?.ghi_chu ?? '',
    don_hang_id: d?.don_hang_id ?? '',
    // Thiếu `GIA_NHAP` thì API không trả cột này; chuỗi rỗng không đổi nên PATCH không gửi.
    doi_tac_code: d?.doi_tac_code ?? '',
  };
}

/** Chuỗi rỗng → `null` (để PATCH xóa được giá trị). */
export const rongThanhNull = <T extends Record<string, string>>(v: T) =>
  Object.fromEntries(Object.entries(v).map(([k, x]) => [k, hoacNull(x)])) as {
    [K in keyof T]: string | null;
  };

/** Thân tạo mới: bỏ trường trống. */
export const boTrong = <T extends object>(v: T) =>
  Object.fromEntries(Object.entries(v).filter(([, x]) => x !== null)) as Partial<T>;

export function tenDichVuCoHan(d: { ten_dv: string | null; ma_dv: string | null; code: string }) {
  return d.ten_dv ?? d.ma_dv ?? d.code;
}

/** Một mục `lich_su` (JSON tự do như hệ cũ). */
export function dongLichSu(m: Record<string, unknown>) {
  const chu = (k: string) => (typeof m[k] === 'string' ? (m[k] as string) : '');
  return {
    luc: chu('luc'),
    nguon: chu('nguon'),
    tu: chu('tu'),
    den: chu('den'),
    serial: chu('serial'),
    nguoi: chu('nguoi'),
    ghi_chu: [chu('thay_cho') && `Thay cho ${chu('thay_cho')}`, chu('ghi_chu')]
      .filter(Boolean)
      .join(' · '),
  };
}
