import { useInfiniteQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { phien } from './he-thong';
import type { AnhChup, IfMatch, KetQuaDau, ThaoTac } from './hang-doi';
import { canhBao } from './canh-bao-chung';
import { hangDoi } from './hang-doi-native';
import type { Me, TrangThaiPhien } from './phien';

export function usePhien(): TrangThaiPhien {
  return useSyncExternalStore(phien.theoDoi, phien.doc, phien.doc);
}

/** Người đang đăng nhập; chỉ gọi trong nhóm màn hình đã qua đăng nhập. */
export function useMe(): Me {
  const p = usePhien();
  if (p.trang_thai !== 'da_dang_nhap') throw new Error('Chưa đăng nhập');
  return p.me;
}

/** Giá trị đã chờ `ms` mili giây không đổi: tránh gọi API ở mỗi phím gõ. */
export function useTreHoan<T>(gia_tri: T, ms = 400): T {
  const [v, setV] = useState(gia_tri);
  useEffect(() => {
    const t = setTimeout(() => setV(gia_tri), ms);
    return () => clearTimeout(t);
  }, [gia_tri, ms]);
  return v;
}

interface Trang<T> {
  rows: T[];
  next_cursor: string | null;
}

/** Danh sách phân trang theo `next_cursor`: gộp các trang thành một mảng. Giữ nguyên kiểu trang (có thể có thêm trường). */
export function useDanhSachCursor<P extends Trang<unknown>>(
  key: readonly unknown[],
  tai: (cursor: string | undefined) => Promise<P>,
) {
  const q = useInfiniteQuery({
    queryKey: key,
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) => tai(pageParam),
    getNextPageParam: (t) => t.next_cursor ?? undefined,
  });
  return {
    q,
    rows: (q.data?.pages.flatMap((t) => t.rows) ?? []) as P['rows'],
  };
}

/** Hàng đợi ghi: các mục chờ đồng bộ của người đang đăng nhập. */
export function useHangDoi(): AnhChup {
  return useSyncExternalStore(hangDoi.theoDoi, hangDoi.doc, hangDoi.doc);
}

/**
 * Một lần ghi qua hàng đợi: lưu bền rồi gửi. Trả kết quả lần gửi đầu để màn hình báo
 * ("đã lưu", "chờ đồng bộ" khi mất mạng, hoặc lý do bị từ chối). Xong hoặc bị từ chối thì làm mới dữ liệu.
 */
export function useGhi() {
  const qc = useQueryClient();
  const [dang, setDang] = useState(false);
  const ghi = useCallback(
    async (thao_tac: ThaoTac, if_match: IfMatch = null): Promise<KetQuaDau> => {
      setDang(true);
      try {
        const kq = await hangDoi.xepHang(thao_tac, if_match);
        if (kq.kq === 'xong' || kq.kq === 'loi') await qc.invalidateQueries();
        return kq;
      } finally {
        setDang(false);
      }
    },
    [qc],
  );
  return { ghi, dang };
}

/** Cảnh báo về dữ liệu chưa gửi bị bỏ (hết phiên, mất khóa mã hóa). */
export function useCanhBao(): readonly string[] {
  return useSyncExternalStore(canhBao.theoDoi, canhBao.doc, canhBao.doc);
}
