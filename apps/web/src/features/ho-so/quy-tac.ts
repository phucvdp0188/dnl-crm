/** Quy tắc thuần của màn Hồ sơ & dữ liệu (menu 22, K09): tab, nhãn, đọc dòng CSV thành thân yêu cầu API. */
import { phanTichTien } from '../../lib/dinh-dang';
import type { S } from '../../lib/kieu';

export const TAB_HO_SO = [
  { ma: 'chung-tu', nhan: 'Chứng từ & chữ ký số' },
  { ma: 'hoa-don', nhan: 'Hóa đơn tháng' },
  { ma: 'no-thue', nhan: 'Nợ thuế' },
  { ma: 'bao-hiem', nhan: 'Nợ BHXH & KPCĐ' },
  { ma: 'goi-hddt', nhan: 'Gói hóa đơn điện tử' },
  { ma: 'co-quan', nhan: 'Cơ quan quản lý' },
] as const;
export type TabHoSo = (typeof TAB_HO_SO)[number]['ma'];
export const docTab = (v: string | null): TabHoSo =>
  TAB_HO_SO.find((t) => t.ma === v)?.ma ?? 'chung-tu';

export const LOAI_THUE = [
  { ma: 'gtgt', nhan: 'GTGT' },
  { ma: 'tndn', nhan: 'TNDN' },
  { ma: 'tncn', nhan: 'TNCN' },
  { ma: 'ttdb', nhan: 'Tiêu thụ đặc biệt' },
  { ma: 'nha_thau', nhan: 'Nhà thầu' },
  { ma: 'khac', nhan: 'Khác' },
] as const;
export const KHOAN_BH = [
  { ma: 'bhxh_bhyt_bhtn', nhan: 'BHXH, BHYT, BHTN' },
  { ma: 'kinh_phi_cong_doan', nhan: 'Kinh phí công đoàn' },
] as const;
export const TT_NO = [
  { ma: 'con_no', nhan: 'Còn nợ' },
  { ma: 'da_nop_du', nhan: 'Đã nộp đủ' },
  { ma: 'da_chuyen_ky_sau', nhan: 'Đã chuyển kỳ sau' },
] as const;
export const MUC_HDDT = [
  { ma: 'het_so', nhan: 'Hết số' },
  { ma: 'duoi_10', nhan: 'Dưới 10 số' },
  { ma: 'duoi_20', nhan: 'Dưới 20 số' },
  { ma: 'duoi_50', nhan: 'Dưới 50 số' },
  { ma: 'con_du', nhan: 'Còn đủ' },
] as const;
export const TT_GOI = [
  { ma: 'dang_dung', nhan: 'Đang dùng' },
  { ma: 'ngung_dung', nhan: 'Ngừng dùng' },
] as const;

export const nhanTrong = (ds: readonly { ma: string; nhan: string }[], ma: string | null) =>
  ds.find((d) => d.ma === ma)?.nhan ?? (ma || '—');

/** Mức cảnh báo của gói: màu nhãn. */
export const mauMuc = (muc: string | null): 'xau' | 'canh' | 'tot' | 'thuong' =>
  muc === 'het_so' || muc === 'duoi_10'
    ? 'xau'
    : muc === 'duoi_20' || muc === 'duoi_50'
      ? 'canh'
      : muc === 'con_du'
        ? 'tot'
        : 'thuong';

// ── Đọc một ô ─────────────────────────────────────────────────────────────────────────────

export const KY_THUE = /^(\d{4}-(0[1-9]|1[0-2])|\d{4}-Q[1-4]|\d{4}|\d{4}-\d{2}-\d{2})$/;
export const KY_THANG = /^\d{4}-(0[1-9]|1[0-2])$/;

/** `yyyy-MM-dd` hoặc `d/M/yyyy`; ngày không có thật là lỗi. Rỗng → null. */
export function docNgay(s: string): string | null | 'loi' {
  const t = s.trim();
  if (!t) return null;
  let y: number, m: number, d: number;
  const a = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(t);
  const b = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(t);
  if (a) [y, m, d] = [Number(a[1]), Number(a[2]), Number(a[3])] as [number, number, number];
  else if (b) [d, m, y] = [Number(b[1]), Number(b[2]), Number(b[3])] as [number, number, number];
  else return 'loi';
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d)
    return 'loi';
  return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

type Rec = Record<string, string>;
export interface KetQuaDong<B> {
  /** Thân yêu cầu, chưa có `khach_hang_id` (nạp sau khi tra mã khách). */
  body: B | null;
  loi: string[];
  ma_khach: string;
}

/** Bộ đọc từng trường, gom lỗi theo tên cột. */
function doc(r: Rec) {
  const loi: string[] = [];
  const tienO = (c: string, batBuoc = false): number | null => {
    const v = (r[c] ?? '').trim();
    if (!v) {
      if (batBuoc) loi.push(`${c}: bắt buộc`);
      return null;
    }
    const p = phanTichTien(v);
    if (p.loi || p.gia_tri === null) {
      loi.push(`${c}: không phải số tiền hợp lệ`);
      return null;
    }
    return p.gia_tri;
  };
  const ngayO = (c: string, batBuoc = false): string | null => {
    const v = docNgay(r[c] ?? '');
    if (v === 'loi') {
      loi.push(`${c}: ngày phải dạng yyyy-MM-dd hoặc dd/MM/yyyy`);
      return null;
    }
    if (v === null && batBuoc) loi.push(`${c}: bắt buộc`);
    return v;
  };
  const chuO = (c: string): string | null => (r[c] ?? '').trim() || null;
  /** Nhận mã hoặc nhãn tiếng Việt (không phân biệt hoa thường). */
  const chonO = <T extends string>(
    c: string,
    ds: readonly { ma: T; nhan: string }[],
    batBuoc = false,
  ): T | null => {
    const v = (r[c] ?? '').trim().toLocaleLowerCase('vi');
    if (!v) {
      if (batBuoc) loi.push(`${c}: bắt buộc`);
      return null;
    }
    const d = ds.find((x) => x.ma === v || x.nhan.toLocaleLowerCase('vi') === v);
    if (!d) loi.push(`${c}: "${r[c]}" không hợp lệ (${ds.map((x) => x.ma).join(', ')})`);
    return d?.ma ?? null;
  };
  const kyO = (c: string, mau: RegExp): string | null => {
    const v = (r[c] ?? '').trim();
    if (!v) {
      loi.push(`${c}: bắt buộc`);
      return null;
    }
    if (!mau.test(v)) loi.push(`${c}: "${v}" không đúng dạng kỳ`);
    return v;
  };
  return { loi, tienO, ngayO, chuO, chonO, kyO };
}

const khachCua = (r: Rec) => (r['ma_khach'] ?? '').trim();
const them = <B extends object>(l: string[], ma: string, body: B): KetQuaDong<B> => ({
  body: l.length ? null : body,
  loi: ma ? l : ['ma_khach: bắt buộc', ...l],
  ma_khach: ma,
});

export type BodyNoThue = Omit<S['TaxDebtCreate'], 'khach_hang_id'>;
export const COT_NO_THUE = [
  'ma_khach',
  'loai_thue',
  'ky',
  'so_phai_nop',
  'so_da_nop',
  'tien_phat',
  'han_nop',
  'ghi_chu',
];
export function dongNoThue(r: Rec): KetQuaDong<BodyNoThue> {
  const d = doc(r);
  const loai = d.chonO('loai_thue', LOAI_THUE, true);
  const ky = d.kyO('ky', KY_THUE);
  const phai = d.tienO('so_phai_nop', true);
  const da = d.tienO('so_da_nop');
  const phat = d.tienO('tien_phat');
  const han = d.ngayO('han_nop');
  const ghi = d.chuO('ghi_chu');
  return them(d.loi, khachCua(r), {
    loai_thue: loai ?? 'khac',
    ky: ky ?? '',
    so_phai_nop: phai ?? 0,
    ...(da !== null ? { so_da_nop: da } : {}),
    ...(phat !== null ? { tien_phat: phat } : {}),
    ...(han ? { han_nop: han } : {}),
    ...(ghi ? { ghi_chu: ghi } : {}),
  });
}

export type BodyBaoHiem = Omit<S['InsuranceDebtCreate'], 'khach_hang_id' | 'khoan'> & {
  khoan?: S['InsuranceDebtCreate']['khoan'];
};
export const COT_BAO_HIEM = [
  'ma_khach',
  'ky',
  'khoan',
  'so_phai_nop',
  'so_da_nop',
  'so_lao_dong',
  'han_nop',
  'ky_truoc_no',
  'phat_sinh',
  'tien_lai',
  'so_thua',
  'quy_luong',
  'ma_don_vi',
  'ngay_thong_bao',
  'ghi_chu',
];
export function dongBaoHiem(r: Rec): KetQuaDong<BodyBaoHiem> {
  const d = doc(r);
  const ky = d.kyO('ky', KY_THANG);
  const khoan = d.chonO('khoan', KHOAN_BH);
  const phai = d.tienO('so_phai_nop', true);
  const o = {
    so_da_nop: d.tienO('so_da_nop'),
    so_lao_dong: d.tienO('so_lao_dong'),
    ky_truoc_no: d.tienO('ky_truoc_no'),
    phat_sinh: d.tienO('phat_sinh'),
    tien_lai: d.tienO('tien_lai'),
    so_thua: d.tienO('so_thua'),
    quy_luong: d.tienO('quy_luong'),
  };
  const han = d.ngayO('han_nop');
  const tb = d.ngayO('ngay_thong_bao');
  const dv = d.chuO('ma_don_vi');
  const ghi = d.chuO('ghi_chu');
  const co = Object.fromEntries(Object.entries(o).filter(([, v]) => v !== null));
  return them(d.loi, khachCua(r), {
    ky: ky ?? '',
    ...(khoan ? { khoan } : {}),
    so_phai_nop: phai ?? 0,
    ...co,
    ...(han ? { han_nop: han } : {}),
    ...(tb ? { ngay_thong_bao: tb } : {}),
    ...(dv ? { ma_don_vi: dv } : {}),
    ...(ghi ? { ghi_chu: ghi } : {}),
  });
}

export type BodyGoi = Omit<S['EinvoicePackageCreate'], 'khach_hang_id'>;
export const COT_GOI = [
  'ma_khach',
  'nha_cung_cap',
  'ky_hieu',
  'goi_so_luong',
  'ngay_mua',
  'so_da_dung_dau_ky',
  'trang_thai',
  'ghi_chu',
];
export function dongGoi(r: Rec): KetQuaDong<BodyGoi> {
  const d = doc(r);
  const sl = d.tienO('goi_so_luong', true);
  if (sl !== null && sl < 1) d.loi.push('goi_so_luong: phải từ 1');
  const ngay = d.ngayO('ngay_mua', true);
  const dau = d.tienO('so_da_dung_dau_ky');
  const tt = d.chonO('trang_thai', TT_GOI);
  const ncc = d.chuO('nha_cung_cap');
  const kh = d.chuO('ky_hieu');
  const ghi = d.chuO('ghi_chu');
  return them(d.loi, khachCua(r), {
    goi_so_luong: sl ?? 1,
    ngay_mua: ngay ?? '',
    ...(dau !== null ? { so_da_dung_dau_ky: dau } : {}),
    ...(tt ? { trang_thai: tt } : {}),
    ...(ncc ? { nha_cung_cap: ncc } : {}),
    ...(kh ? { ky_hieu: kh } : {}),
    ...(ghi ? { ghi_chu: ghi } : {}),
  });
}

/** Tên cột thiếu so với mẫu (file sai mẫu thì báo ngay, không báo từng dòng). */
export const cotThieu = (co: string[], can: string[], batBuoc: string[]) =>
  batBuoc.filter((c) => can.includes(c) && !co.includes(c));

/** Mẫu tải về: dòng tiêu đề và một dòng ví dụ (dữ liệu minh họa, không phải khách thật). */
export const MAU = {
  'no-thue': [COT_NO_THUE, ['KH0001', 'gtgt', '2026-Q3', '12000000', '0', '0', '2026-10-30', '']],
  'bao-hiem': [
    COT_BAO_HIEM,
    [
      'KH0001',
      '2026-11',
      'bhxh_bhyt_bhtn',
      '8500000',
      '0',
      '5',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
    ],
  ],
  'goi-hddt': [
    COT_GOI,
    ['KH0001', 'Nhà cung cấp A', '1C26TAA', '500', '2026-01-15', '0', 'dang_dung', ''],
  ],
} as const;
