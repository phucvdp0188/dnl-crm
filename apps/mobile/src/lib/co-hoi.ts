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
