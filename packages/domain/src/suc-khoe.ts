/**
 * Sức khỏe hệ thống (menu 36) và trạng thái sao lưu (menu 33), K30. Quy tắc thuần.
 */

export type LoiSo0 = 'cccd' | 'mst' | 'sdt';

const chi_so = (v: string | null | undefined) => (v ?? '').replace(/\D/g, '');

/** Số bị mất số 0 đầu khi qua Google Sheet (`Health.js:hl_data_`). */
export function mat_so_0(kh: {
  cccd?: string | null;
  mst?: string | null;
  sdt?: string | null;
}): LoiSo0[] {
  const loi: LoiSo0[] = [];
  if (chi_so(kh.cccd).length === 11) loi.push('cccd');
  const mst = chi_so(kh.mst).length;
  if (mst === 9 || (mst === 12 && (kh.mst ?? '').includes('-'))) loi.push('mst');
  const sdt = chi_so(kh.sdt);
  if (sdt.length === 9 && sdt[0] !== '0') loi.push('sdt');
  return loi;
}

/** Sao lưu và job hằng ngày chạy mỗi ngày: quá ngần này giờ là đã lỡ một lượt. */
export const GIO_QUA_HAN = 36;

export const LOAI_SAO_LUU = ['db', 'tep'] as const;
export type LoaiSaoLuu = (typeof LOAI_SAO_LUU)[number];
export const KET_QUA_SAO_LUU = ['ok', 'loi'] as const;
export type KetQuaSaoLuu = (typeof KET_QUA_SAO_LUU)[number];

/** Bản ghi trạng thái do script sao lưu ghi; thời điểm ISO. */
export interface GhiSaoLuu {
  lan_cuoi: string;
  ket_qua: KetQuaSaoLuu;
  thanh_cong_cuoi: string | null;
}

export type TrangThaiSaoLuu = 'chua_ghi_nhan' | 'ok' | 'loi' | 'qua_han';

export function ghi_sao_luu(cu: GhiSaoLuu | null, ket_qua: KetQuaSaoLuu, luc: Date): GhiSaoLuu {
  const lan_cuoi = luc.toISOString();
  return {
    lan_cuoi,
    ket_qua,
    thanh_cong_cuoi: ket_qua === 'ok' ? lan_cuoi : (cu?.thanh_cong_cuoi ?? null),
  };
}

export function qua_han(luc: string | null | undefined, bay_gio: Date): boolean {
  const t = luc ? Date.parse(luc) : Number.NaN;
  return !(bay_gio.getTime() - t <= GIO_QUA_HAN * 3_600_000);
}

/** Chưa từng ghi nhận (máy dev, chưa cấu hình) không phải là lỗi. */
export function trang_thai_sao_luu(g: GhiSaoLuu | null, bay_gio: Date): TrangThaiSaoLuu {
  if (!g) return 'chua_ghi_nhan';
  if (g.ket_qua === 'loi') return 'loi';
  return qua_han(g.thanh_cong_cuoi, bay_gio) ? 'qua_han' : 'ok';
}
