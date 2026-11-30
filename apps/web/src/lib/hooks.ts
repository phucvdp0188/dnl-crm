'use client';

import type { MaQuyen } from './kieu';
import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
  type QueryKey,
} from '@tanstack/react-query';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { api, lay, LoiApi, phien } from './api';
import { taoKhoaGhi } from './khoa-ghi';
import type { Me, TrangThaiPhien } from './phien';

const CHUA_TAI: TrangThaiPhien = { trang_thai: 'dang_tai' };

export function usePhien(): TrangThaiPhien {
  return useSyncExternalStore(phien.theoDoi, phien.doc, () => CHUA_TAI);
}

/** Chỉ dùng bên trong khung đã đăng nhập. */
export function useMe(): Me {
  const p = usePhien();
  if (p.trang_thai !== 'da_dang_nhap') throw new Error('Chưa đăng nhập');
  return p.me;
}

export function useQuyen() {
  const me = useMe();
  return (...ma: MaQuyen[]) => ma.every((m) => me.permissions.includes(m));
}

/**
 * Một lần ghi. `khoa` là Idempotency-Key: giữ nguyên khi gửi lại cùng nội dung.
 * Ghi xong thì làm mới mọi dữ liệu đang hiển thị; 409 phiên bản cũ cũng vậy.
 */
export function useGhi<V = void, R = unknown>(
  viec: (bien: V, khoa: string) => Promise<R>,
  khiXong?: (kq: R, bien: V) => void,
) {
  const qc = useQueryClient();
  const [khoaGhi] = useState(() => taoKhoaGhi());
  return useMutation<R, LoiApi, V>({
    mutationFn: (bien) => viec(bien, khoaGhi.cho(bien)),
    onSuccess: async (kq, bien) => {
      khoaGhi.xong();
      await qc.invalidateQueries();
      khiXong?.(kq, bien);
    },
    onError: async (loi) => {
      // Lỗi có phản hồi từ máy chủ thì lần gửi sau là yêu cầu mới.
      if (loi.status >= 400 && loi.status < 500) khoaGhi.xong();
      if (loi.status === 409) await qc.invalidateQueries();
    },
  });
}

export interface Trang<T> {
  rows: T[];
  next_cursor: string | null;
}

/** Danh sách phân trang bằng cursor, có nút "Tải thêm". */
export function useDanhSach<T>(key: QueryKey, tai: (cursor?: string) => Promise<Trang<T>>) {
  const q = useInfiniteQuery({
    queryKey: key,
    queryFn: ({ pageParam }) => tai(pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (t) => t.next_cursor ?? undefined,
  });
  return { ...q, rows: q.data?.pages.flatMap((t) => t.rows) ?? [] };
}

/** Giá trị chỉ đổi sau khi người dùng ngừng gõ. */
export function useTre<T>(v: T, ms = 300): T {
  const [tre, setTre] = useState(v);
  useEffect(() => {
    const t = setTimeout(() => setTre(v), ms);
    return () => clearTimeout(t);
  }, [v, ms]);
  return tre;
}

/** Nạp form từ dữ liệu máy chủ đúng một lần cho mỗi phiên bản. */
export function useNapMotLan(khoa: string | undefined, nap: () => void) {
  const da = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (khoa === undefined || da.current === khoa) return;
    da.current = khoa;
    nap();
  });
}

export function useNhanVien() {
  const me = useMe();
  const q = useQuery({
    queryKey: ['users'],
    queryFn: () => lay(api.GET('/v1/users')),
    enabled: me.actor_type === 'staff',
    staleTime: 5 * 60_000,
  });
  return q.data?.rows ?? [];
}

export function useDichVu() {
  const coQuyen = useQuyen();
  const q = useQuery({
    queryKey: ['services'],
    queryFn: () => lay(api.GET('/v1/services')),
    enabled: coQuyen('HD_XEM'),
    staleTime: 5 * 60_000,
  });
  return q.data?.rows ?? [];
}
