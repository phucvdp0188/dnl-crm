/**
 * Quy tắc thuần của màn lương: quyền lấy nguyên từ API (`quyen`, `duoc_sua`), ở đây chỉ ghép với trạng thái
 * bảng để khỏi hiện nút chắc chắn bị từ chối.
 */
import type { MauNhan } from '../../components/ui';
import type { S } from '../../lib/kieu';

export type TrangThaiBang = S['PaySheetRow']['trang_thai'];

export const TT_BANG: Record<TrangThaiBang, { nhan: string; mau: MauNhan }> = {
  chua_chot: { nhan: 'Chưa chốt', mau: 'thuong' },
  da_chot: { nhan: 'Đã chốt', mau: 'chinh' },
  nv_xac_nhan: { nhan: 'NV đã xác nhận', mau: 'tot' },
  da_chi_dot_1: { nhan: 'Đã chi đợt 1', mau: 'canh' },
  da_chi_du: { nhan: 'Đã chi đủ', mau: 'tot' },
};

export function viecTrenPhieu(p: Pick<S['PaySheet'], 'quyen' | 'chot' | 'phieu'>) {
  const { quyen, chot, phieu } = p;
  const sua = quyen.chot && chot?.trang_thai === 'da_chot';
  const chi: (1 | 2)[] = [];
  if (quyen.chot && chot) {
    if (!chot.ma_tt1 && phieu.tong.dot1 > 0) chi.push(1);
    if (!chot.ma_tt2 && phieu.tong.dot2 > 0) chi.push(2);
  }
  return {
    chot: quyen.chot && !chot,
    dieuChinh: sua,
    tinhLai: sua,
    chi,
    xacNhan: quyen.xac_nhan,
    moChot: quyen.mo_chot,
    phuCap: quyen.chot && (!chot || sua),
  };
}

export const thangVn = (ky: string) => `${ky.slice(5)}/${ky.slice(0, 4)}`;

export function thangTruoc(homNay: string): string {
  const so = Number(homNay.slice(0, 4)) * 12 + Number(homNay.slice(5, 7)) - 2;
  return `${Math.floor(so / 12)}-${String((so % 12) + 1).padStart(2, '0')}`;
}

/** Ô số tiền có dấu (điều chỉnh được âm). `null` = không hợp lệ hoặc trống. */
export function tienCoDau(s: string): number | null {
  const t = s.replace(/₫/g, '').replace(/\s/g, '');
  if (!/^-?(\d+|\d{1,3}([.,]\d{3})+)$/.test(t)) return null;
  return Number(t.replace(/[.,]/g, ''));
}

/** Ô số thập phân (ngày công, phần trăm): trống → `null`, sai → `undefined`. Nhận dấu phẩy. */
export function soThapPhan(s: string, toiDa: number): number | null | undefined {
  const t = s.trim().replace(',', '.');
  if (!t) return null;
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return undefined;
  const v = Number(t);
  return v <= toiDa ? v : undefined;
}
