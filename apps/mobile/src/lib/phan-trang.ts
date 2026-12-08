/** Chọn việc "Thử lại" cho danh sách phân trang: lỗi khi tải trang kế thì chỉ tải lại trang đó. */
export interface TrangThaiPhanTrang {
  isFetchNextPageError?: boolean;
  hasNextPage?: boolean;
  isFetchingNextPage?: boolean;
  isError: boolean;
}

export function hanhDongThuLai(q: TrangThaiPhanTrang): 'trang_ke' | 'lam_moi' {
  return q.isFetchNextPageError ? 'trang_ke' : 'lam_moi';
}

/** Cuộn tới cuối chỉ tự tải khi còn trang, không đang tải và trang kế không vừa lỗi (tránh vòng lặp thử lại). */
export function nenTuTaiThem(q: TrangThaiPhanTrang): boolean {
  return !!q.hasNextPage && !q.isFetchingNextPage && !q.isFetchNextPageError;
}
