/**
 * Enum nghiệp vụ của module việc định kỳ, Bảng việc, báo cáo thuế (ADR-008).
 * Tách riêng như `enum-cong-no.ts`; `ENUM_NGHIEP_VU` gộp vào nên `TenEnum`, `kiemEnum`, quy tắc `enum:`
 * của ETL dùng được ngay.
 *
 * Nhãn lấy đúng từ `Config.js:E` (chỉ đọc), trừ ba danh sách mới ở hệ mới ghi ở cuối file.
 */
import { tao_enum } from './enum-tao.js';

export const ENUM_VIEC_DINH_KY = {
  /** `CH_MauCongViec.ChuKy`. */
  CHU_KY_CV: tao_enum(['Tháng', 'Quý', 'Năm', 'Sự vụ']),
  /** `HoSoChungTu.TrangThai`. */
  TT_CT: tao_enum(['Chưa nhận', 'Đã nhận', 'Thiếu', 'Không phát sinh']),
  /** `BaoCao.TrangThai`. */
  TT_BC: tao_enum([
    'Nháp',
    'Chờ TN duyệt',
    'Chờ GĐ duyệt',
    'Chờ KH duyệt',
    'Trả về',
    'Đã duyệt',
    'Đã nộp – chờ chấp nhận',
    'Chờ QL xác nhận',
    'Hoàn tất',
  ]),
  /** `BaoCao.TinhTrangPS`. */
  TINH_TRANG_PS: tao_enum(['Có phát sinh', 'Không phát sinh']),
  /** `CH_QuyTrinhDuyet.TinhTrangPS`. */
  TINH_TRANG_PS_CH: tao_enum(['Tất cả', 'Có phát sinh', 'Không phát sinh']),
  /** `CH_QuyTrinhDuyet.Ky` (hệ cũ không dùng cột này khi chọn quy trình). */
  KY_BC: tao_enum(['Tháng', 'Quý', 'Tháng/Quý', 'Năm', 'Lần phát sinh']),
  /** `BaoCao.KetQuaCQ`. */
  KQ_CQ: tao_enum(['Chấp nhận', 'Không chấp nhận']),
  /** `BaoCao_YeuCau.TrangThai`. */
  TT_YC: tao_enum(['Chưa xử lý', 'Đã xử lý']),
  LOAI_LICH: tao_enum(['Pháp luật', 'Quản lý DNL']),
  MANG_LICH: tao_enum([
    'Thuế',
    'Kế toán – Kiểm toán',
    'Bảo hiểm – Lao động',
    'Đầu tư – Doanh nghiệp',
    'Môi trường – Khác',
    'Nội bộ DNL',
  ]),
  CHU_KY_LICH: tao_enum(['Tháng', 'Quý', '6 tháng', 'Năm', 'Một lần'], { '6 tháng': 'sau_thang' }),
  /** `PMKT_ThongTin.CheDoKT`. */
  CHE_DO_KT: tao_enum(['TT 133', 'TT 99', 'TT 200 (cũ)'], { 'TT 200 (cũ)': 'tt_200' }),
  /** `CH_HeThongTK.CheDo`, `CH_MauTK.CheDo`. */
  HE_THONG_TK: tao_enum(['TT 133', 'TT 99']),
  PHAN_MEM_KT: tao_enum([
    'MISA SME',
    'MISA AMIS',
    'Fast Accounting',
    'Smart Pro',
    'Bravo',
    'Effect',
    'Excel',
    'Khác',
  ]),
  HINH_THUC_PM: tao_enum(['Online', 'Cài máy']),
  /** Năm cột phân quyền `PMKT_ThongTin.PQ_*`. */
  TT_PQ: tao_enum(['Có', 'Chưa', 'Không áp dụng']),
  /** `PMKT_KhoaSo.TrangThai`. */
  TT_KHOA_SO: tao_enum(['Đã khóa', 'Đã mở khóa']),
  LOAI_THUE: tao_enum(['GTGT', 'TNDN', 'TNCN', 'TTĐB', 'Nhà thầu', 'Khác']),
  /** `NoThue.TrangThai`. */
  TT_NO: tao_enum(['Còn nợ', 'Đã nộp đủ']),
  /** `NoBaoHiem.TrangThai`. */
  TT_NO_BH: tao_enum(['Còn nợ', 'Đã nộp đủ', 'Đã chuyển kỳ sau']),
  KHOAN_BH: tao_enum(['BHXH, BHYT, BHTN', 'Kinh phí công đoàn']),

  /* ---- Mới ở hệ mới (ADR-008) ---- */

  /**
   * `bao_cao_lich_su.hanh_dong` (Q9). Nhãn là **tiền tố** của chuỗi `BaoCao_LichSu.HanhDong` cũ;
   * ánh xạ bằng `phan_loai_hanh_dong`.
   */
  HANH_DONG_BC: tao_enum(
    [
      'Tạo phiếu',
      'Gửi duyệt',
      'Gửi lại sau bổ sung',
      'Trưởng nhóm duyệt',
      'Ban QL/GĐ duyệt',
      'Trả về',
      'Gửi cho khách duyệt',
      'Khách hàng duyệt',
      'Khách yêu cầu chỉnh sửa',
      'Nộp cơ quan',
      'Cơ quan chấp nhận',
      'Cơ quan KHÔNG chấp nhận',
      'QL xác nhận',
      'Yêu cầu kiểm tra lại',
      'Hoàn tất',
      'Gửi kết quả cho khách',
      'Ghi nợ thuế',
      'Quản lý xác nhận qua Bảng việc',
      'Khác',
    ],
    {
      'Tạo phiếu': 'tao',
      'Gửi lại sau bổ sung': 'gui_lai',
      'Trưởng nhóm duyệt': 'duyet_tn',
      'Ban QL/GĐ duyệt': 'duyet_gd',
      'Gửi cho khách duyệt': 'gui_kh',
      'Khách hàng duyệt': 'kh_duyet',
      'Khách yêu cầu chỉnh sửa': 'kh_yeu_cau_sua',
      'Nộp cơ quan': 'nop_cq',
      'Cơ quan chấp nhận': 'cq_chap_nhan',
      'Cơ quan KHÔNG chấp nhận': 'cq_tu_choi',
      'QL xác nhận': 'ql_xac_nhan',
      'Yêu cầu kiểm tra lại': 'kiem_tra_lai',
      'Gửi kết quả cho khách': 'gui_ket_qua',
      'Ghi nợ thuế': 'ghi_no_thue',
      'Quản lý xác nhận qua Bảng việc': 'ql_xac_nhan_bang_viec',
    },
  ),
  /** `ops.cong_viec_khoan_no.loai` (thay `CongViec.MaNo`). */
  LOAI_KHOAN_NO: tao_enum(['Thuế', 'Bảo hiểm']),
  /** `ops.khoa_so_nhat_ky.hanh_dong`. */
  HANH_DONG_KHOA_SO: tao_enum(['Khóa', 'Mở']),
} as const;

/**
 * Chuỗi `BaoCao_LichSu.HanhDong` cũ → mã `HANH_DONG_BC`. So **tiền tố**, phân biệt hoa thường như regex của
 * `BangViec.js:bv_qIdx_`. Chuỗi không nhận ra (thao tác bộ hồ sơ ở `Hoso.js`…) → `khac`; người gọi giữ nguyên văn.
 */
export function phan_loai_hanh_dong(chuoi: string | null | undefined): string {
  const s = (chuoi ?? '').normalize('NFC');
  const { ma, nhan_cua_ma } = ENUM_VIEC_DINH_KY.HANH_DONG_BC;
  return ma.find((m) => m !== 'khac' && s.startsWith(nhan_cua_ma[m]!)) ?? 'khac';
}

/** Hành động tính là "bị trả về" khi chấm điểm chất lượng (`BangViec.js:bv_qIdx_`). */
export const HANH_DONG_TRA_VE: readonly string[] = ['tra_ve', 'kh_yeu_cau_sua', 'cq_tu_choi'];
