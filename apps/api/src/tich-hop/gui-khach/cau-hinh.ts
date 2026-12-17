/**
 * Cài đặt gửi Zalo trong `sys.cai_dat`, giữ tên khóa và dạng lưu của hệ cũ (`ZLKH_MD`, `ZaloKenhKH`) để dữ liệu
 * chuyển sang dùng được. `ZaloNhacNo` là khóa mới (Q19).
 */
import { bang_kenh, chuan_cau_hinh_cua_so, type BangKenh, type CauHinhCuaSo } from '@dnl/domain';
import { caiDatBat, caiDatChu } from '../../common/du-lieu.js';
import type { DbOrTx } from '../../db/client.js';

export interface CauHinhGui {
  cua_so: CauHinhCuaSo;
  bang: BangKenh;
  /** `ZaloGiuKetNoi`: thiếu = tắt (hệ cũ mặc định bật). */
  giu_ket_noi: boolean;
  gio_tu: string;
  gio_den: string;
  uu_tien_sau: number;
  zns_mau: string;
  zns_du_lieu: Record<string, string>;
  nhac_no_qua_zalo: boolean;
}

function duLieuZns(tho: string): Record<string, string> {
  try {
    const o: unknown = JSON.parse(tho || '{}');
    if (!o || typeof o !== 'object' || Array.isArray(o)) return {};
    return Object.fromEntries(Object.entries(o).map(([k, v]) => [k, String(v)]));
  } catch {
    return {};
  }
}

export async function docCauHinhGui(tx: DbOrTx): Promise<CauHinhGui> {
  const uuTienSau = Number(await caiDatChu(tx, 'ZaloUuTienSau', '3'));
  return {
    cua_so: chuan_cau_hinh_cua_so({
      so_ngay: await caiDatChu(tx, 'ZaloSoNgay'),
      an_toan_gio: await caiDatChu(tx, 'ZaloAnToanGio'),
    }),
    bang: bang_kenh(await caiDatChu(tx, 'ZaloKenhKH')),
    giu_ket_noi: await caiDatBat(tx, 'ZaloGiuKetNoi'),
    gio_tu: await caiDatChu(tx, 'ZaloKhGioTu', '08:00'),
    gio_den: await caiDatChu(tx, 'ZaloKhGioDen', '20:00'),
    uu_tien_sau: uuTienSau >= 1 && uuTienSau <= 10 ? uuTienSau : 3,
    zns_mau: await caiDatChu(tx, 'ZaloZNS_Template'),
    zns_du_lieu: duLieuZns(await caiDatChu(tx, 'ZaloZNS_DuLieu')),
    nhac_no_qua_zalo: await caiDatBat(tx, 'ZaloNhacNo'),
  };
}
