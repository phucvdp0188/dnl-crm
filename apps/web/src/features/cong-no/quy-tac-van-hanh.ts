/** Quy tắc thuần của đối chiếu, nhắc nợ, gia hạn, rủi ro nợ phí trên giao diện. */
import type { MauNhan } from '../../components/ui';
import type { S } from '../../lib/kieu';

export const MAU_DOI_CHIEU: Record<S['Reconciliation']['trang_thai'], MauNhan> = {
  nhap: 'thuong',
  da_gui: 'chinh',
  khach_dong_y: 'tot',
  co_chenh_lech: 'xau',
  da_xu_ly: 'tot',
};

export const MAU_GIA_HAN: Record<S['PaymentExtension']['trang_thai'], MauNhan> = {
  cho_duyet: 'canh',
  da_duyet: 'tot',
  tu_choi: 'xau',
  huy: 'thuong',
};

export const MAU_RUI_RO: Record<S['DebtRiskCase']['trang_thai'], MauNhan> = {
  dang_xu_ly: 'chinh',
  cho_gd_duyet_tam_ngung: 'canh',
  da_tam_ngung: 'xau',
  da_giai_quyet: 'tot',
};

/** Biên bản đã chốt chỉ gửi lại khi chọn "gửi lại" (API trả 409 `doi_chieu_da_chot`). */
export const daChot = (tt: S['Reconciliation']['trang_thai']) =>
  tt === 'khach_dong_y' || tt === 'da_xu_ly';

export const KET_QUA_GAP: Record<S['DebtRiskResult']['ket_qua'], string> = {
  hen_tra: 'Hẹn trả',
  cam_ket_tra: 'Cam kết trả',
  khong_dat: 'Không đạt',
  ghi_chu: 'Ghi chú',
};

export const canNgayHen = (kq: S['DebtRiskResult']['ket_qua']) =>
  kq === 'hen_tra' || kq === 'cam_ket_tra';

export const KENH_GAP: Record<NonNullable<S['DebtRiskResult']['kenh']>, string> = {
  truc_tiep: 'Gặp trực tiếp',
  dien_thoai: 'Điện thoại',
  zalo: 'Zalo',
  email: 'Email',
  khac: 'Khác',
};

export const LOAI_NHAT_KY: Record<S['DunningLogCreate']['loai'], string> = {
  goi_dien: 'Gọi điện',
  zalo: 'Nhắn Zalo',
  gap_truc_tiep: 'Gặp trực tiếp',
  khac: 'Khác',
};

/**
 * Số dư khách tự tính (đồng, có thể âm khi trả thừa). Trống → `undefined`; sai dạng → `null`.
 * Chấp nhận dấu chấm hoặc phẩy ngăn nghìn đúng nhóm ba chữ số.
 */
export function soDuKhach(s: string): number | undefined | null {
  const t = s.replace(/₫/g, '').replace(/\s/g, '');
  if (!t) return undefined;
  if (!/^-?(\d+|\d{1,3}([.,]\d{3})+)$/.test(t)) return null;
  const n = Number(t.replace(/[.,]/g, ''));
  return Math.abs(n) <= 999_999_999_999_999 ? n : null;
}

/** Chuỗi "7, 15, 30" → mốc nhắc; null nếu có mốc không phải số nguyên 1–365 hoặc quá 10 mốc. */
export function docMoc(s: string): number[] | null {
  const phan = s
    .split(/[,;\s]+/)
    .map((x) => x.trim())
    .filter(Boolean);
  if (!phan.length || phan.length > 10) return null;
  if (!phan.every((x) => /^\d{1,3}$/.test(x) && Number(x) >= 1 && Number(x) <= 365)) return null;
  return [...new Set(phan.map(Number))].sort((a, b) => a - b);
}

type TruongSo = Exclude<keyof S['DebtRiskConfig'], 'bat' | 'gui_tb' | 'tao_viec'>;

/** Ô số của cấu hình rủi ro: nhãn và khoảng API chấp nhận. */
export const O_RUI_RO: { ma: TruongSo; nhan: string; tu: number; den: number }[] = [
  { ma: 'm1', nhan: 'Mức 1: số tháng nợ', tu: 1, den: 120 },
  { ma: 'm2', nhan: 'Mức 2: số tháng nợ', tu: 1, den: 120 },
  { ma: 'm3', nhan: 'Mức 3: số tháng nợ', tu: 1, den: 120 },
  { ma: 'nguong', nhan: 'Bỏ qua nợ dưới (₫)', tu: 0, den: 999_999_999_999 },
  { ma: 'han1', nhan: 'Hạn xử lý mức 1 (ngày làm việc)', tu: 1, den: 60 },
  { ma: 'han2', nhan: 'Hạn xử lý mức 2 (ngày làm việc)', tu: 1, den: 60 },
  { ma: 'han3', nhan: 'Hạn xử lý mức 3 (ngày làm việc)', tu: 1, den: 60 },
  { ma: 'han_tb2', nhan: 'Hạn trả trong thông báo lần 2 (ngày)', tu: 1, den: 60 },
  { ma: 'lo_hen', nhan: 'Số lần lỡ hẹn thì lên mức 2', tu: 1, den: 20 },
  { ma: 'nguong_gd', nhan: 'Gia hạn cần Giám đốc khi từ (₫)', tu: 0, den: 999_999_999_999 },
  { ma: 'ngay_gd', nhan: 'Gia hạn cần Giám đốc khi quá (ngày)', tu: 1, den: 3650 },
  { ma: 'toi_da_lan', nhan: 'Số lần gia hạn trưởng nhóm được duyệt', tu: 1, den: 20 },
];

/** Số nguyên trong khoảng, hoặc null. */
export function soTrongKhoang(s: string, tu: number, den: number): number | null {
  const t = s.trim();
  if (!/^\d+$/.test(t)) return null;
  const n = Number(t);
  return n >= tu && n <= den ? n : null;
}
