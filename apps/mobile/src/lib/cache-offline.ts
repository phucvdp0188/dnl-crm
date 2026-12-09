/**
 * Bộ nhớ đệm đọc offline (S6b): lưu các truy vấn đọc chính xuống file để mở app khi mất mạng vẫn thấy dữ liệu lần trước.
 * Thuần: kho và đồng hồ được tiêm vào. Dữ liệu khách nằm trong file này, nên:
 * - gắn với người dùng, người khác đăng nhập thì không nạp;
 * - hết hạn sau 24 giờ (dữ liệu khách không nên nằm lâu trên máy);
 * - xóa khi đăng xuất (`xoa`);
 * - chỉ lưu truy vấn thành công thuộc các nhóm đọc trong `NHOM_LUU`, không lưu thao tác ghi.
 */
import { dehydrate, hydrate, type DehydratedState, type QueryClient } from '@tanstack/react-query';
import type { KhoHangDoi } from './hang-doi';

// `cong-no`: công nợ còn phải thu của khách (chỉ đọc); cùng mức nhạy cảm với `khach`, nên chịu cùng ràng buộc dưới đây.
export const NHOM_LUU: readonly unknown[] = ['viec', 'co-hoi', 'khach', 'thong-bao', 'cong-no'];
export const TUOI_TOI_DA_MS = 24 * 3600 * 1000;
const VERSION = 1;

interface Goi {
  v: number;
  user_id: string;
  luc: number;
  state: DehydratedState;
}

export interface TuyChonCache {
  kho: KhoHangDoi;
  nguoiHienTai: () => string | null;
  bayGio?: () => number;
  /** Gom nhiều thay đổi liên tiếp thành một lần ghi. */
  treMs?: number;
}

export function taoCacheOffline(tc: TuyChonCache) {
  const bayGio = tc.bayGio ?? Date.now;

  /**
   * Mọi lần ghi (và xóa) đi qua một chuỗi tuần tự: `xoa` luôn chờ lần ghi đang bay, và một lần ghi đã xếp hàng
   * chạy sau khi đăng xuất sẽ thấy không còn người dùng nên không ghi gì.
   */
  let chuoi: Promise<void> = Promise.resolve();
  const xepChuoi = (viec: () => Promise<void>): Promise<void> => {
    const t = chuoi.then(viec);
    chuoi = t.catch(() => undefined);
    return t;
  };

  function ghiGoi(qc: QueryClient): Promise<void> {
    return xepChuoi(async () => {
      // Kiểm lại ngay trước khi ghi: người dùng có thể đã đăng xuất trong lúc chờ.
      const user_id = tc.nguoiHienTai();
      if (!user_id) return;
      const state = dehydrate(qc, {
        shouldDehydrateQuery: (q) =>
          q.state.status === 'success' && NHOM_LUU.includes(q.queryKey[0] as string),
      });
      const goi: Goi = { v: VERSION, user_id, luc: bayGio(), state };
      await tc.kho.ghi(JSON.stringify(goi)).catch(() => undefined);
    });
  }

  return {
    /** Nạp dữ liệu đã lưu vào `qc`; trả true nếu có nạp. Sai người, quá hạn hoặc hỏng thì bỏ qua. */
    async khoiPhuc(qc: QueryClient): Promise<boolean> {
      const user_id = tc.nguoiHienTai();
      if (!user_id) return false;
      try {
        const s = await tc.kho.doc();
        if (!s) return false;
        const g = JSON.parse(s) as Goi;
        if (g.v !== VERSION || g.user_id !== user_id) return false;
        if (bayGio() - g.luc > TUOI_TOI_DA_MS) return false;
        hydrate(qc, g.state);
        return true;
      } catch {
        return false;
      }
    },

    /** Theo dõi bộ nhớ đệm, ghi lại sau `treMs`. Trả về hàm dừng. */
    batDau(qc: QueryClient): () => void {
      let hen: ReturnType<typeof setTimeout> | null = null;
      const huy = qc.getQueryCache().subscribe((e) => {
        if (e.type !== 'updated' && e.type !== 'added') return;
        if (hen) return;
        hen = setTimeout(() => {
          hen = null;
          void ghiGoi(qc);
        }, tc.treMs ?? 2000);
      });
      return () => {
        huy();
        if (hen) clearTimeout(hen);
      };
    },

    /** Đăng xuất: bỏ dữ liệu đã lưu. */
    xoa(): Promise<void> {
      return xepChuoi(() => tc.kho.ghi('').catch(() => undefined));
    },

    ghiNgay: ghiGoi,
  };
}
