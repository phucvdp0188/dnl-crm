/**
 * Hai mẫu giao diện: `a` "Điều hành" (mẫu chính) và `gh` "Tinh gọn". Lựa chọn nhớ trên máy đang dùng;
 * mẫu đang chọn nằm ở `<html data-giao-dien>`, không có thuộc tính là mẫu chính.
 */
import { useSyncExternalStore } from 'react';
import { KHOA_GIAO_DIEN as KHOA } from './giao-dien-khoi-dong';

export type GiaoDien = 'a' | 'gh';

export const GIAO_DIEN: { ma: GiaoDien; nhan: string }[] = [
  { ma: 'a', nhan: 'Điều hành (A)' },
  { ma: 'gh', nhan: 'Tinh gọn (G+H)' },
];

export const doc_giao_dien = (v: string | null | undefined): GiaoDien => (v === 'gh' ? 'gh' : 'a');

const nghe = new Set<() => void>();

export function doi_giao_dien(g: GiaoDien) {
  if (g === 'a') delete document.documentElement.dataset.giaoDien;
  else document.documentElement.dataset.giaoDien = g;
  try {
    localStorage.setItem(KHOA, g);
  } catch {
    // Trình duyệt chặn lưu (chế độ riêng tư): mẫu vẫn đổi cho tới khi tải lại.
  }
  nghe.forEach((f) => f());
}

function theoDoi(f: () => void) {
  nghe.add(f);
  return () => {
    nghe.delete(f);
  };
}

export function useGiaoDien(): GiaoDien {
  return useSyncExternalStore(
    theoDoi,
    () => doc_giao_dien(document.documentElement.dataset.giaoDien),
    () => 'a',
  );
}
