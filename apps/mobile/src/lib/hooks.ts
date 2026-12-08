import { useInfiniteQuery } from '@tanstack/react-query';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { phien } from './he-thong';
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
