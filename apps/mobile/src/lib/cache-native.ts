/** Nối bộ nhớ đệm đọc offline với kho file và vòng đời phiên. Chỉ file này import module native cho cache. */
import type { QueryClient } from '@tanstack/react-query';
import { taoCacheOffline } from './cache-offline';
import { phien } from './he-thong';
import { khoFile } from './luu-tru-native';

export const cacheOffline = taoCacheOffline({
  kho: khoFile('dnl-cache.json'),
  nguoiHienTai: () => {
    const p = phien.doc();
    return p.trang_thai === 'da_dang_nhap' ? p.me.id : null;
  },
});

/**
 * Khi đã đăng nhập: nạp dữ liệu đã lưu rồi theo dõi để ghi lại. Khi về khách (đăng xuất hay hết phiên): xóa file.
 * Trả về hàm dọn.
 */
export function khoiDongCache(qc: QueryClient): () => void {
  let dung: (() => void) | null = null;
  let dangChay = false;
  const kiemTra = async () => {
    const p = phien.doc();
    if (p.trang_thai === 'da_dang_nhap' && !dung && !dangChay) {
      dangChay = true;
      await cacheOffline.khoiPhuc(qc);
      dung = cacheOffline.batDau(qc);
      dangChay = false;
    } else if (p.trang_thai === 'khach') {
      dung?.();
      dung = null;
      await cacheOffline.xoa();
    }
  };
  const huy = phien.theoDoi(() => void kiemTra());
  void kiemTra();
  return () => {
    huy();
    dung?.();
  };
}
