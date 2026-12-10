/** [cột nguồn, cột đích | null, kiểu đích | null, quy tắc] */
export type CotSpec = readonly [string, string | null, string | null, string];

/** Cách tách cột nguồn của bảng con. */
export type DangCon =
  /** Mảng JSON object (`BaoGia.ChiTiet`). Khóa không có trong spec → cột `*` (jsonb). */
  | 'json_mang'
  /** Chuỗi `"MaCN:số tiền, …"` (`ThanhToan.DanhSachCN`). */
  | 'cap_ma_tien'
  /** Mảng JSON các mã (`DuAn.DongDon`); cột `*` là phần tử. */
  | 'mang_ma'
  /** Checklist `[{t, x, u, at}]`, không phải JSON thì mỗi dòng một mục (`Tasks.js:cl_parse_`). */
  | 'checklist'
  /** Chuỗi mã khoản nợ `"NT000001,NB000002"` (`CongViec.MaNo`) → (loại, khóa). */
  | 'khoan_no';

export interface BangConSpec {
  readonly dich: string;
  /** Cột nguồn của bảng cha chứa dữ liệu con. */
  readonly nguon: string;
  /** Cột khóa ngoại trỏ về bảng cha. */
  readonly cha: string;
  readonly dang: DangCon;
  readonly cot: readonly CotSpec[];
}

export interface BangSpec {
  readonly sheet: string;
  /** `schema.bang` đích. */
  readonly dich: string;
  /** Cột khóa của sheet → `code`. */
  readonly khoa: string;
  readonly tien_to: string;
  readonly do_dem: number;
  readonly cot: readonly CotSpec[];
  readonly con?: readonly BangConSpec[];
}
