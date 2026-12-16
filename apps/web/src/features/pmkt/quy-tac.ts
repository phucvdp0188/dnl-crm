/** Quy tắc thuần của màn Nhập liệu PMKT: lọc dòng, ký hiệu ô năm, form phần mềm. */
import { hoacNull } from '../../lib/dinh-dang';
import type { S } from '../../lib/kieu';

export const TAB_PMKT = [
  { ma: 'thang', nhan: 'Tháng' },
  { ma: 'nam', nhan: 'Năm' },
  { ma: 'nhan-vien', nhan: 'Nhân viên' },
  { ma: 'phan-mem', nhan: 'Phần mềm & phân quyền' },
] as const;
export type TabPmkt = (typeof TAB_PMKT)[number]['ma'];
export const docTab = (v: string | null): TabPmkt =>
  TAB_PMKT.find((t) => t.ma === v)?.ma ?? 'thang';

export interface LocKhach {
  q: string;
  nv: string;
}

/** Lọc theo tên hoặc mã khách và nhân viên. */
export function locKhach<T extends { ma_khach_hang: string; ten_khach_hang: string }>(
  rows: readonly T[],
  loc: LocKhach,
  nvCua: (r: T) => string | null,
): T[] {
  const q = loc.q.trim().toLocaleLowerCase('vi');
  return rows.filter(
    (r) =>
      (!loc.nv || nvCua(r) === loc.nv) &&
      (!q || `${r.ma_khach_hang} ${r.ten_khach_hang}`.toLocaleLowerCase('vi').includes(q)),
  );
}

/** Các nhân viên có trong danh sách, cho ô lọc. */
export function luaChonNhanVien<T>(
  rows: readonly T[],
  lay: (r: T) => [string | null, string | null],
): { ma: string; nhan: string }[] {
  const m = new Map<string, string>();
  for (const r of rows) {
    const [ma, ten] = lay(r);
    if (ma) m.set(ma, ten ?? ma);
  }
  return [...m]
    .map(([ma, nhan]) => ({ ma, nhan }))
    .sort((a, b) => a.nhan.localeCompare(b.nhan, 'vi'));
}

type St = S['AccountingCell']['st'];

/** Ký hiệu một ô tháng trong bảng năm; nhãn đầy đủ lấy từ `O_THANG`. */
export const KY_HIEU_THANG: Record<St, string> = {
  khoa: '🔒',
  done: '✓',
  late: '✓!',
  wait: '…',
  sua: '✎',
  ret: '↩',
  over: '!',
  doing: '●',
  todo: '○',
  kps: '0',
  none: '–',
};

export const CUOI_NAM: Record<'done' | 'over' | 'doing', string> = {
  done: 'Xong',
  over: 'Quá hạn',
  doing: 'Đang làm',
};

export const demCo = (x: { xong: number; tong: number } | null) =>
  x && x.tong ? `${x.xong}/${x.tong}` : '—';

/* ============ Phần mềm & phân quyền ============ */

export const PHAN_QUYEN = [
  { cot: 'pq_tai_khoan_rieng', nhan: 'Tài khoản riêng từng người' },
  { cot: 'pq_quan_ly_khoa_so', nhan: 'Quản lý khóa sổ' },
  { cot: 'pq_doi_mk_quan_tri', nhan: 'Đổi mật khẩu quản trị' },
  { cot: 'pq_khach_chi_xem', nhan: 'Khách chỉ được xem' },
  { cot: 'pq_khoa_nv_nghi', nhan: 'Khóa tài khoản người đã nghỉ' },
] as const;

export const NGUON_HAN: Record<string, string> = {
  khai_bao: 'khai báo',
  dich_vu_co_han: 'theo dịch vụ có hạn',
};

export function tuPhanMem(x: S['AccountingSoftwareInfo'] | null) {
  return {
    phan_mem: x?.phan_mem ?? '',
    hinh_thuc: x?.hinh_thuc ?? '',
    ten_csdl: x?.ten_csdl ?? '',
    han_ban_quyen: x?.han_ban_quyen ?? '',
    pq_tai_khoan_rieng: x?.pq_tai_khoan_rieng ?? '',
    pq_quan_ly_khoa_so: x?.pq_quan_ly_khoa_so ?? '',
    pq_doi_mk_quan_tri: x?.pq_doi_mk_quan_tri ?? '',
    pq_khach_chi_xem: x?.pq_khach_chi_xem ?? '',
    pq_khoa_nv_nghi: x?.pq_khoa_nv_nghi ?? '',
    ngay_sao_luu: x?.ngay_sao_luu ?? '',
    che_do_kt: x?.che_do_kt ?? '',
    tai_khoan: x?.tai_khoan ?? [],
    tk_chi_tiet: dongChiTiet(x?.tk_chi_tiet ?? {}),
    tk_doi_chieu: x?.tk_doi_chieu ?? [],
    ghi_chu: x?.ghi_chu ?? '',
  };
}
export type FormPhanMem = ReturnType<typeof tuPhanMem>;

export const dongChiTiet = (m: Record<string, string>) =>
  Object.entries(m)
    .map(([so, ten]) => `${so}: ${ten}`)
    .join('\n');

/** Mỗi dòng `số: tên`; dòng thiếu số hoặc tên thì trả dòng đó để báo lỗi. */
export function docChiTiet(s: string): { tk: Record<string, string> } | { loi: string } {
  const tk: Record<string, string> = {};
  for (const dong of s.split('\n').map((x) => x.trim())) {
    if (!dong) continue;
    const m = /^([^:\s]+)\s*:\s*(.+)$/.exec(dong);
    if (!m) return { loi: `Tài khoản chi tiết phải theo dạng "số: tên": ${dong}` };
    tk[m[1]!] = m[2]!.trim();
  }
  return { tk };
}

export function bodyPhanMem(v: FormPhanMem): S['AccountingSoftwarePatch'] {
  const ct = docChiTiet(v.tk_chi_tiet);
  return {
    phan_mem: v.phan_mem || null,
    hinh_thuc: v.hinh_thuc || null,
    ten_csdl: hoacNull(v.ten_csdl),
    han_ban_quyen: v.han_ban_quyen || null,
    pq_tai_khoan_rieng: v.pq_tai_khoan_rieng || null,
    pq_quan_ly_khoa_so: v.pq_quan_ly_khoa_so || null,
    pq_doi_mk_quan_tri: v.pq_doi_mk_quan_tri || null,
    pq_khach_chi_xem: v.pq_khach_chi_xem || null,
    pq_khoa_nv_nghi: v.pq_khoa_nv_nghi || null,
    ngay_sao_luu: v.ngay_sao_luu || null,
    che_do_kt: v.che_do_kt || null,
    tai_khoan: [...v.tai_khoan].sort(),
    tk_chi_tiet: 'tk' in ct ? ct.tk : {},
    tk_doi_chieu: v.tk_doi_chieu.filter((t) => v.tai_khoan.includes(t)),
    ghi_chu: hoacNull(v.ghi_chu),
  };
}
