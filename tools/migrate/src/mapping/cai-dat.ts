/**
 * Cài đặt của hệ cũ (`CH_DanhMuc` nhóm `CaiDat`, mỗi dòng "Tên=giá trị", `Db.js:setting_`).
 *
 * Nhóm này lẫn bí mật (khóa website, cấu hình Zalo) với tham số nghiệp vụ, nên chỉ khóa trong
 * danh sách cho phép được chuyển; khóa lạ mặc định không chuyển. Khi hệ mới đọc thêm một khóa của
 * hệ cũ thì thêm vào đây.
 *
 * Mọi bước ghi dữ liệu ra (`extract`, `anonymize`, `load --nguon`) che giá trị của khóa không được
 * chuyển; `transform` bỏ dòng đó và tắt công tắc job.
 */
import {
  TEN_CAI_DAT_ZNS,
  doc_cau_hinh_khao_sat,
  doc_cau_hinh_nhac_no,
  doc_cau_hinh_rui_ro,
} from '@dnl/domain';
import type { Dong, Sheet } from '../io.js';

/** Ngân sách ZNS đặt tay trên hệ mới: chép từ hệ cũ là chi tiền khi chưa ai bật. */
const TIEN_ZNS = new Set<string>([
  TEN_CAI_DAT_ZNS.ngan_sach,
  TEN_CAI_DAT_ZNS.tu_dong,
  TEN_CAI_DAT_ZNS.chien_dich,
  TEN_CAI_DAT_ZNS.tran_ngay,
]);

export const CAI_DAT_DUOC_CHUYEN: readonly string[] = [
  // API hệ mới đang đọc.
  'TenCongTy',
  'TenVietTat',
  'VAT_MacDinh',
  'PhuThuXNK_MacDinh',
  'HanThanhToanNgay',
  'HanThuQuyNgay',
  'KyHieuHD_KT',
  'KyHieuHD_PL',
  'BoChungTu',
  'BG_HanLinkNgay',
  'BC_HanLinkNgay',
  'DC_HanXacNhanNgay',
  'GH_MocNhac',
  // KPI và thù lao kế toán (K26).
  'KPIKT_CauHinh',
  'KPIKT_MucThuong',
  // Website (lát c). `WebKhoa` là bí mật, không chuyển: hệ mới dùng khóa ở env.
  'WebBat',
  'WebNguoiNhan',
  'NhacNo_CauHinh',
  'RuiRoNo_CauHinh',
  // Khảo sát hài lòng (K28): `bat` bị ép tắt.
  'KhaoSat_CauHinh',
  // Chiến dịch ZNS (K35a). Không chuyển `ZaloZNS_Template` (điều kiện A10) và bốn ô tiền (S129).
  ...Object.values(TEN_CAI_DAT_ZNS).filter((ten) => !TIEN_ZNS.has(ten)),
  // ETL đọc khi transform.
  'MauSinhChecklist',
  'BangViec_CauHinh',
  // Thông tin công ty và tham số in văn bản (`Docs.js:DOC_SETTING_KEYS`).
  'MSTCongTy',
  'DiaChiCongTy',
  'SDTCongTy',
  'EmailCongTy',
  'NguoiDaiDienCongTy',
  'ChucVuDaiDien',
  'SoTK',
  'NganHang',
  'NganHang_BIN',
  'ChuTaiKhoan',
  'NoiDungCK_Mau',
  'QR_CoIn',
  'DiaDanh',
  'WebsiteCongTy',
  'VanPhongGiaoDich',
  'KhauHieuLogo',
  'MauThuongHieu',
  'GCNKeToan',
  'TV_CamKet',
  'TamUngPhanTram',
  'DieuKienThanhToan',
  'HieuLucBaoGiaNgay',
  'HanThanhToanDonNgay',
  'PhatViPhamPhanTram',
  'DVT_MacDinh',
  'ChucVuKH_MacDinh',
  'KyHieuHD_DH',
  'KyHieuDNTT',
  'KyHieuDNTU',
  'LeTrangIn',
  'HanNopChungTu',
  'BH_HanNop',
  'ThoiGianThucHienDKKD',
  'HD_XetRang',
  'MauSoBaoGia',
  // Báo cáo công việc, bàn giao (K23).
  'BCNV_BatBuoc',
  'BB_KH_CamKet',
];

const DUOC_CHUYEN = new Set(CAI_DAT_DUOC_CHUYEN);

export const duoc_chuyen = (ten: string): boolean => DUOC_CHUYEN.has(ten);

export const la_cai_dat = (nhom: unknown): boolean =>
  String(nhom ?? '')
    .normalize('NFC')
    .trim() === 'CaiDat';

/** "Tên=giá trị" tách ở dấu `=` đầu tiên. Không có `=` thì cả chuỗi là tên. */
export function tach_cai_dat(chuoi: string): { ten: string; gia_tri: string } {
  const i = chuoi.indexOf('=');
  return {
    ten: (i < 0 ? chuoi : chuoi.slice(0, i)).trim(),
    gia_tri: i < 0 ? '' : chuoi.slice(i + 1),
  };
}

/**
 * Dòng `CH_DanhMuc`: cài đặt không được chuyển còn lại "Tên=". Chuỗi không có `=` mà không phải
 * khóa được chuyển thì xóa hết (cả chuỗi có thể là một giá trị dán nhầm). Số dòng không đổi.
 */
export function che_dong_cai_dat(dong: Dong): Dong {
  if (!la_cai_dat(dong.Nhom)) return dong;
  const chuoi = dong.GiaTri ?? '';
  const { ten } = tach_cai_dat(chuoi);
  if (chuoi === '' || duoc_chuyen(ten)) return dong;
  return { ...dong, GiaTri: chuoi.includes('=') ? `${ten}=` : '' };
}

/** Che một sheet bất kỳ; chỉ `CH_DanhMuc` bị đổi. */
export const che_sheet = (s: Sheet): Sheet =>
  s.ten === 'CH_DanhMuc' ? { ...s, dong: s.dong.map(che_dong_cai_dat) } : s;

/** Cài đặt JSON mang công tắc `bat` của job, **trùng tên** giữa hai hệ. */
const CONG_TAC_JSON: Record<string, (gia_tri: string) => { bat: boolean }> = {
  NhacNo_CauHinh: doc_cau_hinh_nhac_no,
  RuiRoNo_CauHinh: doc_cau_hinh_rui_ro,
  KhaoSat_CauHinh: (gia_tri) => {
    let o: unknown = null;
    try {
      o = JSON.parse(gia_tri);
    } catch {
      // Không đọc được: mặc định tắt.
    }
    return doc_cau_hinh_khao_sat(o);
  },
};

/** Công tắc job chỉ có ở hệ mới (giá trị bật/tắt, `caiDatBat` của API). */
const CONG_TAC_CHUOI = [
  'LapPhiTuDong',
  'SinhViecTuDong',
  'NhacBaoCaoTuDong',
  'NhacGiaHanTuDong',
  'NhacHddtTuDong',
  'NhacBaoCaoNvTuDong',
];

export const CONG_TAC_JOB: readonly string[] = [...Object.keys(CONG_TAC_JSON), ...CONG_TAC_CHUOI];

export const co_cong_tac_json = (ten: string): boolean => Object.hasOwn(CONG_TAC_JSON, ten);

/** Job có chạy với giá trị này không (đọc như API). */
export function cong_tac_bat(ten: string, gia_tri: string): boolean {
  const doc = CONG_TAC_JSON[ten];
  if (doc) return doc(gia_tri).bat;
  return ['true', '1', 'có', 'co', 'bật', 'bat', 'on', 'yes'].includes(
    gia_tri.trim().toLowerCase(),
  );
}

/**
 * Giữ mọi tham số, ép `bat: false`: bật job là việc của người vận hành trên hệ mới, sau khi bước
 * tương ứng bên cũ đã tắt. `hong` = giá trị không đọc được, chỉ còn công tắc tắt.
 */
export function tat_cong_tac(gia_tri: string): { gia_tri: string; hong: boolean } {
  let o: unknown = {};
  let hong = false;
  if (gia_tri.trim() !== '') {
    try {
      o = JSON.parse(gia_tri);
    } catch {
      hong = true;
    }
    if (o === null || typeof o !== 'object' || Array.isArray(o)) {
      o = {};
      hong = true;
    }
  }
  return { gia_tri: JSON.stringify({ ...(o as object), bat: false }), hong };
}
