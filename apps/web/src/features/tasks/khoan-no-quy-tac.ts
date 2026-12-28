/**
 * Quy tắc thuần của ô chọn khoản nợ trong form công việc thông báo nộp (`AppBosung.html:noSlot`).
 */
import { han_viec_thong_bao, nhan_enum, type LoaiKhoanNop } from '@dnl/domain';
import type { S } from '../../lib/kieu';

export type KhoanGan = S['TaskDebtRef'];

export interface KhoanNo extends KhoanGan {
  ten: string;
  ky: string | null;
  han_nop: string | null;
  con_no: number;
}

export const tuNoThue = (r: S['TaxDebt']): KhoanNo => ({
  loai: 'thue',
  id: r.id,
  ten: r.loai_thue ? (nhan_enum('LOAI_THUE', r.loai_thue) ?? r.loai_thue) : 'Thuế',
  ky: r.ky,
  han_nop: r.han_nop,
  con_no: r.con_no ?? 0,
});

export const tuNoBaoHiem = (r: S['InsuranceDebt']): KhoanNo => ({
  loai: 'bao_hiem',
  id: r.id,
  ten: r.khoan === 'kinh_phi_cong_doan' ? 'Kinh phí công đoàn' : 'BHXH, BHYT, BHTN',
  ky: r.ky,
  han_nop: r.han_nop,
  // Đã chuyển kỳ sau thì số nằm ở kỳ sau.
  con_no: r.trang_thai === 'da_chuyen_ky_sau' ? 0 : (r.con_no ?? 0),
});

const cung = (a: KhoanGan, b: KhoanGan) => a.loai === b.loai && a.id === b.id;

export const dangChon = (ds: readonly KhoanGan[], k: KhoanGan): boolean =>
  ds.some((x) => cung(x, k));

export function doiChon(ds: readonly KhoanGan[], k: KhoanGan, co: boolean): KhoanGan[] {
  const con = ds.filter((x) => !cung(x, k));
  return co ? [...con, { loai: k.loai, id: k.id }] : con;
}

/**
 * Khoản hiện trong ô: còn nợ hoặc đang chọn; `loai` rỗng là cả hai loại. Khoản đang chọn luôn hiện. Hạn nộp
 * sớm lên trước, chưa có hạn xuống cuối.
 */
export function khoanHien(
  tat_ca: readonly KhoanNo[],
  loai: LoaiKhoanNop | null,
  chon: readonly KhoanGan[],
): KhoanNo[] {
  return tat_ca
    .filter((k) => dangChon(chon, k) || (k.con_no > 0 && (!loai || k.loai === loai)))
    .sort((a, b) => (a.han_nop ?? '9').localeCompare(b.han_nop ?? '9'));
}

export const tongNo = (tat_ca: readonly KhoanNo[], chon: readonly KhoanGan[]): number =>
  tat_ca.filter((k) => dangChon(chon, k)).reduce((s, k) => s + k.con_no, 0);

/** Hạn xử lý gợi ý: trước hạn nộp sớm nhất trong các khoản chọn 2 ngày; không có hạn nộp thì không gợi ý. */
export function hanGoiY(
  tat_ca: readonly KhoanNo[],
  chon: readonly KhoanGan[],
  hom_nay: string,
): string | null {
  const han = tat_ca
    .filter((k) => dangChon(chon, k) && k.han_nop)
    .map((k) => k.han_nop!)
    .sort()[0];
  return han ? han_viec_thong_bao(han, hom_nay) : null;
}
