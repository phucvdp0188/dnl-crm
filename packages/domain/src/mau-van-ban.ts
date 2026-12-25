/**
 * Mẫu văn bản (S55, K14). Cú pháp giữ nguyên của hệ cũ (`Docs.js` đầu file) để ETL `CH_MauVanBan`
 * chuyển nguyên văn `NoiDung`; đổi mẫu chỉ là sửa dữ liệu, không sửa mã.
 *
 *   # Tiêu đề lớn    ## Tiêu đề mục    ### Tiêu đề nhỏ
 *   > Căn giữa       >> Căn phải       - Gạch đầu dòng     1. Đoạn đánh số
 *   **đậm**  *nghiêng*   {{BienSo}} = dữ liệu tự điền
 *   ?{{Bien}} nội dung   → dòng chỉ hiện khi Bien có giá trị
 *   ?{{Bien}}[đoạn]      → đoạn (trong dòng) chỉ hiện khi Bien có giá trị
 *   [QUOC_HIEU] [BANG_DICH_VU] [KY_TEN: Nhãn trái = Tên | Nhãn phải = Tên] [NGAT_TRANG] …
 *
 * Thuần: không I/O, không HTML thô, không chạy mã. Biến lạ cho giá trị rỗng (báo ở `kiem_mau`).
 */
import { LoiNghiepVu } from './loi.js';

export const MAU_NOI_DUNG_TOI_DA = 45_000;

/** Khối mà bộ dựng PDF vẽ được. */
export const KHOI_HO_TRO = [
  'DAU_TRANG',
  'QUOC_HIEU',
  'BEN_BAN',
  'BEN_MUA',
  'BEN_A',
  'BEN_B',
  'BANG_DICH_VU',
  'BANG_NCC_THU',
  'BANG_BAC_THANG',
  'HO_SO_CAN_CUNG_CAP',
  'KY_TEN',
  'NGAT_TRANG',
  'NOI_DUNG_PHU_LUC',
  'KINH_GUI',
  'TIEN_DO_THANH_TOAN',
  'TIEN_DO_THUC_HIEN',
  'QR_THANH_TOAN',
  'DAU_HD',
  'BEN_HD',
  'PHAM_VI_HD',
  'MUC',
  'DOAN',
  'LUU_Y',
  'PHAM_VI',
  'HO_SO_BANG',
  'DAU_BG_TH',
  'KHUNG_BG_TH',
  'MUC_LM',
  'BANG_BG_TH',
  'KY_BG_TH',
] as const;

/**
 * Khối có trong mẫu hệ cũ nhưng hệ mới chưa vẽ (mẫu với đối tác gửi dịch vụ): vẫn nhận (để ETL
 * không hỏng), PDF in dòng đỏ tại chỗ và `kiem_mau` báo trong `canh_bao`.
 */
export const KHOI_CHUA_HO_TRO = ['BANG_KHACH_CUOI', 'DOI_SOAT', 'TT_DOI_TAC'] as const;

const KHOI_BIET = new Set<string>([...KHOI_HO_TRO, ...KHOI_CHUA_HO_TRO]);
const KHOI_HO_TRO_SET = new Set<string>(KHOI_HO_TRO);

export interface Doan {
  text: string;
  dam?: boolean;
  nghieng?: boolean;
}

export type KieuDong = 'h1' | 'h2' | 'h3' | 'giua' | 'phai' | 'gach' | 'doan';

export type DongVanBan =
  { kieu: KieuDong; doan: Doan[] } | { kieu: 'khoi'; ten: string; tham_so: string };

/** Một dòng đã bóc cú pháp, chưa thay biến. */
interface DongTho {
  /** Điều kiện cả dòng: tên biến. */
  neu: string | null;
  kieu: KieuDong | 'khoi';
  noi_dung: string;
  khoi?: { ten: string; tham_so: string };
}

const RE_DIEU_KIEN_DONG = /^\?\{\{(\w+)\}\}\s+(.*)$/;
const RE_KHOI = /^\[([A-Z][A-Z0-9_]*)(?::\s*(.*))?\]$/;
const RE_BIEN = /\{\{(\w+)\}\}/g;
const RE_DOAN_DIEU_KIEN = /\?\{\{(\w+)\}\}\[((?:[^[\]]|\{\{\w+\}\})*)\]/g;

function phan_loai(dong: string): DongTho {
  let neu: string | null = null;
  let s = dong;
  const dk = RE_DIEU_KIEN_DONG.exec(s);
  if (dk) {
    neu = dk[1]!;
    s = dk[2]!;
  }
  const kh = RE_KHOI.exec(s.trim());
  if (kh) {
    return {
      neu,
      kieu: 'khoi',
      noi_dung: '',
      khoi: { ten: kh[1]!, tham_so: (kh[2] ?? '').trim() },
    };
  }
  const dau: [string, KieuDong][] = [
    ['### ', 'h3'],
    ['## ', 'h2'],
    ['# ', 'h1'],
    ['>> ', 'phai'],
    ['> ', 'giua'],
    ['- ', 'gach'],
  ];
  for (const [tien_to, kieu] of dau) {
    if (s.startsWith(tien_to)) return { neu, kieu, noi_dung: s.slice(tien_to.length) };
  }
  return { neu, kieu: 'doan', noi_dung: s };
}

function tach_dong(noi_dung: string): DongTho[] {
  return noi_dung
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((d) => d.replace(/\s+$/, ''))
    .filter((d) => d.trim() !== '')
    .map(phan_loai);
}

/** `**đậm**` và `*nghiêng*`; ký tự `*` lẻ giữ nguyên. Không thay biến ở đây. */
export function tach_doan(s: string): Doan[] {
  const out: Doan[] = [];
  const re = /\*\*(.+?)\*\*|\*(.+?)\*/g;
  let cuoi = 0;
  for (let m = re.exec(s); m; m = re.exec(s)) {
    if (m.index > cuoi) out.push({ text: s.slice(cuoi, m.index) });
    if (m[1] !== undefined) out.push({ text: m[1], dam: true });
    else out.push({ text: m[2]!, nghieng: true });
    cuoi = m.index + m[0].length;
  }
  if (cuoi < s.length) out.push({ text: s.slice(cuoi) });
  return out;
}

const co_gia_tri = (bien: Readonly<Record<string, string>>, ten: string) =>
  (bien[ten] ?? '').trim() !== '';

const thay_bien = (s: string, bien: Readonly<Record<string, string>>) =>
  s.replace(RE_BIEN, (_, ten: string) => bien[ten] ?? '');

export interface KetQuaKiemMau {
  /** Lỗi chặn lưu. */
  loi: string[];
  /** Không chặn: khối chưa vẽ được. */
  canh_bao: string[];
  /** Tên biến có trong mẫu (không trùng, theo thứ tự xuất hiện). */
  bien: string[];
}

export const cau_khoi_chua_ve = (ten: string) =>
  `Khối [${ten}] chưa được vẽ: văn bản in dòng báo thiếu tại chỗ này.`;

/** Kiểm khi lưu mẫu. Biến lạ không phải lỗi: dữ liệu quyết định giá trị. */
export function kiem_mau(noi_dung: string): KetQuaKiemMau {
  const loi: string[] = [];
  const canh_bao: string[] = [];
  if (!noi_dung.trim()) loi.push('Nội dung mẫu đang trống.');
  if (noi_dung.length > MAU_NOI_DUNG_TOI_DA) {
    loi.push(`Nội dung mẫu quá dài (tối đa ${MAU_NOI_DUNG_TOI_DA} ký tự).`);
  }
  const bien = new Set<string>();
  for (const m of noi_dung.matchAll(RE_BIEN)) bien.add(m[1]!);
  for (const m of noi_dung.matchAll(/\?\{\{(\w+)\}\}/g)) bien.add(m[1]!);
  if (/\{\{(?!\w+\}\})/.test(noi_dung) || /\{\{\w+(?!\w|\}\})/.test(noi_dung)) {
    loi.push('Có dấu {{ không đóng đúng dạng {{TenBien}}.');
  }
  const khoi_canh_bao = new Set<string>();
  for (const [i, d] of tach_dong(noi_dung).entries()) {
    if (d.kieu !== 'khoi') continue;
    const ten = d.khoi!.ten;
    if (!KHOI_BIET.has(ten))
      loi.push(`Dòng ${i + 1}: khối [${ten}] không có trong danh sách khối.`);
    else if (!KHOI_HO_TRO_SET.has(ten)) khoi_canh_bao.add(ten);
  }
  for (const ten of khoi_canh_bao) {
    canh_bao.push(cau_khoi_chua_ve(ten));
  }
  return { loi, canh_bao, bien: [...bien] };
}

/** Lưu mẫu: ném `LoiNghiepVu` nếu có lỗi chặn. */
export function bao_dam_mau_hop_le(noi_dung: string): KetQuaKiemMau {
  const kq = kiem_mau(noi_dung);
  if (kq.loi.length) throw new LoiNghiepVu('mau_van_ban_loi', kq.loi.join(' '));
  return kq;
}

/**
 * Dựng văn bản: bỏ dòng/đoạn có điều kiện thiếu biến, thay biến, tách đậm/nghiêng.
 * Giá trị biến không bị phân tích lại (một biến chứa `*` hay `{{X}}` được giữ nguyên chữ).
 */
export function dung_van_ban(
  noi_dung: string,
  bien: Readonly<Record<string, string>>,
): DongVanBan[] {
  const out: DongVanBan[] = [];
  for (const d of tach_dong(noi_dung)) {
    if (d.neu && !co_gia_tri(bien, d.neu)) continue;
    if (d.kieu === 'khoi') {
      out.push({
        kieu: 'khoi',
        ten: d.khoi!.ten,
        tham_so: thay_bien(d.khoi!.tham_so, bien),
      });
      continue;
    }
    const sau_dk = d.noi_dung.replace(RE_DOAN_DIEU_KIEN, (_, ten: string, doan: string) =>
      co_gia_tri(bien, ten) ? doan : '',
    );
    const doan = tach_doan(sau_dk)
      .map((p) => ({ ...p, text: thay_bien(p.text, bien) }))
      .filter((p) => p.text !== '');
    out.push({ kieu: d.kieu, doan });
  }
  return out;
}

export interface BenKy {
  nhan: string;
  ten: string;
}

/** `[KY_TEN: Nhãn trái = Tên | Nhãn phải = Tên]`; không tham số thì hai bên A, B để trống tên. */
export function tach_ky_ten(tham_so: string): BenKy[] {
  if (!tham_so.trim())
    return [
      { nhan: 'ĐẠI DIỆN BÊN A', ten: '' },
      { nhan: 'ĐẠI DIỆN BÊN B', ten: '' },
    ];
  return tham_so
    .split('|')
    .map((p) => {
      const i = p.indexOf('=');
      return i < 0
        ? { nhan: p.trim(), ten: '' }
        : { nhan: p.slice(0, i).trim(), ten: p.slice(i + 1).trim() };
    })
    .filter((b) => b.nhan || b.ten)
    .slice(0, 4);
}

const CHU_SO = ['không', 'một', 'hai', 'ba', 'bốn', 'năm', 'sáu', 'bảy', 'tám', 'chín'];

function doc_ba_so(n: number, day_du: boolean): string {
  const tram = Math.floor(n / 100);
  const chuc = Math.floor((n % 100) / 10);
  const dv = n % 10;
  const p: string[] = [];
  if (tram > 0 || day_du) p.push(`${CHU_SO[tram]} trăm`);
  if (chuc > 1) p.push(`${CHU_SO[chuc]} mươi`);
  else if (chuc === 1) p.push('mười');
  else if (tram > 0 || day_du) if (dv > 0) p.push('lẻ');
  if (dv > 0) {
    if (dv === 1 && chuc > 1) p.push('mốt');
    else if (dv === 5 && chuc > 0) p.push('lăm');
    else p.push(CHU_SO[dv]!);
  }
  return p.join(' ');
}

/** Số tiền nguyên → chữ ("một triệu hai trăm nghìn đồng"). Số âm: "âm …". */
export function so_tien_thanh_chu(n: number): string {
  if (!Number.isFinite(n)) return '';
  const so = Math.round(Math.abs(n));
  if (so === 0) return 'không đồng';
  const bac = ['', 'nghìn', 'triệu', 'tỷ', 'nghìn tỷ', 'triệu tỷ'];
  const nhom: number[] = [];
  let r = so;
  while (r > 0) {
    nhom.push(r % 1000);
    r = Math.floor(r / 1000);
  }
  const p: string[] = [];
  for (let i = nhom.length - 1; i >= 0; i--) {
    const g = nhom[i]!;
    if (g === 0) continue;
    const day_du = i < nhom.length - 1;
    p.push(`${doc_ba_so(g, day_du)}${bac[i] ? ' ' + bac[i] : ''}`);
  }
  const chu = `${p.join(' ').replace(/\s+/g, ' ').trim()} đồng`;
  return `${n < 0 ? 'âm ' : ''}${chu.charAt(0).toLowerCase()}${chu.slice(1)}`;
}

/** Chữ cái đầu viết hoa, dùng cho "Bằng chữ". */
export const viet_hoa_chu_dau = (s: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);

export interface BenKhach {
  loai_kh: string | null;
  ten: string | null;
  ten_dn_du_kien: string | null;
  mst: string | null;
  dia_chi: string | null;
  dai_dien: string | null;
  chuc_vu: string | null;
  sdt: string | null;
  email: string | null;
  cccd: string | null;
  ngay_cap_cccd: string | null;
  noi_cap_cccd: string | null;
}

/** `Docs.js:KH_RE_HKD`. */
const RE_HO_KINH_DOANH = /^\s*(hộ kinh doanh|hộ kd\b|hkd\b|hộ cá thể|hộ gia đình kinh doanh)/i;

export const la_ten_ho_kinh_doanh = (ten: string | null | undefined) =>
  RE_HO_KINH_DOANH.test((ten ?? '').normalize('NFC'));

/**
 * `Docs.js:kh_docVars_` (3.16.29): tên dự kiến chỉ có ở khách cá nhân; mẫu tách điều khoản người
 * thành lập theo `TenDNDuKienDN` / `TenHKDDuKien`, mẫu cũ vẫn dùng `TenDNDuKien`.
 */
export function bien_ten_du_kien(loai_kh: string | null, ten_dn_du_kien: string | null) {
  const ten = loai_kh === 'ca_nhan' ? (ten_dn_du_kien ?? '').trim() : '';
  const hkd = la_ten_ho_kinh_doanh(ten);
  return { TenDNDuKien: ten, TenDNDuKienDN: hkd ? '' : ten, TenHKDDuKien: hkd ? ten : '' };
}

const ngay_vn = (n: string | null) => (n ? n.split('-').reverse().join('/') : '');

/**
 * Các dòng "Bên mua" theo loại khách: doanh nghiệp (tên, MST, đại diện, chức vụ), hộ kinh doanh
 * (chủ hộ với CCCD), cá nhân sắp lập doanh nghiệp (cá nhân kèm tên DN dự kiến).
 */
export function dong_ben_khach(k: BenKhach): { nhan: string; gia_tri: string }[] {
  const them = (
    nhan: string,
    v: string | null | undefined,
    ds: { nhan: string; gia_tri: string }[],
  ) => {
    if (v && v.trim()) ds.push({ nhan, gia_tri: v.trim() });
  };
  const ds: { nhan: string; gia_tri: string }[] = [];
  if (k.loai_kh === 'ca_nhan') {
    them('Ông/Bà', k.ten, ds);
    const loai_du_kien = la_ten_ho_kinh_doanh(k.ten_dn_du_kien) ? 'Hộ kinh doanh' : 'Doanh nghiệp';
    them(`${loai_du_kien} dự kiến thành lập`, k.ten_dn_du_kien, ds);
    them('CCCD', k.cccd, ds);
    if (k.ngay_cap_cccd || k.noi_cap_cccd) {
      them('Cấp ngày / nơi cấp', `${ngay_vn(k.ngay_cap_cccd)} ${k.noi_cap_cccd ?? ''}`.trim(), ds);
    }
    them('Địa chỉ', k.dia_chi, ds);
  } else if (k.loai_kh === 'ho_kinh_doanh') {
    them('Hộ kinh doanh', k.ten, ds);
    them('Mã số thuế', k.mst, ds);
    them('Địa chỉ', k.dia_chi, ds);
    them('Chủ hộ', k.dai_dien, ds);
    them('CCCD', k.cccd, ds);
  } else {
    them('Tên doanh nghiệp', k.ten, ds);
    them('Mã số thuế', k.mst, ds);
    them('Địa chỉ', k.dia_chi, ds);
    them('Người đại diện', k.dai_dien, ds);
    them('Chức vụ', k.chuc_vu, ds);
  }
  them('Điện thoại', k.sdt, ds);
  them('Email', k.email, ds);
  return ds;
}
