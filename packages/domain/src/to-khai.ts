/**
 * Đọc file XML tờ khai thuế (menu 22, K33): số phải nộp, kỳ, MST. Hàm thuần, chạy được trên trình duyệt.
 *
 * Nguồn (hệ cũ 3.16.30, chỉ đọc): `TaxData.js:TK_QUYTAC`, `tk_num_`, `tk_tag_`, `tk_has_`, `tk_section_`,
 * `tk_eval_`, `tk_rules_`, `tk_rule_`, `tk_parse_`, `tk_mstNorm_`, `tk_khByMst_`, `tk_match_`.
 * Hạn nộp (`tk_han_`) là `han_nop_to_khai` ở `lich-nghia-vu.ts`: cần danh sách ngày lễ nên máy chủ tính.
 */
import { ENUM_VIEC_DINH_KY } from './enum-viec-dinh-ky.js';
import { ky_hien_thi } from './mau-email-cong-viec.js';

export interface QuyTacToKhai {
  /** Mã tờ khai (`maTKhai`); trống thì khớp theo mẫu số. */
  readonly ma: string;
  readonly mau: string;
  /** Mã `LOAI_THUE`. */
  readonly loai: string;
  /** Công thức số phải nộp, ví dụ `ct40`, `ctE-ctG`. */
  readonly ct: string;
  readonly thua?: string;
  readonly phu?: string;
  readonly phu_ten?: string;
  readonly ten: string;
  readonly rieng?: boolean;
}

/** `TK_QUYTAC`: mẫu theo TT80/2021. */
export const QUY_TAC_TO_KHAI: readonly QuyTacToKhai[] = [
  {
    ma: '842',
    mau: '01/GTGT',
    loai: 'gtgt',
    ct: 'ct40',
    phu: 'ct43',
    phu_ten: 'Thuế GTGT còn được khấu trừ chuyển kỳ sau',
    ten: 'Thuế GTGT còn phải nộp (chỉ tiêu 40)',
  },
  {
    ma: '864',
    mau: '05/KK-TNCN',
    loai: 'tncn',
    ct: 'ct29',
    phu: 'ct32',
    phu_ten: 'Trong đó: từ tiền phí mua bảo hiểm',
    ten: 'Tổng số thuế TNCN đã khấu trừ (chỉ tiêu 29)',
  },
  {
    ma: '953',
    mau: '05/QTT-TNCN',
    loai: 'tncn',
    ct: 'ct40',
    thua: 'ct41',
    phu: 'ct31',
    phu_ten: 'Tổng số thuế TNCN đã khấu trừ trong năm',
    ten: 'Thuế TNCN còn phải nộp (chỉ tiêu 40)',
  },
  {
    ma: '892',
    mau: '03/TNDN',
    loai: 'tndn',
    ct: 'ctI',
    phu: 'ctE',
    phu_ten: 'Thuế TNDN phải nộp cả năm (chỉ tiêu E)',
    ten: 'Thuế TNDN còn phải nộp sau quyết toán (I = E − G)',
  },
];

/** Công thức quy tắc: tên chỉ tiêu nối bằng + hoặc − (`tk_ruleSave_`). */
export const MAU_CONG_THUC = /^[+-]?[A-Za-z_]\w*([+-][A-Za-z_]\w*)*$/;

/**
 * Quy tắc tùy chỉnh trong danh mục nhóm `ToKhaiXML`: "Mã tờ khai hoặc mẫu | Loại thuế | Công thức | Chỉ tiêu
 * tham khảo", mô tả là ghi chú. Thiếu mã hoặc công thức thì bỏ.
 */
export function quy_tac_rieng(gia_tri: string | null, mo_ta: string | null): QuyTacToKhai | null {
  const a = (gia_tri ?? '').split('|').map((x) => x.trim());
  if (a.length < 3 || !a[0] || !a[2]) return null;
  const la_ma = /^\d+$/.test(a[0]);
  return {
    ma: la_ma ? a[0] : '',
    mau: la_ma ? '' : a[0].toUpperCase(),
    loai: ENUM_VIEC_DINH_KY.LOAI_THUE.ma_cua_nhan[a[1] ?? ''] ?? 'khac',
    ct: a[2],
    phu: a[3] ?? '',
    phu_ten: a[3] ? `Chỉ tiêu ${a[3]}` : '',
    ten: mo_ta || `Công thức ${a[2]}`,
    rieng: true,
  };
}

/** `tk_num_`. */
export function so_to_khai(s: string | null | undefined): number {
  const t = String(s ?? '').trim();
  if (!t) return 0;
  if (/^-?\d+([.,]\d+)?$/.test(t)) return Number(t.replace(',', '.')) || 0;
  return Number(t.replace(/[^\d\-.]/g, '')) || 0;
}

/** Giá trị một thẻ (bỏ tiền tố namespace), '' nếu không có. */
function the(xml: string, tag: string): string {
  const m = new RegExp(`<(?:\\w+:)?${tag}(?:\\s[^>]*)?>([^<]*)</(?:\\w+:)?${tag}>`).exec(xml);
  return m ? m[1]!.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').trim() : '';
}

const co_the = (xml: string, tag: string) => new RegExp(`<(?:\\w+:)?${tag}[\\s>/]`).test(xml);

function phan(xml: string, tag: string): string {
  const a = new RegExp(`<(?:\\w+:)?${tag}[\\s>]`).exec(xml);
  if (!a) return '';
  const sau = xml.slice(a.index);
  const b = new RegExp(`</(?:\\w+:)?${tag}>`).exec(sau);
  return b ? sau.slice(0, b.index) : sau;
}

/** `tk_eval_`: null khi công thức sai hoặc thiếu chỉ tiêu. */
function tinh_cong_thuc(sec: string, cong_thuc: string): number | null {
  const f = cong_thuc.replace(/\s+/g, '').replace(/−/g, '-');
  if (!f) return null;
  const parts = f.match(/[+-]?[A-Za-z_]\w*/g);
  if (!parts || (parts.join('') !== f.replace(/^\+/, '') && parts.join('') !== f)) return null;
  let s = 0;
  for (const p of parts) {
    const ten = p.replace(/^[+-]/, '');
    if (!co_the(sec, ten)) return null;
    s += (p.startsWith('-') ? -1 : 1) * so_to_khai(the(sec, ten));
  }
  return s;
}

const chuan_mau = (s: string) => s.toUpperCase().replace(/\s+/g, '').replace(/Đ/g, 'D');

function tim_quy_tac(
  ds: readonly QuyTacToKhai[],
  ma: string,
  mau: string,
): QuyTacToKhai | undefined {
  const m = chuan_mau(mau);
  return ds.find((r) => r.ma && r.ma === ma) ?? ds.find((r) => !!m && chuan_mau(r.mau) === m);
}

export interface ToKhai {
  /** Đọc được số phải nộp theo một quy tắc. */
  ok: boolean;
  /** File đúng là tờ khai thuế điện tử. */
  doc_duoc: boolean;
  ly_do?: string;
  canh_bao: string[];
  /** Các chỉ tiêu số trong phần chính, để chọn tay khi chưa có quy tắc. */
  chi_tieu: { ma: string; so: number }[];
  ma_to_khai: string;
  mau: string;
  thong_tu: string;
  so_lan: number;
  bo_sung: boolean;
  /** 'M' | 'Q' | 'Y' | 'D' hoặc ''. */
  kieu_ky: string;
  tu_ngay: string;
  den_ngay: string;
  ky: string;
  mst: string;
  ten_nnt: string;
  /** Mã `LOAI_THUE` của quy tắc khớp được. */
  loai_thue?: string;
  quy_tac?: { ct: string; ten: string; rieng: boolean };
  so_phai_nop?: number;
  nop_thua?: number;
  tham_khao?: { ten: string; so: number };
}

const dmy = (s: string): string => {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(s.trim());
  return m ? `${m[3]}-${m[2]!.padStart(2, '0')}-${m[1]!.padStart(2, '0')}` : '';
};
const cuoi_thang = (nam: number, thang: number): string =>
  `${nam}-${String(thang).padStart(2, '0')}-${String(new Date(Date.UTC(nam, thang, 0)).getUTCDate()).padStart(2, '0')}`;
const tien = (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');

/**
 * `tk_parse_`. `quy_tac` gồm quy tắc riêng rồi tới quy tắc mặc định (riêng được ưu tiên). Không đọc được số
 * phải nộp thì `ok = false` kèm lý do, người dùng vẫn nhập tay.
 */
export function doc_to_khai(
  noi_dung: string,
  quy_tac: readonly QuyTacToKhai[] = QUY_TAC_TO_KHAI,
): ToKhai {
  const xml = noi_dung.replace(/^\uFEFF/, '');
  const out: ToKhai = {
    ok: false,
    doc_duoc: false,
    canh_bao: [],
    chi_tieu: [],
    ma_to_khai: '',
    mau: '',
    thong_tu: '',
    so_lan: 0,
    bo_sung: false,
    kieu_ky: '',
    tu_ngay: '',
    den_ngay: '',
    ky: '',
    mst: '',
    ten_nnt: '',
  };
  if (!/<(?:\w+:)?(?:HSoThueDTu|HSoKhaiThue|TKhaiThue)[\s>]/.test(xml)) {
    out.ly_do = 'Không phải file XML tờ khai thuế điện tử (thiếu thẻ HSoKhaiThue).';
    return out;
  }
  const tt = phan(xml, 'TKhaiThue') || xml;
  const nnt = phan(xml, 'NNT') || xml;
  out.doc_duoc = true;
  out.ma_to_khai = the(tt, 'maTKhai');
  const ten_to_khai = the(tt, 'tenTKhai');
  out.mau = /(\d{1,2}[a-z]?\/[A-ZĐ]+(?:-[A-ZĐ]+)*)/.exec(ten_to_khai)?.[1] ?? '';
  const ttm = /Thông tư (?:số )?(\d+)\/(\d{4})/i.exec(`${the(tt, 'moTaBMau')} ${ten_to_khai}`);
  out.thong_tu = ttm ? `TT${ttm[1]}/${ttm[2]}` : '';
  out.so_lan = so_to_khai(the(tt, 'soLan'));
  out.bo_sung = (the(tt, 'loaiTKhai') || 'C') === 'B';
  out.kieu_ky = the(tt, 'kieuKy').toUpperCase();
  const kk = the(tt, 'kyKKhai');
  out.tu_ngay = dmy(the(tt, 'kyKKhaiTuNgay'));
  out.den_ngay = dmy(the(tt, 'kyKKhaiDenNgay'));
  const tu_thang = /^(\d{1,2})\/(\d{4})$/.exec(the(tt, 'kyKKhaiTuThang'));
  const den_thang = /^(\d{1,2})\/(\d{4})$/.exec(the(tt, 'kyKKhaiDenThang'));
  if (!out.tu_ngay && tu_thang) out.tu_ngay = `${tu_thang[2]}-${tu_thang[1]!.padStart(2, '0')}-01`;
  if (!out.den_ngay && den_thang) {
    out.den_ngay = cuoi_thang(Number(den_thang[2]), Number(den_thang[1]));
  }
  let m: RegExpExecArray | null;
  if (out.kieu_ky === 'M' && (m = /^(\d{1,2})\/(\d{4})$/.exec(kk))) {
    out.ky = `${m[2]}-${m[1]!.padStart(2, '0')}`;
  } else if (out.kieu_ky === 'Q' && (m = /^(\d)\/(\d{4})$/.exec(kk))) {
    out.ky = `${m[2]}-Q${m[1]}`;
  } else if (out.kieu_ky === 'Y' && /^\d{4}$/.test(kk)) {
    out.ky = kk;
  } else if (out.tu_ngay) {
    out.kieu_ky = out.kieu_ky || 'D';
    out.ky = out.tu_ngay;
  }
  out.mst = the(nnt, 'mst').replace(/[^\d-]/g, '');
  out.ten_nnt = the(nnt, 'tenNNT');
  const truong_hop = the(xml, 'ten_THQuyetToan');
  const sec = phan(xml, 'CTieuTKhaiChinh');
  if (!sec) {
    out.ly_do = 'Không thấy phần chỉ tiêu chính (CTieuTKhaiChinh). Nhập tay số phải nộp.';
    return out;
  }
  const re = /<(?:\w+:)?(ct\w*|tong\w*|tieuMuc\w*)>(-?[\d.,]+)<\/(?:\w+:)?\1>/gi;
  const da_co = new Set<string>();
  let x: RegExpExecArray | null;
  while ((x = re.exec(sec)) && out.chi_tieu.length < 250) {
    if (da_co.has(x[1]!)) continue;
    da_co.add(x[1]!);
    out.chi_tieu.push({ ma: x[1]!, so: so_to_khai(x[2]) });
  }
  const rule = tim_quy_tac(quy_tac, out.ma_to_khai, out.mau);
  if (!rule) {
    out.ly_do = `Chưa có quy tắc đọc cho mẫu ${out.mau || out.ma_to_khai || '?'}${out.thong_tu ? ` (${out.thong_tu})` : ''}. Nhập tay hoặc chọn chỉ tiêu và ghi nhớ quy tắc.`;
    return out;
  }
  out.loai_thue = rule.loai;
  out.quy_tac = { ct: rule.ct, ten: rule.ten, rieng: !!rule.rieng };
  const v = tinh_cong_thuc(sec, rule.ct);
  if (v === null) {
    out.ly_do = `Tờ khai không có chỉ tiêu ${rule.ct} (có thể mẫu đã đổi theo thông tư mới). Nhập tay số phải nộp.`;
    return out;
  }
  out.so_phai_nop = Math.max(0, Math.round(v));
  out.nop_thua = v < 0 ? Math.round(-v) : 0;
  if (rule.thua) {
    const t = tinh_cong_thuc(sec, rule.thua);
    if (t) out.nop_thua = Math.round(t);
  }
  if (rule.phu) {
    const p = tinh_cong_thuc(sec, rule.phu);
    if (p !== null) out.tham_khao = { ten: rule.phu_ten || rule.phu, so: Math.round(p) };
  }
  if (truong_hop && !/định kỳ/i.test(truong_hop)) {
    out.canh_bao.push(
      `Quyết toán trường hợp: ${truong_hop} – hạn nộp tính 45 ngày từ ngày kết thúc kỳ.`,
    );
  }
  if (out.bo_sung) {
    out.canh_bao.push(
      `Tờ khai bổ sung lần ${out.so_lan}: số phải nộp là số sau điều chỉnh – kiểm tra trước khi ghi đè nợ thuế.`,
    );
  }
  if (out.nop_thua) {
    out.canh_bao.push(`Tờ khai có số nộp thừa / được bù trừ: ${tien(out.nop_thua)} đ.`);
  }
  out.ok = true;
  return out;
}

/** `tk_mstNorm_`: 10 số đầu của MST (mã chi nhánh bỏ qua khi so khớp). */
export const mst_goc = (mst: string | null | undefined): string =>
  String(mst ?? '')
    .replace(/\D/g, '')
    .slice(0, 10);

/** `tk_khByMst_`: khớp đủ 13 số trước, rồi tới 10 số đầu. */
export function chon_khach_theo_mst<T extends { mst: string | null }>(
  ds: readonly T[],
  mst: string,
): T | null {
  const goc = mst_goc(mst);
  if (!goc) return null;
  const cung = ds.filter((k) => mst_goc(k.mst) === goc);
  const so = mst.replace(/\D/g, '');
  return cung.find((k) => String(k.mst ?? '').replace(/\D/g, '') === so) ?? cung[0] ?? null;
}

export const lech_mst = (mst_to_khai: string, mst_khach: string | null): boolean =>
  !!mst_to_khai && !!mst_khach && mst_goc(mst_khach) !== mst_goc(mst_to_khai);

/** Cảnh báo của `tk_match_` khi kỳ tờ khai khác kỳ của phiếu báo cáo; khớp thì null. */
export function canh_bao_lech_ky(
  ky_phieu: string | null | undefined,
  ky: string,
  kieu_ky: string,
): string | null {
  if (!ky_phieu || !ky || ky_phieu === ky) return null;
  if (kieu_ky === 'Y' && ky_phieu.slice(0, 4) === ky) return null;
  return `Kỳ tờ khai (${ky_hien_thi(ky)}) khác kỳ của phiếu (${ky_hien_thi(ky_phieu)}).`;
}
