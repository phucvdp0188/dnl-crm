/**
 * Enum nghiệp vụ của module phí định kỳ, công nợ, đối chiếu, nhắc nợ (ADR-007 mục 3).
 * Tách riêng khỏi `enum-nghiep-vu.ts` để hai phiên S7-CN chạy song song không sửa cùng một chỗ;
 * `ENUM_NGHIEP_VU` gộp danh sách này vào nên `TenEnum`, `kiemEnum`, quy tắc `enum:` của ETL dùng được ngay.
 *
 * Nhãn lấy đúng từ hệ cũ (chỉ đọc): `Config.js:E.TT_CN`, `E.TT_DC`, danh sách tại chỗ của
 * `SCHEMA.GiaHanTT.TrangThai`, `SCHEMA.RuiRoNo.TrangThai`, các chuỗi `Billing.js:cn_adjust_`,
 * `Finance.js:fin_dcSend_`, `fin_nnSend_`, `fin_nnLog_`, `rr_notice_`, `rr_result_`, `gh_request_`
 * và các lựa chọn trên giao diện cũ (`AppFinance.html`).
 */
import { tao_enum } from './enum-tao.js';

export const ENUM_CONG_NO = {
  /** `Config.js:E.TT_CN` – trạng thái dòng công nợ. */
  TT_CN: tao_enum(['Chờ số liệu', 'Chưa thu', 'Thu 1 phần', 'Đã thu'], {
    'Thu 1 phần': 'thu_mot_phan',
  }),
  /** Mới: thay tiền tố trong `CongNo.DienGiai` (`[DVK…]`, `[NOCU]`). */
  NGUON_CN: tao_enum(['Phí định kỳ', 'Nợ cũ', 'Nhập tay']),
  /** Dạng kỳ của `fin.cong_no.ky` (`YYYY-MM`, `YYYY-Qn`, `YYYY`). */
  LOAI_KY: tao_enum(['Tháng', 'Quý', 'Năm']),
  /** `Billing.js:cn_adjust_` – loại giảm trừ. */
  LOAI_GIAM_TRU: tao_enum(
    ['Xóa nợ không thu được', 'Nợ đầu kỳ đã thu trước khi dùng app', 'Điều chỉnh khác'],
    {
      'Xóa nợ không thu được': 'xoa_no',
      'Nợ đầu kỳ đã thu trước khi dùng app': 'no_dau_ky_da_thu',
      'Điều chỉnh khác': 'dieu_chinh_khac',
    },
  ),
  /** `Config.js:E.TT_DC` – trạng thái biên bản đối chiếu. */
  TT_DC: tao_enum(['Nháp', 'Đã gửi', 'Khách đồng ý', 'Có chênh lệch', 'Đã xử lý']),
  /** `Finance.js:fin_dcSend_` – kênh gửi biên bản. Zalo của hệ cũ là dán tay, không qua API. */
  KENH_DC: tao_enum(['Email', 'Zalo', 'Ghi nhận'], { Zalo: 'zalo_tay' }),
  /** `NhacNo.Loai`: chuỗi tự do của hệ cũ, gom về danh sách này (xem `loai_goc`). */
  LOAI_NHAC_NO: tao_enum(
    [
      'Tự động',
      'Gửi tay',
      'Gọi điện',
      'Zalo',
      'Gặp trực tiếp',
      'Gửi văn bản',
      'Gia hạn',
      'Thông báo nợ lần 1',
      'Thông báo nợ lần 2',
      'TB tạm ngừng',
      'Rủi ro nợ',
      'Khác',
    ],
    {
      'Thông báo nợ lần 1': 'thong_bao_no_1',
      'Thông báo nợ lần 2': 'thong_bao_no_2',
      'TB tạm ngừng': 'thong_bao_tam_ngung',
      'Rủi ro nợ': 'rui_ro_ket_qua',
    },
  ),
  /** `NhacNo.Kenh`. */
  KENH_NHAC: tao_enum(
    ['Email', 'Điện thoại', 'Zalo', 'Gặp trực tiếp', 'Gửi văn bản', 'Nội bộ', 'Khác'],
    { 'Gặp trực tiếp': 'truc_tiep' },
  ),
  /** `Finance.js:gh_request_` – cấp duyệt đề nghị gia hạn. */
  CAP_DUYET_GH: tao_enum(['Trưởng nhóm', 'Giám đốc']),
  /** `Config.js:SCHEMA.GiaHanTT.TrangThai`. */
  TT_GH: tao_enum(['Chờ duyệt', 'Đã duyệt', 'Từ chối', 'Hủy']),
  /** `Config.js:SCHEMA.RuiRoNo.TrangThai`. */
  TT_RR: tao_enum(['Đang xử lý', 'Chờ GĐ duyệt tạm ngừng', 'Đã tạm ngừng', 'Đã giải quyết']),
} as const;

/**
 * Chuỗi `NhacNo.Loai` của hệ cũ → mã `LOAI_NHAC_NO`. Khớp đúng nhãn trước, rồi theo tiền tố
 * (`rr_result_` ghi `'Rủi ro nợ – ' + kết quả`, `rr_notice_` ghi `'Thông báo nợ lần ' + n`).
 * Không nhận ra: `null` (ETL ghi `khac` và giữ chuỗi gốc ở `loai_goc`).
 */
export function ma_loai_nhac_no(chuoi: string): string | null {
  const s = chuoi.trim().normalize('NFC');
  if (s === '') return null;
  const dung = ENUM_CONG_NO.LOAI_NHAC_NO.ma_cua_nhan[s];
  if (dung !== undefined) return dung;
  // `` của JS chỉ xét [A-Za-z0-9_] nên không dùng được sau chữ có dấu: dùng lookahead.
  if (/^Rủi ro nợ(?![\p{L}\p{N}])/u.test(s)) return 'rui_ro_ket_qua';
  if (/^Thông báo nợ lần\s*1\b/u.test(s)) return 'thong_bao_no_1';
  if (/^Thông báo nợ lần\s*2\b/u.test(s)) return 'thong_bao_no_2';
  if (/^(TB|Thông báo) tạm ngừng\b/u.test(s)) return 'thong_bao_tam_ngung';
  return null;
}
