/**
 * Hồ sơ & dữ liệu (menu 22, K08): nợ thuế, nợ BHXH/KPCĐ, cơ quan quản lý của khách. Hàm thuần.
 *
 * Nguồn (hệ cũ 3.16.26, chỉ đọc; **chưa đối chiếu** 3.16.28/29): `Api.js:api_save_` (còn nợ, khoản và hạn mặc
 * định), `TaxData.js:nb_han_`, `nb_c12Save_` (chuyển kỳ sau), `Bosung.js:CQ_LOAI`, `cq_cuPhap_`,
 * `Qr.js:vqr_ascii_`.
 */
import { ngay_trong_thang, type Ky } from './ky.js';

export type TrangThaiNo = 'con_no' | 'da_nop_du' | 'da_chuyen_ky_sau';

export interface SoTienNo {
  so_phai_nop: number;
  so_da_nop: number;
  /** Chỉ nợ thuế có; nợ bảo hiểm truyền 0. */
  tien_phat: number;
}

/**
 * Còn nợ = phải nộp + tiền phạt − đã nộp (âm khi nộp thừa). Dòng đã chuyển kỳ sau giữ còn nợ 0 (nợ đã nằm ở
 * thông báo kỳ sau) cho tới khi có người sửa số tiền.
 */
export function tinh_no(
  v: SoTienNo,
  giu_chuyen_ky = false,
): { con_no: number; trang_thai: TrangThaiNo } {
  if (giu_chuyen_ky) return { con_no: 0, trang_thai: 'da_chuyen_ky_sau' };
  const con_no = v.so_phai_nop + v.tien_phat - v.so_da_nop;
  return { con_no, trang_thai: con_no > 0 ? 'con_no' : 'da_nop_du' };
}

export type NgayNopBh = 20 | 30;

/** Hạn nộp BHXH, KPCĐ của kỳ: ngày 20 hoặc 30 tháng sau, tháng ngắn thì ngày cuối tháng. */
export function han_nop_bh(ky: Ky, ngay: NgayNopBh): string {
  const nam = Number(ky.slice(0, 4));
  const thang = Number(ky.slice(5, 7));
  return thang === 12 ? ngay_trong_thang(nam + 1, 1, ngay) : ngay_trong_thang(nam, thang + 1, ngay);
}

export interface DongNoBh {
  id: string;
  ky: string | null;
  /** null coi là BHXH (dòng trước khi có cột khoản). */
  khoan: string | null;
  trang_thai: string | null;
}

/**
 * Các dòng được đánh dấu "đã chuyển kỳ sau" khi có thông báo kỳ `ky`: nợ BHXH còn nợ của kỳ trước đó.
 * Kinh phí công đoàn không chuyển. Gọi lại không chọn thêm dòng nào.
 */
export function dong_bh_chuyen_ky<T extends DongNoBh>(ds: readonly T[], ky: Ky): T[] {
  return ds.filter((r) => la_bhxh(r.khoan) && !!r.ky && r.ky < ky && r.trang_thai === 'con_no');
}

export const la_bhxh = (khoan: string | null): boolean => !khoan || khoan === 'bhxh_bhyt_bhtn';

/** Loại cơ quan gợi ý (thứ tự hiển thị); người dùng được gõ loại khác. */
export const LOAI_CO_QUAN = [
  'Thuế',
  'Bảo hiểm xã hội',
  'Công đoàn',
  'Hải quan',
  'Sở Kế hoạch & Đầu tư',
  'Kho bạc Nhà nước',
  'Ủy ban nhân dân',
  'Quản lý thị trường',
  'Khác',
] as const;

export function thu_tu_loai_co_quan(loai: string | null): number {
  const i = (LOAI_CO_QUAN as readonly string[]).indexOf(loai ?? '');
  return i < 0 ? 50 : i;
}

/** Chữ in hoa không dấu, chỉ A-Z, số và khoảng trắng (nội dung chuyển khoản). */
export function chu_khong_dau(s: string, toi_da = 120): string {
  return s
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9 ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, toi_da)
    .trim();
}

/** Thay `{MaDonVi} {TenKH} {MST} {Thang} {Nam}` (một hoặc hai ngoặc) trong cú pháp nộp tiền. */
export function cu_phap_nop(
  cu_phap: string | null,
  v: { ma_don_vi: string | null; ten_dn: string | null; mst: string | null; ky: Ky },
): string {
  const cp = (cu_phap ?? '').trim();
  if (!cp) return '';
  const map: Record<string, string> = {
    MaDonVi: v.ma_don_vi ?? '',
    TenKH: chu_khong_dau(v.ten_dn ?? ''),
    MST: v.mst ?? '',
    Thang: `${v.ky.slice(5, 7)}/${v.ky.slice(0, 4)}`,
    Nam: v.ky.slice(0, 4),
  };
  return cp
    .replace(/\{\{?\s*(MaDonVi|TenKH|MST|Thang|Nam)\s*\}?\}/g, (_, k: string) => map[k]!)
    .replace(/\s{2,}/g, ' ')
    .trim();
}
