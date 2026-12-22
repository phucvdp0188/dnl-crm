/** Phép tính nhỏ của màn Tổng quan bán hàng. Số liệu chính do máy chủ tính (`/v1/sales/overview`). */

/** Chênh lệch phần trăm so với kỳ trước; kỳ trước không có hoặc bằng 0 thì không so được. */
export function chenhLech(nay: number, truoc: number | null | undefined): number | null {
  if (truoc === null || truoc === undefined || truoc === 0) return null;
  return Math.round(((nay - truoc) / Math.abs(truoc)) * 1000) / 10;
}

export function chuChenhLech(nay: number, truoc: number | null | undefined): string {
  const c = chenhLech(nay, truoc);
  if (c === null) return 'Không có kỳ trước để so';
  if (c === 0) return 'Bằng kỳ trước';
  return `${c > 0 ? 'Tăng' : 'Giảm'} ${Math.abs(c).toLocaleString('vi-VN')}% so với kỳ trước`;
}

/** Tỷ lệ thu trên doanh thu có VAT: dùng cho dòng phụ của thẻ "Đã thu". */
export function tyLeThu(daThu: number, tongTien: number): number | null {
  if (tongTien <= 0) return null;
  return Math.round((daThu / tongTien) * 1000) / 10;
}

/** `tu`/`den` chỉ gửi khi kỳ là "tùy chọn" và đủ hai ngày hợp lệ. */
export function locKy(
  ky: string,
  tu: string,
  den: string,
): { ky: string; tu?: string; den?: string } | null {
  if (ky !== 'tuy') return { ky };
  if (!tu || !den || den < tu) return null;
  return { ky, tu, den };
}
