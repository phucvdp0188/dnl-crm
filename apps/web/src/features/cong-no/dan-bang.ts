/**
 * Đọc bảng người dùng dán từ Excel hoặc chọn file (nhập nợ cũ, bảng kê hóa đơn): nhận dòng tiêu đề
 * bằng tiếng Việt có hoặc không dấu, giữ ô là chuỗi. Thuần, không I/O; kiểm nghiệp vụ nằm ở API.
 */
import { doc_ngay_nhap, doc_tien } from '@dnl/domain';
import type { S } from '../../lib/kieu';
import { bangThanhBanGhi, docCsv } from '../ho-so/csv';

export const TOI_DA_DONG = 2000;
export const TOI_DA_BYTE = 2_000_000;

/** Dán từ Excel là tab; file CSV dùng phẩy hoặc chấm phẩy. */
export function docBangChu(van: string): string[][] {
  const t = van.replace(/^\uFEFF/, '');
  const dau = t.split(/\r?\n/, 1)[0] ?? '';
  if (!dau.includes('\t')) return docCsv(t);
  return t
    .split(/\r?\n/)
    .map((d) => d.split('\t'))
    .filter((h) => h.some((x) => x.trim() !== ''));
}

const chuanTieuDe = (s: string) =>
  s
    .replace(/[đĐ]/g, 'd')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

type BanGhi<K extends string> = Partial<Record<K, string>>;
export type KetQuaBang<K extends string> = { loi: string } | { loi: null; dong: BanGhi<K>[] };

/** Ghép cột theo tên gọi quen thuộc; cột lạ bỏ qua, thiếu cột bắt buộc thì báo. */
export function theoTieuDe<K extends string>(
  hang: string[][],
  tenCot: Record<K, readonly string[]>,
  batBuoc: readonly (readonly NoInfer<K>[])[],
): KetQuaBang<K> {
  const { cot, dong } = bangThanhBanGhi(hang);
  if (!cot.length) return { loi: 'Chưa có dữ liệu.' };
  const khoa = new Map<K, string>();
  for (const k of Object.keys(tenCot) as K[]) {
    const ten = [k, ...tenCot[k]].map(chuanTieuDe);
    const c = cot.find((x) => ten.includes(chuanTieuDe(x)));
    if (c !== undefined) khoa.set(k, c);
  }
  const thieu = batBuoc.filter((nhom) => !nhom.some((k) => khoa.has(k)));
  if (thieu.length)
    return {
      loi: `Thiếu cột: ${thieu.map((n) => n.map((k) => tenCot[k][0] ?? k).join(' hoặc ')).join(', ')}. Dòng đầu phải là tiêu đề cột.`,
    };
  if (!dong.length) return { loi: 'Chỉ có dòng tiêu đề, chưa có dữ liệu.' };
  if (dong.length > TOI_DA_DONG)
    return { loi: `Có ${dong.length} dòng, tối đa ${TOI_DA_DONG} dòng mỗi lần. Hãy chia nhỏ.` };
  return {
    loi: null,
    dong: dong.map((r) => {
      const o: BanGhi<K> = {};
      for (const [k, c] of khoa) if (r[c]) o[k] = r[c];
      return o;
    }),
  };
}

export const COT_NO_CU = {
  ma_khach: ['mã khách', 'mã kh', 'mã khách hàng'],
  mst: ['mã số thuế', 'msthue'],
  ten_khach: ['tên khách', 'tên khách hàng', 'khách hàng', 'tên đơn vị'],
  ky: ['kỳ', 'kỳ nợ'],
  so_tien: ['số tiền', 'tiền nợ', 'tổng tiền', 'số tiền nợ'],
  da_thu: ['đã thu', 'đã trả'],
  han_tt: ['hạn thanh toán', 'hạn tt'],
  dien_giai: ['diễn giải', 'nội dung'],
} as const;

export function docNoCu(hang: string[][]): KetQuaBang<keyof typeof COT_NO_CU> {
  const kq = theoTieuDe(hang, COT_NO_CU, [['ma_khach', 'mst', 'ten_khach'], ['so_tien']]);
  if (kq.loi !== null) return kq;
  const qua = kq.dong.findIndex((d) => Object.values(d).some((v) => v!.length > 300));
  return qua < 0 ? kq : { loi: `Dòng ${qua + 2} có ô dài quá 300 ký tự.` };
}

export const COT_BANG_KE = {
  so: ['số hóa đơn', 'số hđ', 'số', 'số hóa đơn gtgt'],
  ky_hieu: ['ký hiệu', 'ký hiệu hóa đơn'],
  mau_so: ['mẫu số', 'ký hiệu mẫu số'],
  ngay: ['ngày lập', 'ngày hóa đơn', 'ngày', 'ngày lập hóa đơn'],
  mst_nguoi_mua: ['mst người mua', 'mã số thuế người mua', 'mst', 'mã số thuế'],
  tong_tien: ['tổng tiền thanh toán', 'tổng tiền', 'tổng cộng', 'tổng thanh toán'],
} as const;

export type DongBangKe = S['ImportInvoicesInput']['dong'][number];

export interface BangKe {
  dong: DongBangKe[];
  /** Số dòng trong bảng của từng phần tử `dong` (tiêu đề là 1), để báo kết quả đúng chỗ. */
  soDong: number[];
  loi: { so: number; ly_do: string }[];
}

/** Dòng thiếu hoặc sai ngày, số tiền thì không gửi (API đòi đúng kiểu) và được liệt kê riêng. */
export function docBangKe(hang: string[][]): { loi: string } | ({ loi: null } & { kq: BangKe }) {
  const t = theoTieuDe(hang, COT_BANG_KE, [['so'], ['ngay'], ['mst_nguoi_mua'], ['tong_tien']]);
  if (t.loi !== null) return t;
  const kq: BangKe = { dong: [], soDong: [], loi: [] };
  t.dong.forEach((r, i) => {
    const so = i + 2;
    const ngay = doc_ngay_nhap(r.ngay);
    const tien = r.tong_tien ? doc_tien(r.tong_tien) : null;
    const lyDo = [
      !r.so && 'thiếu số hóa đơn',
      !ngay && 'ngày không đọc được',
      !r.mst_nguoi_mua && 'thiếu MST người mua',
      (tien === null || tien < 0) && 'tổng tiền không đọc được',
      [r.so, r.ky_hieu, r.mau_so].some((v) => (v?.length ?? 0) > 20) && 'số hoặc ký hiệu quá dài',
      (r.mst_nguoi_mua?.length ?? 0) > 30 && 'MST quá dài',
    ].filter(Boolean);
    if (lyDo.length) {
      kq.loi.push({ so, ly_do: lyDo.join('; ') });
      return;
    }
    kq.dong.push({
      so: r.so!,
      ...(r.ky_hieu ? { ky_hieu: r.ky_hieu } : {}),
      ...(r.mau_so ? { mau_so: r.mau_so } : {}),
      ngay: ngay!,
      mst_nguoi_mua: r.mst_nguoi_mua!,
      tong_tien: tien!,
    });
    kq.soDong.push(so);
  });
  return { loi: null, kq };
}

/** Một ô Excel (exceljs) thành chuỗi: ngày theo lịch, công thức lấy kết quả, chữ định dạng ghép lại. */
export function chuoiO(v: unknown): string {
  if (v === null || v === undefined) return '';
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? '' : v.toISOString().slice(0, 10);
  if (typeof v === 'object') {
    const o = v as { richText?: { text: string }[]; text?: unknown; result?: unknown };
    if (o.richText) return o.richText.map((x) => x.text).join('');
    if ('result' in o) return chuoiO(o.result);
    if ('text' in o) return chuoiO(o.text);
    return '';
  }
  return String(v);
}
