/**
 * Gia hạn dịch vụ có thời hạn và chữ ký số (S18, việc 2.2). Hàm thuần: không gửi thư, không ghi database.
 *
 * Nguồn (hệ cũ, chỉ đọc): `Assets.js:cks_end_`, `cks_view_`, `cks_beforeSave_`, `cks_renew_`, `cks_reminders_`;
 * `Sales.js:gh_list_`, `gh_moc_`, `gh_mark_`, `gh_tasks_`. Tên "gia hạn" ở hệ mới đã là gia hạn thanh toán
 * (`fin.gia_han_tt`), nên dịch vụ có hạn dùng `dich_vu_co_han`, `chu_ky_so`.
 */
import { cong_ngay, so_ngay_giua } from './ky.js';

/** `Assets.js:CKS_WARN_DAYS`: còn dưới số ngày này là "sắp hết hạn", và là ngưỡng tạo việc nhắc mặc định. */
export const CKS_NGAY_CANH_BAO = 30;
/** `Sales.js:GH_MOC_MACDINH`. */
export const MOC_NHAC_GIA_HAN = [60, 30, 15, 7, 0] as const;
/** Hết hạn quá số ngày này thì thôi tạo việc nhắc (`cks_reminders_`, `gh_tasks_`). */
export const NGAY_THOI_NHAC_QUA_HAN = 60;
export const CKS_LICH_SU_TOI_DA = 30;
/** Mốc và ngưỡng xa nhất được cài. */
export const NGAY_NHAC_TOI_DA = 365;
export const SO_MOC_NHAC_TOI_DA = 10;

/** Cài đặt nhắc gia hạn (S26): `GH_MocNhac` (tên và định dạng hệ cũ), `GH_NguongTaoViec`. */
export interface CauHinhGiaHan {
  /** Còn đúng số ngày này thì nhắc trong app. */
  readonly moc_nhac: readonly number[];
  /** Còn dưới số ngày này thì tạo việc. Không đổi nhãn "sắp hết hạn" của chữ ký số. */
  readonly nguong_tao_viec: number;
}

export const CAU_HINH_GIA_HAN_MAC_DINH: CauHinhGiaHan = {
  moc_nhac: MOC_NHAC_GIA_HAN,
  nguong_tao_viec: CKS_NGAY_CANH_BAO,
};

/** Chuỗi chữ số trong khoảng cho phép; chuỗi trống, số âm, số lẻ, chữ thì `null`. */
function so_ngay_cai(chuoi: string): number | null {
  const s = chuoi.trim();
  if (!/^\d+$/.test(s)) return null;
  const n = Number(s);
  return n <= NGAY_NHAC_TOI_DA ? n : null;
}

/**
 * Đọc hai cài đặt dạng chuỗi (`gh_daily_`: `GH_MocNhac` = "60,30,15,7,0"). Phần tử sai bị bỏ; không còn mốc nào,
 * hoặc ngưỡng sai, thì dùng mặc định. Mốc trả về bỏ trùng, sắp giảm dần.
 */
export function doc_cau_hinh_gia_han(moc: string, nguong: string): CauHinhGiaHan {
  const ds = [
    ...new Set(
      moc
        .split(',')
        .map(so_ngay_cai)
        .filter((n): n is number => n !== null),
    ),
  ]
    .sort((a, b) => b - a)
    .slice(0, SO_MOC_NHAC_TOI_DA);
  const n = so_ngay_cai(nguong);
  return {
    moc_nhac: ds.length ? ds : CAU_HINH_GIA_HAN_MAC_DINH.moc_nhac,
    nguong_tao_viec: n || CAU_HINH_GIA_HAN_MAC_DINH.nguong_tao_viec,
  };
}

const MA_GOI = /(\d+)/;

/** `cks_years_`: số năm của gói, 0 khi không đọc được. */
export function so_nam_goi(goi: string | null | undefined): number {
  const m = MA_GOI.exec(String(goi ?? '').replace('nam_', ''));
  return m ? Number(m[1]) : 0;
}

/** `cks_end_`: hiệu lực đến = ngày bắt đầu + n năm − 1 ngày. `null` khi thiếu ngày hoặc gói. */
export function cks_den_ngay(tu_ngay: string | null, goi: string | null): string | null {
  const y = so_nam_goi(goi);
  if (!tu_ngay || !y) return null;
  const [nam, thang, ngay] = tu_ngay.split('-').map(Number) as [number, number, number];
  // Giống `Date.setFullYear` của hệ cũ: 29/02 sang năm không nhuận thành 01/03.
  const d = new Date(Date.UTC(nam + y, thang - 1, ngay));
  return cong_ngay(d.toISOString().slice(0, 10), -1);
}

export type TinhTrangCks =
  'het_han' | 'sap_het_han' | 'con_han' | 'dang_dung' | 'da_thay_the' | 'ngung_su_dung';

/** Số ngày còn lại: âm khi đã quá hạn (`diffDays_(den, hom_nay)`). */
export const con_lai = (den_ngay: string, hom_nay: string): number =>
  so_ngay_giua(den_ngay, hom_nay);

/**
 * `cks_view_`: bản đã ngừng hoặc đã thay thế thì hiện đúng trạng thái và không cảnh báo; còn lại theo số ngày.
 * Trả `null` khi chưa có hạn.
 */
export function tinh_trang_cks(
  trang_thai_sd: string | null,
  den_ngay: string | null,
  hom_nay: string,
): TinhTrangCks | null {
  const sd = trang_thai_sd ?? 'dang_dung';
  if (sd === 'da_thay_the' || sd === 'ngung_su_dung') return sd;
  if (!den_ngay) return null;
  const left = con_lai(den_ngay, hom_nay);
  return left <= 0 ? 'het_han' : left < CKS_NGAY_CANH_BAO ? 'sap_het_han' : 'con_han';
}

export interface KiemCksVao {
  readonly nha_cung_cap: string | null;
  readonly tu_ngay: string | null;
  readonly goi_nam: string | null;
  readonly den_ngay: string | null;
}

/**
 * `cks_beforeSave_`. `den_ngay_nhap` là hạn người dùng gửi lên (nếu có). Hạn tự tính khi đổi ngày bắt đầu hoặc
 * gói mà không nhập hạn, hoặc khi chưa có hạn. Trả hạn cuối cùng hoặc lỗi tiếng Việt.
 */
export function chuan_cks(
  moi: KiemCksVao,
  cu: KiemCksVao | null,
  den_ngay_nhap: string | null | undefined,
): { den_ngay: string } | { loi: string } {
  if (!moi.nha_cung_cap) return { loi: 'Chọn nhà cung cấp chữ ký số.' };
  const doi_goc = !cu || moi.tu_ngay !== cu.tu_ngay || moi.goi_nam !== cu.goi_nam;
  const nhap = !!den_ngay_nhap && (!cu || den_ngay_nhap !== cu.den_ngay);
  let den = den_ngay_nhap ? den_ngay_nhap : moi.den_ngay;
  if (moi.tu_ngay && moi.goi_nam && !nhap && (doi_goc || !moi.den_ngay)) {
    den = cks_den_ngay(moi.tu_ngay, moi.goi_nam);
  }
  if (!den) return { loi: 'Nhập ngày bắt đầu và gói (hoặc ngày hết hạn).' };
  if (moi.tu_ngay && den < moi.tu_ngay) return { loi: 'Ngày hết hạn phải sau ngày bắt đầu.' };
  return { den_ngay: den };
}

export interface GiaHanCks {
  readonly tu_ngay: string;
  readonly den_ngay: string;
  readonly goi_nam: string;
}

/**
 * `cks_renew_`: kỳ mới. `tu_ngay` mặc định là hạn cũ + 1 nếu chưa hết, ngược lại hôm nay; hạn tính từ gói trừ khi
 * người dùng nhập. Lỗi tiếng Việt khi hạn mới không sau ngày bắt đầu.
 */
export function ky_gia_han_cks(
  cu: { den_ngay: string | null; goi_nam: string | null },
  nhap: { tu_ngay?: string | null; den_ngay?: string | null; goi_nam?: string | null },
  hom_nay: string,
): GiaHanCks | { loi: string } {
  const goi = nhap.goi_nam || cu.goi_nam || 'nam_1';
  const tu =
    nhap.tu_ngay || (cu.den_ngay && cu.den_ngay >= hom_nay ? cong_ngay(cu.den_ngay, 1) : hom_nay);
  const den = nhap.den_ngay || cks_den_ngay(tu, goi);
  if (!den) return { loi: 'Nhập ngày hết hạn mới hoặc chọn gói.' };
  if (den <= tu) return { loi: 'Ngày hết hạn mới phải sau ngày bắt đầu.' };
  return { tu_ngay: tu, den_ngay: den, goi_nam: goi };
}

export type NhomHan = 'het' | 'd7' | 'd15' | 'd30' | 'd60';

/** `gh_moc_` và thống kê của `gh_list_`. */
export function nhom_han(so_ngay_con_lai: number): NhomHan {
  if (so_ngay_con_lai <= 0) return 'het';
  if (so_ngay_con_lai <= 7) return 'd7';
  if (so_ngay_con_lai <= 15) return 'd15';
  if (so_ngay_con_lai <= 30) return 'd30';
  return 'd60';
}

/** Hôm nay có phải một mốc nhắc không (`gh_daily_`). */
export const la_moc_nhac = (so_ngay_con_lai: number, moc: readonly number[] = MOC_NHAC_GIA_HAN) =>
  moc.includes(so_ngay_con_lai);

export interface MucNhac {
  readonly ref: string;
  readonly loai: 'cks' | 'dv';
  readonly con_lai: number;
  readonly trang_thai_lh: string | null;
}

export interface LocNhac {
  readonly days?: number;
  readonly chi_het?: boolean;
  readonly bo_het?: boolean;
  /** `chua` = chưa `da_gia_han`/`khong_gia_han`. */
  readonly trang_thai_lh?: string;
  readonly loai?: 'cks' | 'dv';
}

const DA_XONG = ['da_gia_han', 'khong_gia_han'];

/** `gh_list_`: mục có nằm trong danh sách nhắc không. */
export function trong_danh_sach_nhac(m: MucNhac, loc: LocNhac): boolean {
  const days = loc.days ?? 60;
  if (loc.chi_het) {
    if (m.con_lai > 0) return false;
  } else if (m.con_lai > days) return false;
  if (!loc.chi_het && loc.bo_het && m.con_lai < 0) return false;
  if (m.con_lai < (loc.chi_het ? -365 : -60)) return false;
  const lh = m.trang_thai_lh ?? 'chua_lien_he';
  if (loc.trang_thai_lh === 'chua') {
    if (DA_XONG.includes(lh)) return false;
  } else if (loc.trang_thai_lh && lh !== loc.trang_thai_lh) return false;
  if (loc.loai && m.loai !== loc.loai) return false;
  return true;
}

export function thong_ke_nhac(ds: readonly { con_lai: number }[]): Record<NhomHan, number> {
  const t: Record<NhomHan, number> = { het: 0, d7: 0, d15: 0, d30: 0, d60: 0 };
  for (const m of ds) t[nhom_han(m.con_lai)]++;
  return t;
}

export interface NhacViec {
  readonly loai: MucNhac['loai'];
  readonly con_lai: number;
  readonly trang_thai_lh: string | null;
  readonly khach_trang_thai: string | null;
}

/**
 * Có tạo việc nhắc không (`cks_reminders_`, `gh_tasks_`): còn dưới `nguong` ngày (mặc định 30), chưa quá hạn 60
 * ngày, khách không `ngung`/`da_thanh_ly`, chưa `khong_gia_han`. Dịch vụ còn bỏ qua `da_gia_han` (`gh_tasks_`);
 * chữ ký số thì không, đúng `cks_reminders_` (dữ liệu cũ đã gia hạn vẫn ghi `da_gia_han` cho kỳ mới).
 */
export function can_tao_viec_nhac(m: NhacViec, nguong: number = CKS_NGAY_CANH_BAO): boolean {
  if (m.con_lai >= nguong || m.con_lai < -NGAY_THOI_NHAC_QUA_HAN) return false;
  if (m.trang_thai_lh === 'khong_gia_han') return false;
  if (m.loai === 'dv' && m.trang_thai_lh === 'da_gia_han') return false;
  return !['ngung', 'da_thanh_ly'].includes(m.khach_trang_thai ?? '');
}

/** Hạn xử lý việc nhắc: hạn − 3 ngày, hoặc hôm nay khi đã quá hạn. */
export const han_xu_ly_viec_nhac = (den_ngay: string, hom_nay: string) =>
  den_ngay < hom_nay ? hom_nay : cong_ngay(den_ngay, -3);

/** Khóa chống trùng việc nhắc: một việc cho mỗi (bản ghi, hạn). `Ky` của việc cũ là `ID@DenNgay`. */
export const khoa_viec_nhac = (code: string, den_ngay: string) => `${code}@${den_ngay}`;

/** `gh_mark_`: ghi nhận "không gia hạn" kéo theo trạng thái dịch vụ / chữ ký số. */
export const khong_gia_han_keo_theo = (loai: 'cks' | 'dv') =>
  loai === 'dv'
    ? ({ trang_thai: 'ngung' } as const)
    : ({ trang_thai_sd: 'ngung_su_dung' } as const);
