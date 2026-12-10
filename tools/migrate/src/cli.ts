/** Các bước ETL theo ADR-005. */
export const LENH = [
  'fake',
  'extract',
  'anonymize',
  'transform',
  'load',
  'verify',
  'export-since',
] as const;
export type Lenh = (typeof LENH)[number];

export interface KetQua {
  ma_thoat: number;
  thong_bao: string;
}

export const CACH_DUNG = `Cách dùng: migrate <lệnh> [tham số]
  fake       --out <dir> [--khach 200] [--seed 42] [--thang 24] [--dinh-dang xlsx|csv] [--loi]
  extract    --in <file.xlsx | thư mục CSV> --out <dir> [--seq seq.csv]
  anonymize  --in <dir> --out <dir>          (env ANON_KEY, ANON_TEST_PASSWORD)
  transform  --in <dir> --out <dir> [--cho-phep-du-lieu-that]
  load       --in <thư mục transform> [--nguon <thư mục extract/anon>] [--cho-phep-du-lieu-that]   (env DATABASE_URL)
  verify     --in <thư mục transform> --nguon <thư mục extract/anon> [--mau 1] [--hom-nay yyyy-MM-dd]   (env DATABASE_URL)
  export-since   (S8)
Thư mục dữ liệu phải nằm ngoài repo.`;

export interface ThamSo {
  lenh: Lenh;
  co: Map<string, string | true>;
}

/** Tách `lệnh --khoa giá-trị --co`. */
export function phan_tich(tham_so: readonly string[]): ThamSo | KetQua {
  const lenh = tham_so[0];
  if (lenh === undefined) return { ma_thoat: 1, thong_bao: CACH_DUNG };
  if (!(LENH as readonly string[]).includes(lenh)) {
    return { ma_thoat: 1, thong_bao: `Lệnh không hợp lệ: ${lenh}\n${CACH_DUNG}` };
  }
  const co = new Map<string, string | true>();
  for (let i = 1; i < tham_so.length; i++) {
    const t = tham_so[i]!;
    if (!t.startsWith('--')) {
      return { ma_thoat: 1, thong_bao: `Tham số không hợp lệ: ${t}\n${CACH_DUNG}` };
    }
    const sau = tham_so[i + 1];
    if (sau !== undefined && !sau.startsWith('--')) {
      co.set(t.slice(2), sau);
      i++;
    } else co.set(t.slice(2), true);
  }
  return { lenh: lenh as Lenh, co };
}

export function la_ket_qua(x: ThamSo | KetQua): x is KetQua {
  return 'ma_thoat' in x;
}

export function chuoi(co: Map<string, string | true>, ten: string, mac_dinh?: string): string {
  const v = co.get(ten);
  if (typeof v === 'string') return v;
  if (mac_dinh !== undefined) return mac_dinh;
  throw new Error(`Thiếu --${ten}\n${CACH_DUNG}`);
}

export function so(co: Map<string, string | true>, ten: string, mac_dinh: number): number {
  const v = co.get(ten);
  if (v === undefined) return mac_dinh;
  const n = Number(v);
  if (!Number.isFinite(n) || n <= 0) throw new Error(`--${ten} phải là số dương`);
  return n;
}
