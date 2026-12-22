/**
 * Biến "thông báo nộp thuế / BHXH" của email theo công việc (E31, nhóm `LoaiNo` … `ThongTinNop`).
 * Nguồn: `Bosung.js:bs_noLoai_`, `bs_nbTen_`, `bs_noLine_`, `bs_noCtx_`, `cq_payInfo_`, `cq_cuPhap_`;
 * `Templates.js:fmtMoney_`, `viDate_`.
 *
 * Hàm thuần: nơi gọi đã chọn đúng khoản còn nợ của đúng khách.
 */
import { cu_phap_nop, la_bhxh } from './ho-so.js';
import type { Ky } from './ky.js';
import { ky_hien_thi, type BienThongBaoNop } from './mau-email-cong-viec.js';

export type LoaiKhoanNop = 'thue' | 'bao_hiem';

/** `bs_noLoai_`: việc "Thông báo …" nói về thuế hay bảo hiểm; không phải thì null. */
export function loai_thong_bao_nop(tieu_de: string | null | undefined): LoaiKhoanNop | null {
  const s = (tieu_de ?? '').normalize('NFC');
  if (!/thông báo/i.test(s)) return null;
  if (/bảo hiểm|bhxh|bhyt|công đoàn|kpcđ/i.test(s)) return 'bao_hiem';
  return /thuế/i.test(s) ? 'thue' : null;
}

export interface KhoanNop {
  readonly loai: LoaiKhoanNop;
  /** Thuế: nhãn loại thuế. */
  readonly loai_thue: string | null;
  /** Bảo hiểm: mã khoản (`KHOAN_BH`); trống = BHXH. */
  readonly khoan: string | null;
  readonly ky: string | null;
  readonly con_no: number;
  readonly tien_phat: number;
  readonly so_lao_dong: number;
  readonly quy_luong: number;
  readonly han_nop: string | null;
}

export interface CoQuanNop {
  readonly loai: string | null;
  readonly ten_co_quan: string | null;
  readonly ma_co_quan: string | null;
  readonly ma_don_vi: string | null;
  readonly cu_phap_nop: string | null;
  readonly tai_khoan: readonly {
    readonly so?: string | null;
    readonly nh?: string | null;
    readonly ten?: string | null;
  }[];
}

export interface NguonThongBaoNop {
  readonly khoan: readonly KhoanNop[];
  /** Cơ quan quản lý của khách, đã sắp theo thứ tự hiển thị. */
  readonly co_quan: readonly CoQuanNop[];
  readonly khach: { readonly ten_dn: string | null; readonly mst: string | null };
  /** `KPCD_TyLe` (% quỹ lương). */
  readonly ty_le_kpcd: number;
  readonly hom_nay: string;
}

const tien = (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
const ngay = (s: string) => s.split('-').reverse().join('/');

function ten_khoan(k: KhoanNop, ty_le: number): string {
  if (k.loai === 'thue') return k.loai_thue || 'Thuế';
  if (la_bhxh(k.khoan)) return 'BHXH, BHYT, BHTN';
  return `Kinh phí công đoàn${k.quy_luong ? ` (${ty_le}% quỹ lương ${tien(k.quy_luong)} đ)` : ''}`;
}

/** `bs_noLine_`. */
function dong_khoan(k: KhoanNop, ty_le: number): string {
  const ky = k.ky ? ` kỳ ${ky_hien_thi(k.ky)}` : '';
  const ld = k.loai === 'bao_hiem' && k.so_lao_dong ? ` (${k.so_lao_dong} lao động)` : '';
  const phat =
    k.loai === 'thue' && k.tien_phat ? ` (gồm tiền chậm nộp ${tien(k.tien_phat)} đ)` : '';
  const han = k.han_nop ? ` – hạn nộp ${ngay(k.han_nop)}` : '';
  return `- ${ten_khoan(k, ty_le)}${ky}${ld}: **${tien(k.con_no)} đ**${phat}${han}`;
}

/** `cq_payInfo_`: cơ quan, tài khoản nộp, mã đơn vị, nội dung chuyển khoản. */
function thong_tin_nop(v: NguonThongBaoNop, loais: readonly string[], ky: string | null): string {
  const thang = (/^\d{4}-\d{2}/.exec(ky ?? '')?.[0] ?? v.hom_nay.slice(0, 7)) as Ky;
  const ra: string[] = [];
  for (const r of v.co_quan) {
    if (!loais.includes(r.loai ?? '')) continue;
    const ten = [r.ten_co_quan, r.ma_co_quan ? `mã ${r.ma_co_quan}` : ''].filter(Boolean);
    const dau = ten.join(' – ');
    if (!r.tai_khoan.length) {
      if (dau) ra.push(`- ${dau}`);
    } else {
      for (const t of r.tai_khoan) {
        ra.push(
          `- ${dau ? `${dau}: ` : ''}STK **${t.so ?? ''}**${t.nh ? ` tại ${t.nh}` : ''}${t.ten ? ` – ${t.ten}` : ''}`,
        );
      }
    }
    if (r.ma_don_vi) ra.push(`- Mã đơn vị tham gia BHXH: **${r.ma_don_vi}**`);
    const cp = cu_phap_nop(r.cu_phap_nop, {
      ma_don_vi: r.ma_don_vi,
      ten_dn: v.khach.ten_dn,
      mst: v.khach.mst,
      ky: thang,
    });
    if (cp) ra.push(`- Nội dung chuyển khoản: **${cp}**`);
  }
  return ra.join('\n');
}

/** `bs_noCtx_`: không có khoản còn nợ thì trả rỗng (các biến để trống). */
export function bien_thong_bao_nop(v: NguonThongBaoNop): BienThongBaoNop {
  const rows = v.khoan
    .filter((k) => k.con_no > 0)
    .sort(
      (a, b) =>
        (a.han_nop ?? '9').localeCompare(b.han_nop ?? '9') ||
        (a.ky ?? '').localeCompare(b.ky ?? ''),
    );
  if (!rows.length) return {};
  const co_thue = rows.some((k) => k.loai === 'thue');
  const co_bh = rows.some((k) => k.loai === 'bao_hiem' && la_bhxh(k.khoan));
  const co_cd = rows.some((k) => k.loai === 'bao_hiem' && !la_bhxh(k.khoan));
  const bh = [co_bh ? 'bảo hiểm xã hội' : '', co_cd ? 'kinh phí công đoàn' : '']
    .filter(Boolean)
    .join(' và ');
  const han =
    rows
      .map((k) => k.han_nop ?? '')
      .filter(Boolean)
      .sort()[0] ?? '';
  const loais = [
    ...(co_thue ? ['Thuế'] : []),
    ...(co_bh ? ['Bảo hiểm xã hội'] : []),
    ...(co_cd ? ['Công đoàn'] : []),
  ];
  return {
    LoaiNo: co_thue && bh ? `thuế${co_cd && co_bh ? ', ' : ' và '}${bh}` : bh || 'thuế',
    NoCanNop: rows.map((k) => dong_khoan(k, v.ty_le_kpcd)).join('\n'),
    TongNo: tien(rows.reduce((s, k) => s + k.con_no, 0)),
    HanNop: han ? ngay(han) : '',
    SoKhoanNo: String(rows.length),
    ThongTinNop: thong_tin_nop(v, loais, (rows.find((k) => k.loai === 'bao_hiem') ?? rows[0])!.ky),
  };
}
