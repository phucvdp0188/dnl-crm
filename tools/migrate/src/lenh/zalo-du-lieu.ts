/**
 * `ZaloLog` và `TraoDoi` (S7-M3 lát d, ADR-010 mục 4, Q21): cột dẫn xuất không khai được 1-1 trong `spec.ts`.
 *
 * - `ZaloLog` → `crm.zalo_su_kien` (`nguon = 'chuyen_du_lieu'`). Dòng "Nhận" là tin khách đã xử lý, "Nhận (chưa
 *   liên kết)" vào hộp chưa liên kết (`chua_lien_ket`), "Liên kết" là sự kiện nhắn mã. Dòng gửi và lỗi
 *   (`Zalo tư vấn`, `ZNS`, `Email`, `Giữ kết nối`, `Lỗi …`) giữ làm lịch sử với `trang_thai = 'bo_qua'`
 *   (không bao giờ được xử lý lại, không phải hàng đợi gửi: `sys.tin_di` chỉ chứa tin còn việc phải làm).
 * - `TraoDoi` → `crm.trao_doi`.
 * - **Nội dung chỉ giữ cho dòng trong 90 ngày gần nhất** (Q20, Q21); cũ hơn thì để trống và đặt
 *   `xoa_noi_dung_luc`, giống bước dọn của `jobs:daily`.
 * Không đoán: gặp kênh lạ thì `loai = 'khac'` kèm cảnh báo, không bỏ dòng.
 */
import type { Dong } from '../io.js';
import type { NguCanh } from '../mapping/quy-tac.js';

export type BanGhi = Record<string, unknown>;

export const SO_NGAY_GIU_NOI_DUNG = 90;
const NGAY_MS = 86_400_000;

const PHAN_LOAI: Readonly<Record<string, { loai: string; trang_thai: string }>> = {
  nhận: { loai: 'nhan', trang_thai: 'da_xu_ly' },
  'nhận (chưa liên kết)': { loai: 'nhan', trang_thai: 'chua_lien_ket' },
  'liên kết': { loai: 'lien_ket', trang_thai: 'da_xu_ly' },
  'zalo tư vấn': { loai: 'gui_tu_van', trang_thai: 'bo_qua' },
  zns: { loai: 'gui_zns', trang_thai: 'bo_qua' },
  email: { loai: 'gui_email', trang_thai: 'bo_qua' },
  'giữ kết nối': { loai: 'giu_ket_noi', trang_thai: 'bo_qua' },
  'lỗi token': { loai: 'loi_he_thong', trang_thai: 'bo_qua' },
  'lỗi đồng bộ': { loai: 'loi_he_thong', trang_thai: 'bo_qua' },
};

export function phan_loai_zalo_log(kenh: string): { loai: string; trang_thai: string } | undefined {
  return PHAN_LOAI[kenh.normalize('NFC').trim().toLowerCase()];
}

/** Còn trong thời hạn giữ nội dung (so với ngày nạp). */
export function con_han_noi_dung(luc: unknown, bay_gio: Date): boolean {
  const t = typeof luc === 'string' || luc instanceof Date ? new Date(luc).getTime() : NaN;
  return Number.isFinite(t) && bay_gio.getTime() - t <= SO_NGAY_GIU_NOI_DUNG * NGAY_MS;
}

function giu_noi_dung(ban_ghi: BanGhi, bay_gio: Date): void {
  if (
    ban_ghi.noi_dung !== null &&
    ban_ghi.noi_dung !== undefined &&
    !con_han_noi_dung(ban_ghi.luc_gui ?? ban_ghi.luc, bay_gio)
  ) {
    ban_ghi.noi_dung = null;
    ban_ghi.xoa_noi_dung_luc = bay_gio.toISOString();
  } else {
    ban_ghi.xoa_noi_dung_luc = null;
  }
}

/** Trả lý do bỏ dòng, hoặc `undefined`. */
export function chuyen_zalo_log(
  ban_ghi: BanGhi,
  dong: Dong,
  ctx: NguCanh,
  bay_gio: Date = new Date(),
): string | undefined {
  if (!ban_ghi.luc_gui) return 'Thiếu thời điểm (ThoiGian)';
  const kenh = String(dong.Kenh ?? '');
  const pl = phan_loai_zalo_log(kenh);
  if (!pl) {
    ctx.issues.them({
      muc_do: 'canh_bao',
      bang: ctx.sheet,
      code: ctx.code,
      cot: 'Kenh',
      gia_tri: kenh,
      ma_loi: 'kenh_la',
      thong_diep: 'Kênh không nhận ra, lưu là "khac" và không xử lý',
    });
  }
  ban_ghi.loai = pl?.loai ?? 'khac';
  ban_ghi.trang_thai = pl?.trang_thai ?? 'bo_qua';
  ban_ghi.nguon = 'chuyen_du_lieu';
  ban_ghi.ma_ngoai = `zl:${ctx.code}`;
  ban_ghi.uid = String(ban_ghi.uid ?? '');
  // Dòng nhận không có uid không dùng được trong hộp chưa liên kết (không gán được): giữ làm lịch sử.
  if (ban_ghi.uid === '' && ban_ghi.trang_thai === 'chua_lien_ket') ban_ghi.trang_thai = 'bo_qua';
  const ma_loi = String(dong.MaLoi ?? '').trim();
  const ket_qua = String(dong.KetQua ?? '').trim();
  if (pl?.trang_thai === 'bo_qua' || ban_ghi.trang_thai === 'bo_qua') {
    // Chỉ mã ngắn, không lấy câu lỗi nguyên văn (có thể kèm dữ liệu khách).
    ban_ghi.ket_qua_ma =
      ma_loi !== '' && ma_loi !== '0'
        ? `loi:${ma_loi.slice(0, 40)}`
        : /^lỗi/iu.test(ket_qua)
          ? 'loi'
          : 'da_gui';
  } else {
    ban_ghi.ket_qua_ma = null;
  }
  giu_noi_dung(ban_ghi, bay_gio);
  return undefined;
}

export function chuyen_trao_doi(
  ban_ghi: BanGhi,
  dong: Dong,
  ctx: NguCanh,
  bay_gio: Date = new Date(),
): string | undefined {
  if (!ban_ghi.khach_hang_id) return 'Thiếu khách hàng (MaKH)';
  if (!ban_ghi.luc) return 'Thiếu thời điểm (ThoiGian)';
  const ben = String(dong.BenGui ?? '')
    .normalize('NFC')
    .trim()
    .toLowerCase();
  ban_ghi.ben_gui =
    ben === 'khách' || ben === 'khach' || ben === 'khách hàng' ? 'khach' : 'nhan_vien';
  const ma_zalo = String(dong.MaZalo ?? '').trim();
  const kenh = String(dong.Kenh ?? '')
    .normalize('NFC')
    .trim()
    .toLowerCase();
  if (kenh.includes('zalo') || (kenh === '' && ma_zalo !== '')) ban_ghi.kenh = 'zalo';
  else if (kenh.includes('mail')) ban_ghi.kenh = 'email';
  else ban_ghi.kenh = 'cong_khach';
  ban_ghi.ma_ngoai = ma_zalo === '' ? null : ma_zalo;
  void ctx;
  if (ban_ghi.kenh === 'zalo') giu_noi_dung(ban_ghi, bay_gio);
  else ban_ghi.xoa_noi_dung_luc = null;
  return undefined;
}
