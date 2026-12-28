/**
 * Biến "thông báo nộp thuế / BHXH" của email theo công việc (E31, nhóm `LoaiNo` … `ThongTinNop`).
 * Nguồn: `Bosung.js:bs_noLoai_`, `bs_nbTen_`, `bs_noLine_`, `bs_noCtx_`, `cq_payInfo_`, `cq_cuPhap_`;
 * `Templates.js:fmtMoney_`, `viDate_`.
 *
 * Hàm thuần: nơi gọi đã chọn đúng khoản còn nợ của đúng khách.
 */
import { cu_phap_nop, la_bhxh } from './ho-so.js';
import { cong_ngay, type Ky } from './ky.js';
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

/** `bs_noNotice_`: hạn của việc là trước hạn nộp sớm nhất 2 ngày, không lùi quá hôm nay; không có hạn nộp thì +2. */
export function han_viec_thong_bao(han_nop: string | null, hom_nay: string): string {
  if (!han_nop) return cong_ngay(hom_nay, 2);
  const truoc = cong_ngay(han_nop, -2);
  return truoc < hom_nay ? hom_nay : truoc;
}

export interface MauThongBaoNop {
  readonly ten_viec: string;
  /** Mã danh mục công việc. */
  readonly danh_muc: string;
  readonly han_ngay: number;
  readonly checklist: readonly string[];
  readonly email_tieu_de: string;
  readonly email_noi_dung: string;
}

/** `bs_noMauMacDinh_`: mẫu việc sự vụ tạo sẵn khi chưa có mẫu "Thông báo nộp …". */
export function mau_thong_bao_nop(loai: LoaiKhoanNop): MauThongBaoNop {
  const bh = loai === 'bao_hiem';
  return {
    ten_viec: bh ? 'Thông báo nộp bảo hiểm xã hội' : 'Thông báo nộp thuế',
    danh_muc: bh ? 'Bảo hiểm' : 'Thuế',
    han_ngay: 2,
    checklist: bh
      ? [
          'Đối chiếu số phải nộp với cổng BHXH',
          'Gửi thông báo số tiền & hạn nộp cho khách',
          'Nhận chứng từ nộp tiền của khách',
          'Cập nhật số đã nộp vào mục Nợ bảo hiểm',
        ]
      : [
          'Đối chiếu số thuế phải nộp trên cổng thuế',
          'Gửi thông báo số thuế & hạn nộp cho khách',
          'Nhận giấy nộp tiền / ủy nhiệm chi của khách',
          'Cập nhật số đã nộp vào mục Nợ thuế',
        ],
    email_tieu_de: bh
      ? 'Thông báo số tiền bảo hiểm xã hội cần nộp – {{TenKH}}'
      : 'Thông báo số thuế cần nộp – {{TenKH}}',
    email_noi_dung: [
      'Kính gửi Quý khách {{TenKH}},',
      `{{TenCongTy}} xin thông báo số tiền ${bh ? 'bảo hiểm xã hội, bảo hiểm y tế, bảo hiểm thất nghiệp' : '{{LoaiNo}}'} Quý khách cần nộp như sau:`,
      '{{NoCanNop}}',
      '**Tổng số tiền cần nộp: {{TongNo}} đồng**',
      '?{{ThongTinNop}} Thông tin nộp tiền:',
      '{{ThongTinNop}}',
      '?{{HanNop}} Hạn nộp chậm nhất: **{{HanNop}}**. Nộp sau hạn sẽ phát sinh tiền chậm nộp theo quy định.',
      bh
        ? 'Quý khách vui lòng chuyển khoản vào tài khoản thu của cơ quan BHXH theo thông báo, ghi rõ mã đơn vị trong nội dung, và gửi lại chứng từ nộp tiền để chúng tôi cập nhật.'
        : 'Quý khách vui lòng nộp qua ứng dụng ngân hàng hoặc cổng thuế điện tử, sau đó gửi lại giấy nộp tiền / ủy nhiệm chi để chúng tôi cập nhật.',
      'Nếu Quý khách đã nộp, vui lòng bỏ qua thông báo này và gửi giúp chúng tôi chứng từ nộp tiền.',
      'Trân trọng cảm ơn Quý khách!',
      '{{NVPhuTrach}}?{{SDTNV}}[ – ĐT: {{SDTNV}}]',
      '{{TenCongTy}}?{{SDTCongTy}}[ – Hotline: {{SDTCongTy}}]',
    ].join('\n'),
  };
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
