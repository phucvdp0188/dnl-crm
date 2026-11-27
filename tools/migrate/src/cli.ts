/** Các bước ETL theo ADR-005. Chưa bước nào được cài đặt (việc của S3). */
export const LENH = [
  'extract',
  'anonymize',
  'transform',
  'load',
  'verify',
  'export-since',
] as const;

export interface KetQua {
  ma_thoat: number;
  thong_bao: string;
}

export function chay(tham_so: readonly string[]): KetQua {
  const lenh = tham_so[0];
  const cach_dung = `Cách dùng: migrate <${LENH.join('|')}>`;

  if (lenh === undefined) {
    return { ma_thoat: 1, thong_bao: cach_dung };
  }
  if (!(LENH as readonly string[]).includes(lenh)) {
    return { ma_thoat: 1, thong_bao: `Lệnh không hợp lệ: ${lenh}\n${cach_dung}` };
  }
  return { ma_thoat: 2, thong_bao: `Lệnh "${lenh}" chưa được cài đặt (kế hoạch: S3).` };
}
