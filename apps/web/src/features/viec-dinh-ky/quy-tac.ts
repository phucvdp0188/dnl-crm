/** Quy tắc thuần của các màn việc định kỳ: quyền tab và chuyển giữa ô nhập với body của API. */
import { khong_dau } from '../../components/tim-nhanh-loc';
import { hoacNull, ngay } from '../../lib/dinh-dang';
import { bodyMauEmail, tuMauEmail } from '../email-khach/quy-tac';
import type { S } from '../../lib/kieu';
import type { Me } from '../../lib/phien';
import { laTep, tachTep } from '../../lib/tai-len';

/** Như `mangCua` của API: Admin, khách, nhà cung cấp không bị giới hạn mảng. */
export function mangRieng(me: {
  vai_tro: { code: string };
  mang: string;
}): 'ke_toan' | 'phap_ly' | null {
  if (['AD', 'KH', 'NCC'].includes(me.vai_tro.code)) return null;
  return me.mang === 'ke_toan' || me.mang === 'phap_ly' ? me.mang : null;
}

export function tabViecDinhKy(me: Pick<Me, 'vai_tro' | 'mang' | 'permissions'>) {
  const mang = mangRieng(me);
  return [
    { href: '/compliance-calendar', ten: 'Lịch nghĩa vụ', hien: true },
    { href: '/task-templates', ten: 'Mẫu việc', hien: true },
    {
      href: '/recurring-tasks',
      ten: 'Sinh việc',
      hien: me.permissions.includes('CAIDAT') && mang === null,
    },
    {
      href: '/document-checklists',
      ten: 'Chứng từ',
      hien: me.permissions.includes('KH_XEM') && mang !== 'phap_ly',
    },
    {
      href: '/document-receipts',
      ten: 'Nhận chứng từ',
      hien: me.permissions.includes('KH_XEM') && mang !== 'phap_ly',
    },
  ].filter((t) => t.hien);
}

/** `2026-03-20` → `20/03`. */
export const ngayThang = (v: string) => ngay(v).slice(0, 5);

/** Mỗi dòng một mục, bỏ dòng trống. */
export const tachDong = (s: string) =>
  s
    .split('\n')
    .map((x) => x.trim())
    .filter(Boolean);

const soHoacNull = (s: string) => (s.trim() ? Number(s) : null);
const chuoi = (v: string | number | null | undefined) => (v == null ? '' : String(v));

// ── Mẫu việc ─────────────────────────────────────────────────────────────────────────────
type ChuKyMau = S['TaskTemplateCreate']['chu_ky'];

export function tuMau(m?: S['TaskTemplate']) {
  return {
    ten_viec: m?.ten_viec ?? '',
    chu_ky: (m?.chu_ky ?? 'thang') as ChuKyMau,
    thang_sinh: chuoi(m?.thang_sinh),
    ngay_sinh: chuoi(m?.ngay_sinh),
    han_ngay: chuoi(m?.han_ngay),
    han_cong_thang: chuoi(m?.han_cong_thang),
    ap_dung_dich_vu: m?.ap_dung_dich_vu ?? [],
    ap_dung_ky_ke_khai: chuoi(m?.ap_dung_ky_ke_khai),
    ap_dung_linh_vuc: m?.ap_dung_linh_vuc ?? [],
    ap_dung_lao_dong: m?.ap_dung_lao_dong ?? false,
    chi_khach: m?.chi_khach ?? [],
    loai_bc: m?.loai_bc ?? '',
    sinh_ho_so_chung_tu: m?.sinh_ho_so_chung_tu ?? false,
    uu_tien: chuoi(m?.uu_tien),
    danh_muc: m?.danh_muc ?? '',
    checklist: (m?.checklist ?? []).join('\n'),
    lich_nghia_vu_id: m?.lich_nghia_vu_id ?? '',
    kich_hoat: m?.kich_hoat ?? true,
    ...tuMauEmail(m),
  };
}
export type FormMauViec = ReturnType<typeof tuMau>;

export function bodyMau(v: FormMauViec): S['TaskTemplateCreate'] {
  return {
    ten_viec: v.ten_viec.trim(),
    chu_ky: v.chu_ky,
    thang_sinh: soHoacNull(v.thang_sinh),
    ngay_sinh: soHoacNull(v.ngay_sinh),
    han_ngay: soHoacNull(v.han_ngay),
    han_cong_thang: soHoacNull(v.han_cong_thang),
    ap_dung_dich_vu: v.ap_dung_dich_vu,
    ap_dung_ky_ke_khai: (v.ap_dung_ky_ke_khai ||
      null) as S['TaskTemplateCreate']['ap_dung_ky_ke_khai'],
    ap_dung_linh_vuc: v.ap_dung_linh_vuc,
    ap_dung_lao_dong: v.ap_dung_lao_dong,
    chi_khach: v.chi_khach,
    loai_bc: hoacNull(v.loai_bc),
    // API chỉ cho mẫu chu kỳ tháng sinh hồ sơ chứng từ.
    sinh_ho_so_chung_tu: v.chu_ky === 'thang' && v.sinh_ho_so_chung_tu,
    uu_tien: (v.uu_tien || null) as S['TaskTemplateCreate']['uu_tien'],
    danh_muc: hoacNull(v.danh_muc),
    checklist: tachDong(v.checklist),
    lich_nghia_vu_id: v.lich_nghia_vu_id || null,
    kich_hoat: v.kich_hoat,
    ...bodyMauEmail(v),
  };
}

/** Hạn của mẫu, đọc cho người: sự vụ tính số ngày, định kỳ tính ngày trong tháng. */
export function moTaHan(
  m: Pick<S['TaskTemplate'], 'chu_ky' | 'han_ngay' | 'han_cong_thang' | 'thang_sinh'>,
): string {
  if (m.chu_ky === 'su_vu') return m.han_ngay == null ? '—' : `${m.han_ngay} ngày xử lý`;
  const them = m.han_cong_thang ? `, cộng ${m.han_cong_thang} tháng` : '';
  const sinh = m.chu_ky === 'nam' ? ` · sinh việc tháng ${m.thang_sinh ?? 1}` : '';
  // Để trống thì domain lấy ngày 28.
  return `ngày ${m.han_ngay ?? 28}${them}${sinh}`;
}

// ── Lịch nghĩa vụ ────────────────────────────────────────────────────────────────────────
/** `"1, 4,7"` → `[1,4,7]`; có phần tử không phải tháng thì `null`. */
export function docThang(s: string): number[] | null {
  const ds = s.split(/[,;\s]+/).filter(Boolean);
  return ds.every((x) => /^([1-9]|1[0-2])$/.test(x)) ? ds.map(Number) : null;
}

/** `"20"`, `"5,10"`, `"cuối"` → mảng của API; sai thì `null`. */
export function docNgayHan(s: string): string[] | null {
  const ds = s
    .split(/[,;\s]+/)
    .filter(Boolean)
    .map((x) => (/^cu(ố|o)i$/i.test(x.normalize('NFC')) ? 'cuoi' : x));
  return ds.length && ds.every((x) => /^(cuoi|[1-9]|[12]\d|3[01])$/.test(x)) ? ds : null;
}

export const hienNgayHan = (ds: readonly string[]) =>
  ds.map((x) => (x === 'cuoi' ? 'cuối' : x)).join(', ');

type Lich = S['ComplianceItem'];

export function tuLich(r?: Lich) {
  return {
    loai: (r?.loai ?? 'phap_luat') as S['ComplianceItemCreate']['loai'],
    chu_ky: (r?.chu_ky ?? 'thang') as S['ComplianceItemCreate']['chu_ky'],
    mang: r?.mang ?? '',
    ten_viec: r?.ten_viec ?? '',
    thang: (r?.thang ?? []).join(', '),
    ngay: hienNgayHan(r?.ngay ?? []),
    khong_lui: r?.khong_lui ?? false,
    nam_tu: chuoi(r?.nam_tu),
    nam_den: chuoi(r?.nam_den),
    ap_dung: r?.ap_dung ?? '',
    can_cu: r?.can_cu ?? '',
    huong_dan: r?.huong_dan ?? '',
    link: r?.link ?? '',
    phu_trach: r?.phu_trach ?? '',
    thu_tu: chuoi(r?.thu_tu),
  };
}
export type FormLichNghiaVu = ReturnType<typeof tuLich>;

export function kiemLich(v: FormLichNghiaVu): string | null {
  if (!docThang(v.thang)) return 'Tháng hạn là các số từ 1 đến 12, cách nhau bằng dấu phẩy.';
  if (!docNgayHan(v.ngay))
    return 'Ngày hạn là số từ 1 đến 31 hoặc "cuối", cách nhau bằng dấu phẩy.';
  return null;
}

/** Gọi sau `kiemLich`. Không gửi `kich_hoat`: API không liệt kê dòng đã tắt để bật lại. */
export function bodyLich(v: FormLichNghiaVu): S['ComplianceItemCreate'] {
  return {
    loai: v.loai,
    chu_ky: v.chu_ky,
    mang: v.mang || null,
    ten_viec: v.ten_viec.trim(),
    thang: docThang(v.thang) ?? [],
    ngay: docNgayHan(v.ngay) ?? [],
    khong_lui: v.khong_lui,
    nam_tu: soHoacNull(v.nam_tu),
    nam_den: soHoacNull(v.nam_den),
    ap_dung: hoacNull(v.ap_dung),
    can_cu: hoacNull(v.can_cu),
    huong_dan: hoacNull(v.huong_dan),
    link: hoacNull(v.link),
    phu_trach: hoacNull(v.phu_trach),
    thu_tu: soHoacNull(v.thu_tu),
  };
}

// ── Sinh việc ────────────────────────────────────────────────────────────────────────────
export interface ThamSoSinh {
  ngay: string;
  boQua: boolean;
  mau: readonly string[];
  khach: readonly string[];
  nhanVien: string;
}

/** Bộ lọc để trống nghĩa là tất cả, nên không gửi. */
export function bodySinh(t: ThamSoSinh): S['RecurringRun'] {
  return {
    ngay: t.ngay,
    ...(t.boQua ? { bo_qua_ngay_sinh: true } : {}),
    ...(t.mau.length ? { mau_ids: [...t.mau] } : {}),
    ...(t.khach.length ? { khach_hang_ids: [...t.khach] } : {}),
    ...(t.nhanVien ? { nhan_vien_id: t.nhanVien } : {}),
  };
}

export const LY_DO_MAU: Record<NonNullable<S['RecurringTemplateSummary']['ly_do']>, string> = {
  mau_tat: 'Mẫu đang tắt',
  chua_toi_ngay: 'Chưa tới ngày sinh việc',
  khong_phai_thang_sinh: 'Không phải tháng sinh việc',
};

// ── Chứng từ ─────────────────────────────────────────────────────────────────────────────
type ChungTu = S['DocumentChecklist'];

export function tuChungTu(r?: ChungTu) {
  return {
    trang_thai: (r?.trang_thai ?? 'chua_nhan') as S['TrangThaiChungTu'],
    ngay_nhan: r?.ngay_nhan ?? '',
    link_file: r?.link_file ?? '',
    ghi_chu: r?.ghi_chu ?? '',
  };
}
export type FormChungTu = ReturnType<typeof tuChungTu>;

export function kiemChungTu(v: FormChungTu): string | null {
  return tachDong(v.link_file).every((l) => laTep(l) || /^https?:\/\/\S+$/i.test(l))
    ? null
    : 'Mỗi dòng là một đường dẫn bắt đầu bằng http:// hoặc https://.';
}

/** Vừa thêm file cho mục chưa nhận hoặc thiếu thì chọn sẵn "Đã nhận"; người dùng đổi lại được. */
export function doiFileChungTu(v: FormChungTu, link_file: string): FormChungTu {
  const so = (s: string) => tachTep(s).tep.length;
  const nhan =
    so(link_file) > so(v.link_file) && (v.trang_thai === 'chua_nhan' || v.trang_thai === 'thieu');
  return { ...v, link_file, trang_thai: nhan ? 'da_nhan' : v.trang_thai };
}

export function bodyChungTu(v: FormChungTu): S['DocumentChecklistUpdate'] {
  return {
    trang_thai: v.trang_thai,
    ngay_nhan: v.ngay_nhan || null,
    link_file: tachDong(v.link_file).join('\n') || null,
    ghi_chu: hoacNull(v.ghi_chu),
  };
}

// ── Lịch nghĩa vụ: tìm, chế độ xem, lý do lùi hạn ───────────────────────────────────────

type Dong = S['ComplianceCalendar']['rows'][number];

export function timLich(rows: Dong[], tim: string): Dong[] {
  const q = khong_dau(tim);
  if (!q) return rows;
  return rows.filter((r) =>
    khong_dau([r.code, r.ten_viec, r.can_cu, r.ap_dung].filter(Boolean).join(' ')).includes(q),
  );
}

export interface HanViec {
  /** Khóa của dòng bảng: một việc có nhiều hạn trong năm. */
  id: string;
  viec: Dong;
  /** Hạn áp dụng và hạn gốc theo quy tắc, do API tính. */
  han: string;
  goc: string;
}

/** Mỗi hạn một dòng, xếp theo hạn áp dụng. */
export const cacHan = (rows: Dong[]): HanViec[] =>
  rows
    .flatMap((viec) =>
      viec.han.map((h) => ({
        id: `${viec.id}-${h.goc}`,
        viec,
        han: h.han,
        goc: h.goc,
      })),
    )
    .sort((a, b) => a.han.localeCompare(b.han) || a.viec.code.localeCompare(b.viec.code));

export const hanTrongKhoang = (ds: HanViec[], tu: string, den: string) =>
  ds.filter((x) => x.han >= tu && x.han <= den);

export function congNgay(ngayGoc: string, so: number): string {
  const d = new Date(`${ngayGoc}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + so);
  return d.toISOString().slice(0, 10);
}

export function khoangThang(nam: number, thang: number): [string, string] {
  const cuoi = new Date(Date.UTC(nam, thang, 0)).toISOString().slice(0, 10);
  return [`${cuoi.slice(0, 8)}01`, cuoi];
}

/**
 * Các năm phải tải để đủ hạn trong khoảng. Lịch năm xếp theo hạn gốc, nên hạn cuối tháng 12 bị lùi sang
 * tháng 1 nằm ở lịch năm trước.
 */
export function namCan(tu: string, den: string): number[] {
  const dau = Number(congNgay(tu, -31).slice(0, 4));
  const cuoi = Number(den.slice(0, 4));
  return Array.from({ length: cuoi - dau + 1 }, (_, i) => dau + i);
}

const THU_NGHI: Record<number, string> = { 0: 'Chủ nhật', 6: 'thứ Bảy' };

/**
 * Vì sao hạn áp dụng khác hạn gốc: kể từng ngày nghỉ đã nhảy qua. Web chỉ giải thích, không tính hạn.
 * `ngayLe` là ngày lễ API đã dùng; `tenLe` là mô tả (nếu có).
 */
export function lyDoHan(
  x: Pick<HanViec, 'han' | 'goc'> & { viec: Pick<Dong, 'khong_lui'> },
  ngayLe: ReadonlySet<string>,
  tenLe: ReadonlyMap<string, string>,
): string | null {
  const nghi = (d: string) => {
    if (ngayLe.has(d)) return tenLe.get(d) || 'ngày lễ';
    return THU_NGHI[new Date(`${d}T00:00:00Z`).getUTCDay()] ?? null;
  };
  if (x.viec.khong_lui) return nghi(x.goc) ? `Không lùi theo quy tắc riêng (${nghi(x.goc)})` : null;
  if (x.han === x.goc) return null;
  const qua: string[] = [];
  // Chặn vòng lặp: không đợt nghỉ nào dài tới một tháng.
  for (let d = x.goc, i = 0; d < x.han && i < 31; d = congNgay(d, 1), i += 1) {
    const ten = nghi(d);
    if (ten) qua.push(`${ngayThang(d)} là ${ten}`);
  }
  return qua.join(', ') || 'Trùng ngày nghỉ';
}
