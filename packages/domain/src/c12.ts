/**
 * Đọc thông báo kết quả đóng BHXH mẫu C12-TS từ chữ của file PDF (menu 22, K33). Hàm thuần: thư viện đọc PDF
 * nằm ở web, ở đây chỉ nhận các mảnh chữ kèm tọa độ.
 *
 * Nguồn (hệ cũ 3.16.30, chỉ đọc): `AppFinance.html:P.lines`, `P.num`, `P.c12`; `TaxData.js:nb_calc_`,
 * `nb_nameKey_`, `nb_findKH_`, `nb_kpcdDefault_`.
 *
 * **Chưa kiểm với file thật**: bố cục suy từ mã cũ, hệ cũ dùng pdf.js 3.11.
 */
import { chu_khong_dau } from './ho-so.js';

/** Một mảnh chữ của PDF: nội dung, tọa độ trái, đáy (gốc ở góc dưới trang), bề rộng. */
export interface ManhChu {
  readonly s: string;
  readonly x: number;
  readonly y: number;
  readonly w: number;
}

export interface DongChu {
  readonly t: string;
  readonly items: readonly ManhChu[];
}

/** `P.lines`: gom mảnh chữ cùng dòng (lệch đáy tối đa 2,5) theo từng trang. */
export function dong_chu(trang: readonly (readonly ManhChu[])[]): DongChu[] {
  const out: DongChu[] = [];
  for (const items of trang) {
    const rows: { y: number; items: ManhChu[] }[] = [];
    for (const it of items.filter((i) => i.s.trim()).sort((a, b) => b.y - a.y || a.x - b.x)) {
      let r = rows.find((q) => Math.abs(q.y - it.y) <= 2.5);
      if (!r) {
        r = { y: it.y, items: [] };
        rows.push(r);
      }
      r.items.push(it);
    }
    for (const r of rows) {
      r.items.sort((a, b) => a.x - b.x);
      const t = r.items
        .map((i) => i.s.trim())
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim()
        .normalize('NFC');
      out.push({ t, items: r.items });
    }
  }
  return out;
}

/** `P.num`: số kiểu Việt Nam hoặc kiểu Anh; không phải số thì null. */
export function so_vn(s: string): number | null {
  let t = s.trim();
  if (!/^-?\(?[\d.,]+\)?$/.test(t) || !/\d/.test(t)) return null;
  const am = /^-|^\(/.test(t);
  const phay = (t.match(/,/g) ?? []).length;
  const cham = (t.match(/\./g) ?? []).length;
  t = t.replace(/[()-]/g, '');
  if (phay > 1 || (phay === 1 && cham >= 1 && t.lastIndexOf('.') > t.lastIndexOf(','))) {
    t = t.replace(/,/g, '');
  } else if (phay === 1) t = t.replace(/\./g, '').replace(',', '.');
  else if (cham > 1 || /\.\d{3}$/.test(t)) t = t.replace(/\./g, '');
  const v = Number(t);
  return Number.isNaN(v) ? null : am ? -v : v;
}

export interface CoQuanC12 {
  ten?: string;
  dia_chi?: string;
  sdt?: string;
  stk?: string;
  nh?: string;
  stk_kb?: string;
  kb?: string;
}

/** Số liệu đọc được từ một thông báo. Trường số 0 khi không thấy dòng tương ứng. */
export interface SoLieuC12 {
  ky: string;
  ten_dv: string;
  ma_don_vi: string;
  cq: CoQuanC12;
  ngay_tb: string;
  han_doi_chieu: string;
  ket_qua: string[];
  so_ld: number;
  quy_luong: number;
  ky_truoc_thieu: number;
  ky_truoc_thua: number;
  ky_truoc_lai: number;
  phat_sinh: number;
  dieu_chinh: number;
  lai: number;
  de_lai: number;
  da_nop: number;
  ck_thieu: number;
  ck_thua: number;
  ck_lai: number;
  canh_bao: string[];
}

type Cot = 'BHXH' | 'BHYT' | 'BHTN' | 'BHTNLD' | 'CONG';
type Hang = Partial<Record<Cot, number>>;

const ymd = (d: string, m: string, y: string) => `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
const giua = (i: ManhChu) => i.x + i.w / 2;

function ten_cot(s: string): Cot | null {
  const t = s.trim().toUpperCase();
  if (t === 'BHXH' || t === 'BHYT' || t === 'BHTN') return t;
  if (t.startsWith('BHTNL')) return 'BHTNLD';
  return t.startsWith('CỘNG') ? 'CONG' : null;
}

/** `P.c12`. Không phải mẫu C12-TS (hoặc PDF ảnh quét, không có chữ) thì null. */
export function doc_c12(lines: readonly DongChu[]): SoLieuC12 | null {
  const all = lines.map((l) => l.t).join('\n');
  if (!/C12-TS|THÔNG BÁO KẾT QUẢ ĐÓNG/i.test(all)) return null;
  const o: SoLieuC12 = {
    ky: '',
    ten_dv: '',
    ma_don_vi: '',
    cq: {},
    ngay_tb: '',
    han_doi_chieu: '',
    ket_qua: [],
    so_ld: 0,
    quy_luong: 0,
    ky_truoc_thieu: 0,
    ky_truoc_thua: 0,
    ky_truoc_lai: 0,
    phat_sinh: 0,
    dieu_chinh: 0,
    lai: 0,
    de_lai: 0,
    da_nop: 0,
    ck_thieu: 0,
    ck_thua: 0,
    ck_lai: 0,
    canh_bao: [],
  };
  let m: RegExpExecArray | null;
  if ((m = /Tháng\s+(\d{1,2})\s+năm\s+(\d{4})/i.exec(all)))
    o.ky = `${m[2]}-${m[1]!.padStart(2, '0')}`;
  if ((m = /Kính gửi\s*:?\s*(.+)/i.exec(all))) o.ten_dv = m[1]!.trim();
  if ((m = /Mã đơn vị\s*:?\s*([A-Z0-9]+)/i.exec(all))) o.ma_don_vi = m[1]!.toUpperCase();
  const i_ma = lines.findIndex((l) => /Mã đơn vị/i.test(l.t));
  if (i_ma >= 0) {
    const sau = lines[i_ma + 1];
    if (sau && /^(BHXH|Bảo hiểm xã hội)/i.test(sau.t)) o.cq.ten = sau.t;
    const dc = lines.slice(i_ma + 1, i_ma + 4).find((l) => /^Địa chỉ\s*:/i.test(l.t));
    if (dc) o.cq.dia_chi = dc.t.replace(/^Địa chỉ\s*:\s*/i, '');
  }
  if ((m = /Điện thoại\s*:\s*([\d .]+)/i.exec(all))) o.cq.sdt = m[1]!.trim();
  if ((m = /Số TK ngân hàng\s*:\s*([\d.\- ]+)/i.exec(all))) o.cq.stk = m[1]!.trim();
  if ((m = /Tại ngân hàng\s*:\s*(.+)/i.exec(all))) o.cq.nh = m[1]!.trim();
  if ((m = /Số TK kho bạc\s*:\s*([\d.\- ]+)/i.exec(all))) o.cq.stk_kb = m[1]!.trim();
  if ((m = /Tại kho bạc\s*:\s*(.+)/i.exec(all))) o.cq.kb = m[1]!.trim();
  const ngay = all.match(/ngày\s+\d{1,2}\s+tháng\s+\d{1,2}\s+năm\s+\d{4}/gi);
  if (ngay) {
    m = /(\d{1,2})\s+tháng\s+(\d{1,2})\s+năm\s+(\d{4})/i.exec(ngay[ngay.length - 1]!)!;
    o.ngay_tb = ymd(m[1]!, m[2]!, m[3]!);
  }
  if ((m = /trước ngày\s+(\d{1,2})\/(\d{1,2})\/(\d{4})/i.exec(all))) {
    o.han_doi_chieu = ymd(m[1]!, m[2]!, m[3]!);
  }
  o.ket_qua = lines
    .map((l) => l.t)
    .filter((t) => /^[a-dđ]\)\s/i.test(t) && /Kết quả|nộp thừa/i.test(t));

  // Bảng số liệu: vị trí cột lấy theo dòng tiêu đề.
  const hi = lines.findIndex(
    (l) => /\bBHXH\b/.test(l.t) && /\bBHYT\b/.test(l.t) && /CỘNG|Cộng/.test(l.t),
  );
  if (hi < 0) {
    o.canh_bao.push('Không thấy bảng số liệu BHXH / BHYT / BHTN.');
    return o;
  }
  const cols = lines[hi]!.items.flatMap((it) => {
    const k = ten_cot(it.s);
    return k ? [{ k, c: giua(it) }] : [];
  });
  if (cols.length < 3) {
    o.canh_bao.push('Không nhận đủ các cột của bảng.');
    return o;
  }
  const x0 = Math.min(...cols.map((c) => c.c)) - 45;
  const T = new Map<string, Hang>();
  let sec = '';
  for (const l of lines.slice(hi + 1)) {
    if (/1\s*\+\s*2\s*\+\s*3/.test(l.t)) continue; // dòng đánh số cột
    if (/^[a-dđ]\)\s/i.test(l.t)) break; // hết bảng (bảng có thể sang trang 2)
    let lab = l.items
      .filter((it) => giua(it) < x0 || so_vn(it.s) === null)
      .map((it) => it.s.trim())
      .join(' ')
      .trim()
      .normalize('NFC');
    const nums = l.items.filter((it) => giua(it) >= x0 && so_vn(it.s) !== null);
    if (/^[a-dđ]\)/i.test(lab)) continue;
    const ms = /^(A|B|C|D|Đ)(\s|$)/.exec(lab);
    if (ms) {
      sec = ms[1]!;
      lab = lab.slice(1).trim();
    }
    const code = /^(\d+(?:\.\d+)?)(\s|$)/.exec(lab)?.[1] ?? '';
    if (!code && !ms) continue;
    if (!nums.length) continue;
    const v: Hang = {};
    for (const it of nums) {
      let best = cols[0]!;
      for (const c of cols) if (Math.abs(c.c - giua(it)) < Math.abs(best.c - giua(it))) best = c;
      v[best.k] = (v[best.k] ?? 0) + so_vn(it.s)!;
    }
    T.set(sec + (code ? `.${code}` : ''), v);
  }
  const tong = (k: string): number => {
    const v = T.get(k);
    if (!v) return 0;
    return v.CONG ?? (v.BHXH ?? 0) + (v.BHYT ?? 0) + (v.BHTN ?? 0) + (v.BHTNLD ?? 0);
  };
  const lon = (k: string): number => {
    const v = T.get(k);
    return v ? Math.max(v.BHXH ?? 0, v.BHYT ?? 0, v.BHTN ?? 0, v.BHTNLD ?? 0) : 0;
  };
  o.so_ld = lon('Đ.1') || lon('A.1');
  o.quy_luong = lon('B.2');
  o.ky_truoc_thua = tong('A.2.1');
  o.ky_truoc_thieu = tong('A.2.2');
  o.ky_truoc_lai = tong('A.3');
  o.phat_sinh = tong('B.3');
  o.dieu_chinh = tong('B.4.1') - tong('B.4.2') + tong('B.4.3');
  o.lai = tong('B.5.3');
  o.de_lai = tong('B.6');
  o.da_nop = tong('C');
  o.ck_thua = tong('Đ.2.1');
  o.ck_thieu = tong('Đ.2.2');
  o.ck_lai = tong('Đ.3');
  if (!o.ky) o.canh_bao.push('Không đọc được tháng của thông báo.');
  if (!o.ma_don_vi) o.canh_bao.push('Không đọc được mã đơn vị.');
  return o;
}

export type SoC12 = Pick<
  SoLieuC12,
  | 'ky_truoc_thieu'
  | 'ky_truoc_thua'
  | 'ky_truoc_lai'
  | 'phat_sinh'
  | 'dieu_chinh'
  | 'lai'
  | 'de_lai'
  | 'da_nop'
  | 'ck_thieu'
  | 'ck_thua'
  | 'ck_lai'
>;

export interface SoGhiC12 {
  ky_truoc_no: number;
  phat_sinh: number;
  tien_lai: number;
  so_da_nop: number;
  con_no: number;
  so_thua: number;
  so_phai_nop: number;
  /** Khác 0: số liệu không cân, đã lấy số "chuyển kỳ sau" của cơ quan BHXH làm chuẩn. */
  lech: number;
}

/** `nb_calc_`: số ghi sổ của một thông báo. */
export function tinh_c12(it: SoC12): SoGhiC12 {
  const n = Math.round;
  const ky_truoc_no = n(it.ky_truoc_thieu) + n(it.ky_truoc_lai) - n(it.ky_truoc_thua);
  const phat_sinh = n(it.phat_sinh) + n(it.dieu_chinh);
  const tien_lai = n(it.lai);
  const so_da_nop = n(it.da_nop);
  const con_no = Math.max(0, n(it.ck_thieu) + n(it.ck_lai));
  const so_thua = n(it.ck_thua);
  let phai = ky_truoc_no + phat_sinh + tien_lai - n(it.de_lai);
  const lech = phai - so_da_nop - (con_no - so_thua);
  if (Math.abs(lech) > 2) phai = so_da_nop + con_no - so_thua;
  return {
    ky_truoc_no,
    phat_sinh,
    tien_lai,
    so_da_nop,
    con_no,
    so_thua,
    so_phai_nop: Math.max(0, phai),
    lech: Math.abs(lech) > 2 ? lech : 0,
  };
}

/** `NB_LOAI_DN`: chữ chỉ loại hình doanh nghiệp, bỏ khi so tên. */
const LOAI_DN =
  /\b(cong ty|cty|tnhh|co phan|cp|mtv|mot thanh vien|hai thanh vien|tm|dv|tmdv|thuong mai|dich vu|san xuat|sx|xuat nhap khau|xnk|ho kinh doanh|hkd|doanh nghiep tu nhan|dntn|chi nhanh|va)\b/g;

/** `nb_nameKey_`. */
export function khoa_ten_don_vi(s: string | null): string {
  return chu_khong_dau(s ?? '', Number.POSITIVE_INFINITY)
    .toLowerCase()
    .replace(LOAI_DN, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Phần so tên của `nb_findKH_`: chọn khi trùng hẳn, hoặc giống từ 80% và hơn hẳn người thứ hai; trả kèm tối
 * đa 6 khách giống từ 60% để chọn tay.
 */
export function nhan_khach_theo_ten<T extends { ten_dn: string | null }>(
  ten_dv: string,
  ds: readonly T[],
): { chon: T | null; goi_y: T[] } {
  const key = khoa_ten_don_vi(ten_dv);
  const cands: { kh: T; sc: number }[] = [];
  if (key) {
    const tk = key.split(' ');
    for (const kh of ds) {
      const k2 = khoa_ten_don_vi(kh.ten_dn);
      if (!k2) continue;
      if (k2 === key) {
        cands.unshift({ kh, sc: 2 });
        continue;
      }
      const t2 = k2.split(' ');
      const sc = tk.filter((w) => t2.includes(w)).length / Math.max(tk.length, t2.length);
      if (sc >= 0.6) cands.push({ kh, sc });
    }
    cands.sort((a, b) => b.sc - a.sc);
  }
  const [dau, nhi] = cands;
  const mot = dau && (dau.sc === 2 || (dau.sc >= 0.8 && (!nhi || nhi.sc < dau.sc)));
  return { chon: mot ? dau.kh : null, goi_y: cands.slice(0, 6).map((c) => c.kh) };
}

/** `nb_kpcdDefault_`: theo hồ sơ khách; chưa đặt thì có khi đơn vị có lao động. */
export function co_dong_kpcd(
  dong_kpcd: boolean | null,
  co_lao_dong: boolean | null,
  so_lao_dong: number,
): boolean {
  if (dong_kpcd !== null) return dong_kpcd;
  return so_lao_dong > 0 || co_lao_dong === true;
}

/** Kinh phí công đoàn = tỷ lệ % × quỹ lương đóng BHXH. */
export const tien_kpcd = (quy_luong: number, ty_le: number): number =>
  Math.round((Math.round(quy_luong) * ty_le) / 100);

/** `nb_cfg_`: tỷ lệ KPCĐ hợp lệ trong (0, 10], sai thì 2. */
export function ty_le_kpcd(gia_tri: string | null): number {
  const t = Number((gia_tri ?? '2').replace(',', '.'));
  return t > 0 && t <= 10 ? t : 2;
}
