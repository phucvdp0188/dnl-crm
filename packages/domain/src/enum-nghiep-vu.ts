/**
 * Enum nghiệp vụ của các bảng pilot. Hệ cũ lưu nhãn tiếng Việt (`Config.js:E` và các danh sách
 * khai báo tại chỗ trong `Config.js:SCHEMA`); hệ mới lưu mã không dấu (ADR-005, bổ sung S3).
 * Nhãn giữ nguyên để UI hiển thị và để ETL ánh xạ ngược.
 *
 * Quy tắc sinh mã: bỏ dấu (đ → d), chữ thường, ký tự khác [a-z0-9] thành `_`.
 * Ghi đè khi mã sinh ra khó đọc hoặc bắt đầu bằng số. Nhãn rỗng (`''`) nghĩa là "không chọn" → null.
 * Mã đã phát hành thì không đổi (dữ liệu trong DB phụ thuộc vào mã).
 */

import { ENUM_CONG_NO } from './enum-cong-no.js';
import { ENUM_VIEC_DINH_KY } from './enum-viec-dinh-ky.js';
import { tao_enum } from './enum-tao.js';

export { ma_khong_dau, tao_enum, type EnumNghiepVu } from './enum-tao.js';

/**
 * Nhãn có trong dữ liệu thật nhưng không có trong `Config.js:E` (nhập trực tiếp trên Sheet,
 * thấy khi chạy ETL trên export ẩn danh). Nối vào cuối danh sách.
 */
export const NHAN_BO_SUNG = {
  LINH_VUC: ['Thương mại'],
  CHU_KY_THU: ['Gói', '2 lần', '3 lần', '4 lần', '5 lần'],
  LOAI_SP: ['Chứng từ khấu trừ thuế'],
  /** S55: bản cũ khi báo giá có phiên bản mới (C8). */
  TT_BG: ['Thay thế'],
} as const;

export const ENUM_NGHIEP_VU = {
  // Config.js:E
  LOAI_HINH: tao_enum([
    'TNHH 1 TV',
    'TNHH 2 TV trở lên',
    'Cổ phần',
    'Doanh nghiệp tư nhân',
    'Hộ kinh doanh',
    'Khác',
  ]),
  LINH_VUC: tao_enum([
    'Dịch vụ',
    'Thương mại - Không XNK',
    'Thương mại - Có XNK',
    'Xây dựng',
    'Thi công',
    'Gia công',
    'Sản xuất',
    'Vận tải',
    'Ăn uống',
    'Khác',
    ...NHAN_BO_SUNG.LINH_VUC,
  ]),
  VAT: tao_enum(['0%', '5%', '8%', '10%', 'KCT', 'KKKNT'], {
    '0%': 'vat_0',
    '5%': 'vat_5',
    '8%': 'vat_8',
    '10%': 'vat_10',
  }),
  KY_KE_KHAI: tao_enum(['Tháng', 'Quý']),
  TINH_TRANG_DN: tao_enum([
    'Đang hoạt động',
    'Tạm ngừng kinh doanh',
    'Giải thể',
    'Khóa MST',
    'Bỏ ngang',
  ]),
  TT_KH: tao_enum(['Đang hợp tác', 'Tạm dừng', 'Hoàn thành dịch vụ', 'Đã thanh lý', 'Ngừng']),
  LOAI_KH: tao_enum(['Doanh nghiệp', 'Hộ kinh doanh', 'Cá nhân']),
  NGUON_KH: tao_enum(['Tự tìm', 'Giới thiệu', 'Facebook', 'Zalo', 'Website', 'Khách cũ', 'Khác']),
  TT_DV: tao_enum(['Đang dùng', 'Tạm dừng', 'Kết thúc']),
  // Gia hạn dịch vụ, chữ ký số (S18): `Config.js:E.TT_LH`, `TT_DVCH`, `TT_SD_CKS`, `GOI_CKS`
  TT_LH: tao_enum([
    'Chưa liên hệ',
    'Đã gửi email',
    'Đã nhắn Zalo',
    'Đã gọi',
    'Khách hẹn',
    'Đã gia hạn',
    'Không gia hạn',
  ]),
  TT_DVCH: tao_enum(['Đang dùng', 'Đã gia hạn', 'Ngừng']),
  TT_SD_CKS: tao_enum(['Đang dùng', 'Đã thay thế', 'Ngừng sử dụng'], {
    'Đang dùng': 'dang_dung',
    'Đã thay thế': 'da_thay_the',
    'Ngừng sử dụng': 'ngung_su_dung',
  }),
  // Hồ sơ & dữ liệu (K08): `Config.js:E.TT_GOI_HDDT`
  TT_GOI_HDDT: tao_enum(['Đang dùng', 'Ngừng dùng']),
  GOI_CKS: tao_enum(['1 năm', '2 năm', '3 năm', '4 năm'], {
    '1 năm': 'nam_1',
    '2 năm': 'nam_2',
    '3 năm': 'nam_3',
    '4 năm': 'nam_4',
  }),
  KY_THU_KH: tao_enum(['Tháng', 'Quý']),
  GD_CH: tao_enum(['Mới', 'Tư vấn', 'Báo giá', 'Đàm phán', 'Thắng', 'Thua']),
  LOAI_HDCH: tao_enum([
    'Gọi điện',
    'Zalo',
    'Gặp trực tiếp',
    'Email',
    'Ghi chú',
    'Đổi giai đoạn',
    'Báo giá',
  ]),
  TT_BG: tao_enum([
    'Nháp',
    'Đã gửi',
    'Khách đồng ý',
    'Yêu cầu sửa',
    'Chấp nhận',
    'Từ chối',
    'Hết hiệu lực',
    ...NHAN_BO_SUNG.TT_BG,
  ]),
  TG_CACH: tao_enum(['Song song', 'Lần lượt']),
  TG_HIEN: tao_enum(['Theo từng dịch vụ', 'Hiện ngày cụ thể', 'Chỉ ghi thời gian']),
  LOAI_HD: tao_enum(['Dịch vụ kế toán', 'Dịch vụ pháp lý - ĐKKD', 'Khác']),
  TT_HD: tao_enum(['Nháp', 'Hiệu lực', 'Sắp hết hạn', 'Hết hạn', 'Thanh lý']),
  NHOM_DV: tao_enum(['Kế toán', 'Thuế', 'Bảo hiểm', 'Pháp lý', 'Sản phẩm số', 'Khác']),
  CACH_TINH: tao_enum(['Cố định', 'Bậc thang', 'Bằng phí tháng 12']),
  CHU_KY_THU: tao_enum(['Tháng', 'Quý', 'Năm', '1 lần', ...NHAN_BO_SUNG.CHU_KY_THU], {
    '1 lần': 'mot_lan',
    '2 lần': 'hai_lan',
    '3 lần': 'ba_lan',
    '4 lần': 'bon_lan',
    '5 lần': 'nam_lan',
  }),
  LOAI_SP: tao_enum([
    '',
    'Chữ ký số',
    'Hóa đơn điện tử',
    'Có thời hạn khác',
    ...NHAN_BO_SUNG.LOAI_SP,
  ]),
  TG_DONVI: tao_enum(['', 'Ngày làm việc', 'Ngày', 'Tháng']),
  CACH_BAN: tao_enum(['Công ty bán & xuất HĐ', 'Giới thiệu – NCC thu trực tiếp'], {
    'Công ty bán & xuất HĐ': 'cong_ty_ban',
    'Giới thiệu – NCC thu trực tiếp': 'gioi_thieu_ncc_thu',
  }),
  HINH_THUC_GIAO: tao_enum(['Trực tiếp', 'Chuyển phát', 'Email', 'Online', 'Khác']),
  TT_DON: tao_enum(['Mới', 'Đang xử lý', 'Chờ hồ sơ', 'Đã giao', 'Hoàn thành', 'Hủy']),
  TT_TT_DON: tao_enum([
    'Chưa thanh toán',
    'Thanh toán một phần',
    'Đã thanh toán',
    'NCC thu trực tiếp',
  ]),
  TT_HHNCC: tao_enum(['Chờ NCC xác nhận', 'Chờ nhận hoa hồng', 'Nhận một phần', 'Đã nhận đủ']),
  TT_NCC: tao_enum(['Chờ xử lý', 'Đang xử lý', 'Đã hoàn thành', 'Từ chối']),
  LOAI_TC: tao_enum(['Thu', 'Chi']),
  HINH_THUC_TT: tao_enum(['Chuyển khoản', 'Tiền mặt']),
  DOI_TUONG_TC: tao_enum(['Khách hàng', 'Đối tác', 'Người giới thiệu', 'Nhân viên', 'Khác']),
  TT_DA: tao_enum(['Mới', 'Đang thực hiện', 'Chờ khách', 'Tạm dừng', 'Hoàn thành', 'Hủy']),
  LOAI_CV: tao_enum(['Định kỳ', 'Sự vụ']),
  UU_TIEN: tao_enum(['Thấp', 'Trung bình', 'Cao']),
  TT_CV: tao_enum([
    'Chưa bắt đầu',
    'Đang làm',
    'Chờ khách bổ sung',
    'Chờ duyệt',
    'Hoàn thành',
    'Hủy',
  ]),
  CONG_DOAN: tao_enum(['1', '2', '3'], { '1': 'soan', '2': 'nop_ra_gp', '3': 'ban_giao' }),
  GIAO_CHO: tao_enum(
    [
      'Quản lý dự án',
      'Thành viên (lần lượt)',
      'NV kế toán phụ trách khách',
      'NV pháp lý phụ trách khách',
    ],
    { 'Thành viên (lần lượt)': 'thanh_vien_lan_luot' },
  ),

  // Danh sách khai báo tại chỗ trong Config.js:SCHEMA
  /** KhachHang.KyKetXuat */
  KY_KET_XUAT: tao_enum(['', 'Tháng', 'Quý', 'Năm', 'Theo yêu cầu']),
  /** KhachHang.KyKiemKe */
  KY_KIEM_KE: tao_enum(['', 'Tháng', 'Quý', 'Năm']),
  /** KhachHang.HanNopBH: ngày của tháng sau kỳ */
  HAN_NOP_BH: tao_enum(['', '20', '30'], { '20': 'ngay_20', '30': 'ngay_30' }),
  /** BaoGia.MauVB */
  MAU_VB_BAO_GIA: tao_enum(['Báo giá chuẩn', 'Thư đề xuất dịch vụ', 'Báo giá thương hiệu']),
  /** BaoGia.TV_CamKetHoan, CH_DichVu.TV_CamKetHoan */
  CAM_KET_HOAN: tao_enum([
    '',
    'Hoàn trả toàn bộ phí dịch vụ',
    'Làm lại hồ sơ miễn phí',
    'Không ghi cam kết',
  ]),
  /** HopDong.MauVB */
  MAU_VB_HOP_DONG: tao_enum(
    [
      '',
      'Hợp đồng chuẩn',
      'Hợp đồng kèm điều khoản chung',
      'Hợp đồng nguyên tắc với đối tác',
      'Hợp đồng dịch vụ với đối tác (từng vụ)',
    ],
    {
      'Hợp đồng nguyên tắc với đối tác': 'nguyen_tac_doi_tac',
      'Hợp đồng dịch vụ với đối tác (từng vụ)': 'dich_vu_doi_tac_tung_vu',
    },
  ),
  /** Config.js:E.LOAI_VB (CH_MauVanBan.LoaiVB), S55 */
  LOAI_VB: tao_enum([
    'Báo giá',
    'Xác nhận đơn hàng',
    'Hợp đồng',
    'Phụ lục hợp đồng',
    'Đề nghị thanh toán',
    'Đề nghị tạm ứng',
    'Biên bản thanh lý hợp đồng',
    'Phiếu yêu cầu dịch vụ',
    'Biên bản đối soát',
    'Giấy ủy quyền',
  ]),
  /** Trạng thái văn bản sinh từ mẫu (S55, mới). */
  TT_VB: tao_enum(['Nháp', 'Đã gửi', 'Đã ký', 'Thay thế']),
  /** DonHang.BenThanhToan */
  BEN_THANH_TOAN: tao_enum(['', 'Bên A', 'Khách cuối']),
  // K18: đối tác, người giới thiệu (Config.js:E)
  TT_DT: tao_enum(['Đang hợp tác', 'Ngừng']),
  TT_HH: tao_enum(['Chưa chi', 'Đã chi']),
  // `Config.js:E.TT_GTD` (3.16.30)
  TT_GTD: tao_enum([
    'Đã gửi',
    'Đối tác đã nhận',
    'Cần bổ sung hồ sơ',
    'Đối tác đã liên hệ khách',
    'Đã gửi báo giá',
    'Khách đồng ý dùng',
    'Đã bàn giao',
    'Vướng mắc',
    'Khách không dùng',
    'Không nhận được',
  ]),
  HHGT_KIEU: tao_enum([
    '% hoa hồng công ty nhận',
    '% giá NCC bán',
    'Số tiền mỗi đơn',
    'Không tính',
  ]),
  /** DonHang.CachThanhToan */
  CACH_THANH_TOAN: tao_enum(['', 'Trả trước từng vụ', 'Đối soát cuối tháng']),
  /** DeXuat.TrangThai */
  TT_DX: tao_enum(['Chờ duyệt', 'Cần bổ sung', 'Đã duyệt', 'Đã chi', 'Từ chối', 'Đã hủy']),
  CHE_DO_DX: tao_enum(['Nối tiếp', 'Song song']),
  NHOM_DX: tao_enum(['Nhân sự', 'Tài chính', 'Hành chính', 'Nghiệp vụ', 'Khác']),
  // K26: lương và thù lao (Config.js:E)
  TT_KPI: tao_enum(['Đã chốt', 'NV đã xác nhận', 'Đã chi đợt 1', 'Đã chi đủ'], {
    'NV đã xác nhận': 'nv_xac_nhan',
  }),
  CHE_DO_LUONG: tao_enum(['3P', 'Công đoạn', 'Không áp dụng'], { '3P': 'luong_3p' }),
  CACH_THUE: tao_enum(['Lũy tiến', 'Khấu trừ 10%', 'Không khấu trừ'], {
    'Khấu trừ 10%': 'khau_tru_10',
  }),
  LOAI_L3P: tao_enum(['Tham số', 'Bậc P2', 'Phụ cấp', 'Nhóm P3', 'Thưởng chốt']),
  CACH_TL: tao_enum(['Cố định', '% giá bán'], { '% giá bán': 'phan_tram' }),
  // K23: báo cáo công việc, bàn giao (Config.js:E)
  LOAI_KY_NV: tao_enum(['Tuần', 'Tháng', 'Quý', 'Năm']),
  TT_BCNV: tao_enum(['Nháp', 'Đã gửi', 'Đã xem']),
  TT_BGNV: tao_enum(['Nháp', 'Đã chốt', 'Đã chuyển giao']),
  TT_BGKH: tao_enum(['Nháp', 'Đã bàn giao']),
  LY_DO_BGKH: tao_enum([
    'Kết thúc hợp đồng',
    'Khách tự làm kế toán',
    'Chuyển sang đơn vị khác',
    'Bàn giao định kỳ',
    'Khách yêu cầu',
    'Khác',
  ]),
  HINH_THUC_HS: tao_enum([
    'Bản gốc',
    'Bản sao',
    'File điện tử',
    'Bản gốc + file điện tử',
    'Thiết bị',
  ]),
  NGUON_BG: tao_enum([
    '',
    'Báo cáo đã nộp',
    'Chứng từ đã nhận',
    'Chữ ký số',
    'Tài khoản đăng nhập',
    'Hợp đồng',
    'Giấy phép KD',
    'Gói hóa đơn điện tử',
  ]),
  // Khảo sát hài lòng (`Manage.js:ks_*`, menu 14).
  TT_KS: tao_enum(['Chờ trả lời', 'Đã trả lời', 'Cần xử lý', 'Đã xử lý', 'Hết hạn']),
  LOAI_KS: tao_enum(['Sau hồ sơ', 'Định kỳ']),
  KENH_KS: tao_enum(['Email', 'Zalo', 'Link']),
  // Chiến dịch ZNS (`ZaloZNS.js`, menu 07). Hệ cũ lưu mã (`ngay`, `tuDong`, tag `1`…); ETL đổi sang đây.
  TT_ZNS_CD: tao_enum(['Nháp', 'Chờ duyệt', 'Từ chối', 'Đã duyệt', 'Đang gửi', 'Dừng', 'Xong']),
  LICH_ZNS: tao_enum(['Gửi ngay', 'Hẹn giờ', 'Chia đợt'], { 'Gửi ngay': 'ngay', 'Hẹn giờ': 'hen' }),
  NGUON_ZNS: tao_enum(['Tự động', 'Chiến dịch']),
  TT_ZNS_GUI: tao_enum(['Đang chờ', 'Thành công', 'Lỗi', 'Chặn', 'Không rõ']),
  TAG_ZNS: tao_enum(['Giao dịch', 'Chăm sóc', 'Quảng bá']),
  // Phí định kỳ, công nợ, đối chiếu, nhắc nợ (S7-CN, ADR-007) – xem `enum-cong-no.ts`.
  ...ENUM_CONG_NO,
  // Việc định kỳ, Bảng việc, báo cáo thuế (S7-M2, ADR-008) – xem `enum-viec-dinh-ky.ts`.
  ...ENUM_VIEC_DINH_KY,
} as const;

export type TenEnum = keyof typeof ENUM_NGHIEP_VU;

/** Nhãn cũ → mã. `''`/khoảng trắng → null. Nhãn lạ → undefined (người gọi ghi migration_issue). */
export function ma_enum(ten: TenEnum, nhan: string): string | null | undefined {
  const n = nhan.trim();
  if (n === '') return null;
  return ENUM_NGHIEP_VU[ten].ma_cua_nhan[n.normalize('NFC')];
}

export function nhan_enum(ten: TenEnum, ma: string): string | undefined {
  return ENUM_NGHIEP_VU[ten].nhan_cua_ma[ma];
}
