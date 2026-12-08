/** Gộp bảng cơ hội (`LeadBoard`) thành danh sách phẳng có tiêu đề theo giai đoạn. */
export interface CoHoiToiThieu {
  id: string;
  giai_doan: string | null;
}

export type MucCoHoi<L extends CoHoiToiThieu> =
  | { kieu: 'dau'; khoa: string; giai_doan: string | null; so: number; gia_tri: number }
  | { kieu: 'dong'; khoa: string; co_hoi: L };

export function nhomTheoGiaiDoan<L extends CoHoiToiThieu>(
  rows: L[],
  giai_doan: string[],
  tong: Record<string, { so: number; gia_tri: number }>,
): MucCoHoi<L>[] {
  const kq: MucCoHoi<L>[] = [];
  for (const gd of giai_doan) {
    const cua = rows.filter((r) => r.giai_doan === gd);
    // Giai đoạn không có dòng nào thì không hiện tiêu đề trống.
    if (cua.length === 0) continue;
    const t = tong[gd];
    kq.push({
      kieu: 'dau',
      khoa: `dau-${gd}`,
      giai_doan: gd,
      so: t?.so ?? cua.length,
      gia_tri: t?.gia_tri ?? 0,
    });
    for (const r of cua) kq.push({ kieu: 'dong', khoa: r.id, co_hoi: r });
  }
  return kq;
}

/** Một trang của `GET /v1/leads` (phần mobile dùng). */
export interface TrangCoHoi<L> {
  rows: L[];
  tong: Record<string, { so: number; gia_tri: number }>;
  giai_doan: string[];
  total: number;
  next_cursor: string | null;
}

/**
 * Gộp các trang đã tải. `tong`, `giai_doan` và `total` tính trên toàn tập nên lấy ở trang đầu
 * (làm mới sẽ nạp lại trang đầu); các dòng nối theo thứ tự trang, bỏ dòng trùng do cursor offset lệch.
 */
export function gopTrangCoHoi<L extends CoHoiToiThieu>(trang: TrangCoHoi<L>[] | undefined) {
  const dau = trang?.[0];
  const thay = new Set<string>();
  const rows: L[] = [];
  for (const t of trang ?? []) {
    for (const r of t.rows) {
      if (thay.has(r.id)) continue;
      thay.add(r.id);
      rows.push(r);
    }
  }
  return {
    rows,
    giai_doan: dau?.giai_doan ?? [],
    tong: dau?.tong ?? {},
    total: dau?.total ?? 0,
  };
}
