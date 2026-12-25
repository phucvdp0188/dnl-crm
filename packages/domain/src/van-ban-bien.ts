/**
 * Biến và dữ liệu khối của văn bản sinh từ mẫu (S71). Viết lại phần tính trong `Docs.js:doc_ctx_`,
 * `doc_soBG_`, `doc_xetRangAuto_`, `doc_tvVars_` và hai khối hồ sơ của `doc_block_`
 * (golden: `docs/input/golden/van-ban`). Thuần, không I/O.
 */
import { noi_dung_ck_ascii } from './vietqr.js';

const chuoi = (v: unknown) => String(v ?? '').trim();

/** Đầu dòng `-`, `•`, `*` (không phải `**đậm**`). */
const RE_DAU_GACH = /^\s*(?:[-•]|\*(?!\*))\s*/;

/** Các dòng không trống, đã bỏ dấu gạch đầu dòng. */
export const tach_y = (s: string | null | undefined) =>
  String(s ?? '')
    .split('\n')
    .map((l) => l.replace(RE_DAU_GACH, '').trim())
    .filter(Boolean);

/** `doc_ctx_`: tạm ứng theo `TamUngPhanTram` (cài đặt trống = 50, 0 = trả một lần). */
export function tinh_tam_ung(tong: number, phan_tram: number) {
  const pt = phan_tram > 0 ? phan_tram : 0;
  const tam_ung = pt ? Math.round((tong * pt) / 100) : tong;
  return { phan_tram: pt, tam_ung, con_lai: pt ? tong - tam_ung : tong };
}

export function doc_phan_tram_tam_ung(cai_dat: string): number {
  if (!chuoi(cai_dat)) return 50;
  return Number(cai_dat) || 0;
}

/** `doc_ctx_`: "Số TK – Tên công ty tại Ngân hàng"; chưa có số tài khoản thì trống. */
export function thong_tin_chuyen_khoan(so_tk: string, ten_cong_ty: string, ngan_hang: string) {
  const so = chuoi(so_tk);
  if (!so) return '';
  return `${so} – ${ten_cong_ty}${ngan_hang ? ` tại ${ngan_hang}` : ''}`;
}

/** Nội dung chuyển khoản theo `NoiDungCK_Mau` (mặc định `{{TenVietTat}} {{SoVB}}`), tối đa 50 ký tự. */
export function noi_dung_ck_van_ban(mau: string, bien: Readonly<Record<string, string>>): string {
  const m = chuoi(mau) || '{{TenVietTat}} {{SoVB}}';
  return noi_dung_ck_ascii(
    m.replace(/\{\{(\w+)\}\}/g, (_, k: string) => bien[k] ?? ''),
    50,
  );
}

/**
 * `doc_ctx_`: câu điều khoản VAT khớp bảng giá. Dòng "lệ phí" không chịu thuế thì nói riêng.
 */
export function dieu_khoan_vat(
  dong: readonly { ten_dv: string | null; thue_vat: string | null }[],
  tien_vat: number,
): string {
  const le_phi_rieng = dong.some(
    (x) =>
      /lệ phí/i.test(x.ten_dv ?? '') &&
      (!x.thue_vat || ['kct', 'kkknt', 'vat_0'].includes(x.thue_vat)),
  );
  if (le_phi_rieng) {
    return 'Lệ phí nhà nước ghi riêng tại bảng trên, không chịu thuế GTGT; giá dịch vụ chưa bao gồm thuế GTGT, thuế GTGT được tính riêng theo bảng trên.';
  }
  return tien_vat
    ? 'Đơn giá chưa bao gồm thuế GTGT; thuế GTGT được tính riêng theo bảng trên.'
    : '';
}

/** `doc_soBG_`: số báo giá đầy đủ theo `MauSoBaoGia` (mặc định `{so}/{nam}/BG-{tat}`). */
export function so_bao_gia_day_du(p: {
  ma: string;
  ngay_lap: string;
  ten_viet_tat: string;
  mau: string;
}): string {
  const so = p.ma.replace(/\D/g, '');
  if (!so) return p.ma;
  const tat = (p.ten_viet_tat || 'DNL').toUpperCase().replace(/\s+/g, '');
  return (p.mau || '{so}/{nam}/BG-{tat}')
    .replace(/\{so\}/g, String(Number(so)))
    .replace(/\{so5\}/g, so)
    .replace(/\{nam\}/g, p.ngay_lap.slice(0, 4))
    .replace(/\{tat\}/g, tat);
}

/** Phần danh mục của một dịch vụ trên văn bản. */
export interface DichVuVanBan {
  ma_dv: string;
  ten_dv: string;
  /** Nhãn nhóm dịch vụ (vd "Kế toán"). */
  nhom: string;
  hd_xet_rang: string | null;
  tv_de_xuat: string | null;
  tv_luu_y: string | null;
  /** Mỗi dòng: `Nội dung | Thời gian | Kết quả`. */
  tv_cong_viec: string | null;
  tv_noi_nop: string | null;
  /** Nhãn `CAM_KET_HOAN`. */
  tv_cam_ket_hoan: string | null;
}

const thuong = (s: string) => {
  const t = s.trim();
  return t.length > 1 && t.charAt(1) === t.charAt(1).toLowerCase()
    ? t.charAt(0).toLowerCase() + t.slice(1)
    : t;
};

const XET_RANG_MAC_DINH =
  'Bên A có nhu cầu sử dụng dịch vụ {{TenDichVu}}; Bên B là đơn vị có chức năng và kinh nghiệm cung cấp dịch vụ tư vấn pháp lý, kế toán, thuế cho doanh nghiệp. Trên cơ sở tự nguyện và bình đẳng, hai Bên thống nhất ký kết Hợp đồng với các nội dung sau.';

const XET_RANG_NHOM: readonly (readonly [RegExp, string])[] = [
  // Hộ kinh doanh (3.16.29) phải đứng trước hai đoạn doanh nghiệp.
  [
    /(thành lập|đăng ký mới|mở)[^|]*(hộ kinh doanh|\bHKD\b)|(hộ kinh doanh|\bHKD\b)[^|]*(thành lập|đăng ký mới)/i,
    'Bên A có nhu cầu đăng ký thành lập hộ kinh doanh và cần Bên B tư vấn, soạn thảo hồ sơ và thực hiện thủ tục đăng ký hộ kinh doanh tại cơ quan đăng ký kinh doanh có thẩm quyền theo quy định pháp luật',
  ],
  [
    /(thay đổi|bổ sung|điều chỉnh|tạm ngừng|chấm dứt|giải thể)[^|]*(hộ kinh doanh|\bHKD\b)|(hộ kinh doanh|\bHKD\b)[^|]*(thay đổi|tạm ngừng|chấm dứt|giải thể)/i,
    'Bên A có nhu cầu thực hiện thủ tục đăng ký thay đổi / tạm ngừng / chấm dứt hoạt động hộ kinh doanh và cần Bên B tư vấn, chuẩn bị hồ sơ và thực hiện thủ tục tại cơ quan đăng ký kinh doanh có thẩm quyền',
  ],
  [
    /thành lập/i,
    'Bên A có nhu cầu thành lập doanh nghiệp và cần Bên B tư vấn, soạn thảo hồ sơ và thực hiện thủ tục đăng ký doanh nghiệp theo quy định của Luật Doanh nghiệp',
  ],
  [
    /giấy phép|đầu tư|\bIRC\b|\bERC\b/i,
    'Bên A có nhu cầu xin cấp, điều chỉnh giấy phép, giấy chứng nhận đầu tư và cần Bên B hỗ trợ thực hiện thủ tục với cơ quan nhà nước có thẩm quyền',
  ],
  [
    /thay đổi|bổ sung|điều chỉnh|cập nhật|đăng ký kinh doanh|ĐKKD|ĐKDN/i,
    'Bên A có nhu cầu thay đổi nội dung đăng ký doanh nghiệp và cần Bên B tư vấn, chuẩn bị hồ sơ và thực hiện thủ tục tại cơ quan đăng ký kinh doanh',
  ],
  [
    /kế toán|thuế|báo cáo tài chính|quyết toán|BCTC/i,
    'Bên A cần một đơn vị chuyên nghiệp thực hiện công tác kế toán, kê khai và quyết toán thuế, bảo đảm tuân thủ quy định pháp luật về kế toán và thuế',
  ],
];

const bo_xet_rang = (s: string) => chuoi(s).replace(/^xét rằng,?\s*/i, '');

/**
 * `doc_xetRangAuto_`: tóm tắt yêu cầu trên báo giá → đoạn của dịch vụ / nhóm dịch vụ → đoạn chung
 * trong cài đặt.
 */
export function xet_rang_tu_dong(p: {
  hien_trang: string | null;
  dich_vu: readonly DichVuVanBan[];
  mau_cai_dat: string;
}): string {
  let x = tach_y(p.hien_trang)
    .join('; ')
    .replace(/Quý (khách hàng|khách|công ty)/gi, 'Bên A');
  if (x) {
    if (!x.startsWith('Bên A')) x = `Bên A có nhu cầu ${thuong(x)}`;
    return /[.;:]$/.test(x) ? x : `${x}.`;
  }
  const ds: string[] = [];
  const ten: string[] = [];
  for (const d of p.dich_vu) {
    if (!ten.includes(d.ten_dv)) ten.push(d.ten_dv);
    let t = bo_xet_rang(d.hd_xet_rang ?? '').replace(/[.;]+$/, '');
    if (!t) t = XET_RANG_NHOM.find((r) => r[0].test(`${d.ten_dv} ${d.nhom}`))?.[1] ?? '';
    if (t && !ds.includes(t)) ds.push(t);
  }
  if (ds.length) {
    return `${ds.map((t, i) => (i ? `đồng thời ${thuong(t.replace(/^Bên A\s+/, ''))}` : t)).join('; ')}.`;
  }
  const mau = bo_xet_rang(p.mau_cai_dat) || XET_RANG_MAC_DINH;
  return mau.replace(/\{\{TenDichVu\}\}/g, ten.map(thuong).join(', ') || 'tư vấn');
}

export interface BuocCongViec {
  nd: string;
  tg: string;
  kq: string;
  noi_nop: string;
}

/** Các bước công việc của những dịch vụ trên văn bản (`doc_tvVars_`); nơi nộp gắn bước cuối. */
export function pham_vi_cong_viec(dich_vu: readonly DichVuVanBan[]): BuocCongViec[] {
  const out: BuocCongViec[] = [];
  for (const d of dich_vu) {
    for (const dong of String(d.tv_cong_viec ?? '').split('\n')) {
      const [nd = '', tg = '', kq = ''] = dong.split('|').map((z) => z.trim());
      if (nd) out.push({ nd, tg, kq, noi_nop: '' });
    }
    if (d.tv_noi_nop && out.length) out.at(-1)!.noi_nop = d.tv_noi_nop;
  }
  return out;
}

/** `doc_tvVars_`: đề xuất ghi trên báo giá, trống thì ghép theo dịch vụ. */
export function de_xuat_theo_dich_vu(
  tren_bao_gia: string | null,
  dich_vu: readonly DichVuVanBan[],
): string {
  if (chuoi(tren_bao_gia)) return chuoi(tren_bao_gia);
  const thay = new Set<string>();
  const out: string[] = [];
  for (const d of dich_vu) {
    if (thay.has(d.ma_dv)) continue;
    thay.add(d.ma_dv);
    const t = chuoi(d.tv_de_xuat);
    out.push(`**${d.ten_dv}**${t ? `: ${t.replace(/\n+/g, ' ')}` : ''}`);
  }
  return out.join('\n');
}

export function luu_y_theo_dich_vu(
  tren_bao_gia: string | null,
  dich_vu: readonly DichVuVanBan[],
): string {
  if (chuoi(tren_bao_gia)) return chuoi(tren_bao_gia);
  return [...new Set(dich_vu.map((d) => chuoi(d.tv_luu_y)).filter(Boolean))].join(' ');
}

const CAM_KET_MAC_DINH =
  'Thực hiện đúng phạm vi và thời gian nêu trên; thông báo ngay cho Quý khách khi cơ quan nhà nước yêu cầu sửa đổi, bổ sung hồ sơ.\nBảo mật thông tin, tài liệu của Quý khách theo quy định pháp luật.\nHỗ trợ giao nhận hồ sơ, kết quả tận nơi khi Quý khách không thể sắp xếp thời gian.';

/**
 * `doc_tvVars_`: cam kết (`TV_CamKet`, `;;` là xuống dòng) kèm câu hoàn phí của báo giá, không có
 * thì của dịch vụ đầu tiên khai.
 */
export function cam_ket(p: {
  mau_cai_dat: string | null;
  hoan_bao_gia: string | null;
  dich_vu: readonly DichVuVanBan[];
  ten_viet_tat: string;
}): string {
  const hoan =
    chuoi(p.hoan_bao_gia) || (p.dich_vu.map((d) => chuoi(d.tv_cam_ket_hoan)).find(Boolean) ?? '');
  const mau = (p.mau_cai_dat ?? CAM_KET_MAC_DINH).replace(/\s*;;\s*/g, '\n').trim();
  const ds = mau ? mau.split('\n') : [];
  const ten = p.ten_viet_tat || 'chúng tôi';
  if (hoan === 'Hoàn trả toàn bộ phí dịch vụ') {
    ds.splice(
      1,
      0,
      `**Trường hợp hồ sơ bị từ chối do lỗi của ${ten}, chúng tôi hoàn trả toàn bộ phí dịch vụ đã nhận.**`,
    );
  } else if (hoan === 'Làm lại hồ sơ miễn phí') {
    ds.splice(
      1,
      0,
      `**Trường hợp hồ sơ bị từ chối do lỗi của ${ten}, chúng tôi thực hiện lại hồ sơ miễn phí.**`,
    );
  }
  return ds.filter((l) => l.trim()).join('\n');
}

export interface HoSoDichVu {
  ten: string;
  ho_so: string;
}

const sach_ho_so = (l: string) =>
  l
    .replace(/^\s*[-•*]\s*/, '')
    .replace(/VNEID/g, 'VNeID')
    .trim();
const khoa_ho_so = (l: string) =>
  sach_ho_so(l)
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .replace(/[.;:,]+$/, '');

/**
 * `HO_SO_CAN_CUNG_CAP`: giấy tờ trùng giữa các dịch vụ gom thành "Hồ sơ chung", mỗi dịch vụ chỉ
 * còn giấy tờ riêng. `so_dich_vu` là số dòng trên văn bản (một dịch vụ thì không ghi tên).
 */
export function gom_ho_so(
  dich_vu: readonly HoSoDichVu[],
  so_dich_vu: number,
): { tieu_de: string | null; muc: string[] }[] {
  const ds = dich_vu
    .filter((x) => chuoi(x.ho_so))
    .map((x) => ({
      ten: x.ten,
      l: x.ho_so
        .split('\n')
        .filter((l) => l.trim())
        .map(sach_ho_so),
    }));
  if (ds.length < 2) {
    return ds.map((x) => ({ tieu_de: so_dich_vu > 1 ? x.ten : null, muc: x.l }));
  }
  const dem = new Map<string, { n: number; l: string }>();
  for (const x of ds) {
    const thay = new Set<string>();
    for (const l of x.l) {
      const k = khoa_ho_so(l);
      if (thay.has(k)) continue;
      thay.add(k);
      const cu = dem.get(k);
      if (cu) cu.n++;
      else dem.set(k, { n: 1, l });
    }
  }
  const out: { tieu_de: string | null; muc: string[] }[] = [];
  const chung = [...dem.values()].filter((v) => v.n > 1).map((v) => v.l);
  if (chung.length) out.push({ tieu_de: 'Hồ sơ chung', muc: chung });
  for (const x of ds) {
    const khoa = x.l.map(khoa_ho_so);
    const rieng = x.l.filter((_, i) => dem.get(khoa[i]!)!.n < 2 && khoa.indexOf(khoa[i]!) === i);
    if (rieng.length) out.push({ tieu_de: x.ten, muc: rieng });
  }
  return out;
}

export type DongBangHoSo =
  { nhom: string } | { stt: number; ten: string; hinh_thuc: string; so_luong: string };

/**
 * `HO_SO_BANG`: bảng Tên | Hình thức | Số lượng, dòng `# …` là nhóm. Danh mục không dùng cú pháp đó
 * thì trả null (in như `HO_SO_CAN_CUNG_CAP`).
 */
export function bang_ho_so(dich_vu: readonly HoSoDichVu[]): DongBangHoSo[] | null {
  const dong: string[] = [];
  const thay = new Set<string>();
  for (const x of dich_vu) {
    for (const l of tach_y(x.ho_so)) {
      const k = l.toLowerCase();
      if (thay.has(k)) continue;
      thay.add(k);
      dong.push(l);
    }
  }
  if (!dong.some((l) => l.includes('|') || l.startsWith('#'))) return null;
  let n = 0;
  return dong.map((l): DongBangHoSo => {
    if (l.startsWith('#')) {
      n = 0;
      return { nhom: l.replace(/^#+\s*/, '') };
    }
    const [ten = '', hinh_thuc = '', so_luong = ''] = l.split('|').map((z) => z.trim());
    return { stt: ++n, ten, hinh_thuc, so_luong };
  });
}
