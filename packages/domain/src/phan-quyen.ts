/**
 * Vai trò, mã quyền và ma trận mặc định.
 * Nguồn: `Config.js:ROLES`, `Config.js:PERMISSIONS` (hệ cũ, bản 3.16.26).
 * Ma trận thật trong sheet CH_PhanQuyen trùng hoàn toàn với mặc định (V6, legacy-map mục 4).
 */
import { LoiNghiepVu } from './loi.js';

export const VAI_TRO = {
  NV: 'Nhân viên',
  TN: 'Trưởng nhóm',
  QL: 'Quản lý',
  AD: 'Admin',
  KH: 'Khách hàng',
  NCC: 'Nhà cung cấp',
} as const;

export type MaVaiTro = keyof typeof VAI_TRO;
export const MA_VAI_TRO = Object.keys(VAI_TRO) as MaVaiTro[];

/** Loại tác nhân của vai trò (ADR-004 mục 6). */
export type LoaiTacNhan = 'staff' | 'customer' | 'supplier';

/**
 * Phạm vi dữ liệu của vai trò, viết lại từ `Auth.js:scopeUsers_` và `scopeCustomers_`:
 * - `tat_ca`: mọi người dùng, mọi khách (Admin)
 * - `cay_quan_ly`: chính mình và cấp dưới đệ quy theo quan_ly_truc_tiep (Trưởng nhóm, Quản lý)
 * - `ban_than`: chỉ chính mình (Nhân viên)
 * - `khach_hang`: chỉ khách hàng gắn với tài khoản (Khách hàng)
 * - `khong`: không xem hồ sơ khách (Nhà cung cấp)
 */
export type PhamVi = 'tat_ca' | 'cay_quan_ly' | 'ban_than' | 'khach_hang' | 'khong';

export const THUOC_TINH_VAI_TRO: Record<MaVaiTro, { loai: LoaiTacNhan; pham_vi: PhamVi }> = {
  NV: { loai: 'staff', pham_vi: 'ban_than' },
  TN: { loai: 'staff', pham_vi: 'cay_quan_ly' },
  QL: { loai: 'staff', pham_vi: 'cay_quan_ly' },
  AD: { loai: 'staff', pham_vi: 'tat_ca' },
  KH: { loai: 'customer', pham_vi: 'khach_hang' },
  NCC: { loai: 'supplier', pham_vi: 'khong' },
};

type CoKhong = 'Có' | 'Không';

/** [mã, mô tả, Nhân viên, Trưởng nhóm, Quản lý, Khách hàng] – chép nguyên `Config.js:PERMISSIONS`. */
const PERMISSIONS_HE_CU = [
  ['KH_XEM', 'Xem hồ sơ khách hàng', 'Có', 'Có', 'Có', 'Có'],
  ['KH_SUA', 'Thêm/sửa khách hàng, đổi NV phụ trách', 'Không', 'Có', 'Có', 'Không'],
  ['CV_SUA', 'Tạo/cập nhật công việc', 'Có', 'Có', 'Có', 'Không'],
  ['CV_GIAO', 'Giao việc, chuyển giao công việc', 'Không', 'Có', 'Có', 'Không'],
  ['HS_SUA', 'Cập nhật chứng từ, hóa đơn, nợ thuế/BH', 'Có', 'Có', 'Có', 'Không'],
  ['KH_UPLOAD', 'Khách upload chứng từ', 'Không', 'Không', 'Không', 'Có'],
  ['BC_LAP', 'Lập & gửi báo cáo', 'Có', 'Có', 'Có', 'Không'],
  ['BC_DUYET1', 'Duyệt báo cáo cấp 1 (Trưởng nhóm)', 'Không', 'Có', 'Có', 'Không'],
  ['BC_DUYET2', 'Duyệt báo cáo cấp 2 (Ban QL/GĐ)', 'Không', 'Không', 'Có', 'Không'],
  ['BC_XACNHAN', 'Xác nhận báo cáo đã nộp thành công', 'Không', 'Không', 'Có', 'Không'],
  ['KH_DUYETBC', 'Khách duyệt báo cáo trước khi nộp', 'Không', 'Không', 'Không', 'Có'],
  ['CN_XEM', 'Xem công nợ', 'Có', 'Có', 'Có', 'Có'],
  ['CN_THU', 'Ghi nhận thanh toán', 'Có', 'Có', 'Có', 'Không'],
  ['CN_LAP', 'Lập/tính lại công nợ', 'Không', 'Có', 'Có', 'Không'],
  ['HD_XEM', 'Xem báo giá, hợp đồng', 'Có', 'Có', 'Có', 'Có'],
  ['HD_SUA', 'Tạo/sửa báo giá, hợp đồng', 'Có', 'Có', 'Có', 'Không'],
  ['TK_XEM', 'Xem mật khẩu tài khoản của khách', 'Có', 'Có', 'Có', 'Có'],
  ['TK_SUA', 'Thêm/sửa tài khoản đăng nhập, chữ ký số của khách', 'Có', 'Có', 'Có', 'Không'],
  ['TD_GUI', 'Trao đổi (nhắn tin) giữa khách hàng và công ty', 'Có', 'Có', 'Có', 'Có'],
  [
    'BCNV_LAP',
    'Lập & gửi báo cáo công việc định kỳ (tuần/tháng/quý/năm)',
    'Có',
    'Có',
    'Có',
    'Không',
  ],
  ['BCNV_XEM', 'Xem, nhận xét báo cáo công việc của cấp dưới', 'Không', 'Có', 'Có', 'Không'],
  ['BG_NV', 'Lập biên bản bàn giao khi nhân viên nghỉ việc', 'Không', 'Có', 'Có', 'Không'],
  ['BG_KH', 'Lập biên bản bàn giao hồ sơ cho khách', 'Có', 'Có', 'Có', 'Không'],
  ['SAOLUU', 'Sao lưu dữ liệu (thủ công, cài đặt lịch)', 'Không', 'Không', 'Có', 'Không'],
  ['ND_QL', 'Quản lý người dùng', 'Không', 'Không', 'Không', 'Không'],
  ['CAIDAT', 'Sửa cài đặt (biểu phí, mẫu việc, quy trình)', 'Không', 'Không', 'Không', 'Không'],
  ['DH_XEM', 'Xem đơn hàng bán lẻ (CKS, HĐĐT, con dấu, pháp lý…)', 'Có', 'Có', 'Có', 'Không'],
  ['DH_SUA', 'Tạo/sửa đơn hàng, thu tiền đơn hàng', 'Có', 'Có', 'Có', 'Không'],
  ['GIA_NHAP', 'Xem giá nhập, lợi nhuận, hoa hồng của đơn hàng', 'Không', 'Không', 'Có', 'Không'],
  ['DT_QL', 'Quản lý đối tác, công nợ phải trả, phiếu chi', 'Không', 'Không', 'Có', 'Không'],
  ['HH_QL', 'Quản lý người giới thiệu, chốt & chi hoa hồng', 'Không', 'Không', 'Có', 'Không'],
  ['GH_XEM', 'Nhắc gia hạn dịch vụ có thời hạn (email, Zalo)', 'Có', 'Có', 'Có', 'Không'],
  ['CO_HOI', 'Cơ hội & người liên hệ (khách đang hỏi dịch vụ)', 'Có', 'Có', 'Có', 'Không'],
  ['DA_XEM', 'Xem dự án mình tham gia / khách mình quản lý', 'Có', 'Có', 'Có', 'Không'],
  ['DA_TAO', 'Tạo dự án, chọn quản lý & thành viên', 'Không', 'Có', 'Có', 'Không'],
  ['DX_TAO', 'Gửi đề xuất nội bộ (nghỉ phép, tạm ứng, chi hộ…)', 'Có', 'Có', 'Có', 'Không'],
  ['DX_XEM', 'Xem mọi đề xuất của nhân viên trong phạm vi quản lý', 'Không', 'Có', 'Có', 'Không'],
  ['DX_CHI', 'Xác nhận đã chi tiền theo đề xuất (ghi phiếu chi)', 'Không', 'Không', 'Có', 'Không'],
  ['HQ_XEM', 'Xem hiệu suất của nhân viên cấp dưới', 'Không', 'Có', 'Có', 'Không'],
  ['KPI_XEM', 'Xem bảng KPI & thù lao của nhân viên trong nhóm', 'Không', 'Có', 'Có', 'Không'],
  [
    'KPI_CHOT',
    'Điều chỉnh, chốt bảng KPI tháng và xác nhận chi lương',
    'Không',
    'Không',
    'Có',
    'Không',
  ],
  [
    'LICH_SUA',
    'Thêm / sửa lịch công việc định kỳ năm (pháp luật & quản lý DNL)',
    'Không',
    'Không',
    'Có',
    'Không',
  ],
] as const satisfies readonly (readonly [string, string, CoKhong, CoKhong, CoKhong, CoKhong])[];

/**
 * Hai mã quyền **mới** của module công nợ (quyết định Q13 đã duyệt): hệ cũ viết cứng tên vai trò
 * (`cn_adjust_` đòi Admin, `rr_isMgr_` đòi Admin/Quản lý), trái ADR-004.
 *
 * Lát c gộp vào `MA_QUYEN` (42 → 44), cùng PR với `openapi.yaml`, `db:seed` và test vai trò.
 * Hàm thuần vẫn nhận **cờ quyền** (`kiem_giam_tru({ co_quyen })`), không tự tra vai trò.
 *
 * Ma trận mặc định (như hành vi hệ cũ): `CN_GIAMTRU` chỉ Admin; `CN_DUYET` Admin và Quản lý.
 */
export const MA_QUYEN_CONG_NO_MOI = [
  {
    ma: 'CN_GIAMTRU',
    mo_ta: 'Giảm trừ công nợ (xóa nợ, nợ đầu kỳ đã thu, điều chỉnh khác)',
    mac_dinh: { NV: 'Không', TN: 'Không', QL: 'Không', AD: 'Có', KH: 'Không' },
  },
  {
    ma: 'CN_DUYET',
    mo_ta: 'Duyệt gia hạn thanh toán và tạm ngừng dịch vụ do nợ phí',
    mac_dinh: { NV: 'Không', TN: 'Không', QL: 'Có', AD: 'Có', KH: 'Không' },
  },
] as const satisfies readonly {
  ma: string;
  mo_ta: string;
  mac_dinh: Record<'NV' | 'TN' | 'QL' | 'AD' | 'KH', CoKhong>;
}[];

export type MaQuyenCongNoMoi = (typeof MA_QUYEN_CONG_NO_MOI)[number]['ma'];

/**
 * S7-M2 (Q13): quyền mới của Bảng việc, thay chỗ hệ cũ viết cứng vai trò (`bv_canReview_`, `pm_canLock_`,
 * `pm_canUnlock_`, `bv_company_`). Gộp vào `MA_QUYEN` ở lát c (44 → 49); lát d thêm `BV_XEMCTY` cho tab toàn công ty
 * (hệ cũ chỉ Admin / Quản lý, không gộp với `BV_XEMNHOM`): 50 mã. Ma trận mặc định đúng như hệ cũ.
 */
export const MA_QUYEN_BANG_VIEC_MOI = [
  {
    ma: 'BV_DUYET',
    mo_ta: 'Xác nhận hoặc trả lại việc trên Bảng việc (không tự duyệt việc của mình)',
    mac_dinh: { NV: 'Không', TN: 'Có', QL: 'Có', AD: 'Có', KH: 'Không' },
  },
  {
    ma: 'BV_KHOASO',
    mo_ta: 'Khóa sổ nhập liệu phần mềm kế toán theo tháng',
    mac_dinh: { NV: 'Không', TN: 'Có', QL: 'Có', AD: 'Có', KH: 'Không' },
  },
  {
    ma: 'BV_MOKHOA',
    mo_ta: 'Mở khóa sổ (bắt buộc ghi lý do)',
    mac_dinh: { NV: 'Không', TN: 'Không', QL: 'Có', AD: 'Có', KH: 'Không' },
  },
  {
    ma: 'BV_XEMNHOM',
    mo_ta: 'Xem Bảng việc và điểm của nhân viên trong nhóm',
    mac_dinh: { NV: 'Không', TN: 'Có', QL: 'Có', AD: 'Có', KH: 'Không' },
  },
  {
    ma: 'BV_CHOT',
    mo_ta: 'Chốt điểm Bảng việc của tháng',
    mac_dinh: { NV: 'Không', TN: 'Không', QL: 'Có', AD: 'Có', KH: 'Không' },
  },
  {
    ma: 'BV_XEMCTY',
    mo_ta: 'Xem Bảng việc toàn công ty (mọi nhóm)',
    mac_dinh: { NV: 'Không', TN: 'Không', QL: 'Có', AD: 'Có', KH: 'Không' },
  },
] as const satisfies readonly {
  ma: string;
  mo_ta: string;
  mac_dinh: Record<'NV' | 'TN' | 'QL' | 'AD' | 'KH', CoKhong>;
}[];

export type MaQuyenBangViecMoi = (typeof MA_QUYEN_BANG_VIEC_MOI)[number]['ma'];

/**
 * S35 (C2 của kế hoạch 36 menu): tách quyền sửa giá khỏi `KH_SUA`. Ma trận mặc định: Quản lý và Admin.
 */
export const MA_QUYEN_KHACH_MOI = [
  {
    ma: 'KH_PHI',
    mo_ta: 'Sửa mức phí riêng, giảm giá, kỳ thu dịch vụ của khách',
    mac_dinh: { NV: 'Không', TN: 'Không', QL: 'Có', AD: 'Có', KH: 'Không' },
  },
] as const satisfies readonly {
  ma: string;
  mo_ta: string;
  mac_dinh: Record<'NV' | 'TN' | 'QL' | 'AD' | 'KH', CoKhong>;
}[];

export type MaQuyenKhachMoi = (typeof MA_QUYEN_KHACH_MOI)[number]['ma'];

/**
 * K35: chiến dịch ZNS có phí. Hai mã của hệ cũ 3.16.28 (`Config.js:PERMISSIONS`), khai riêng để 42 mã gốc
 * (`MA_QUYEN_HE_CU`, bản 3.16.26) không đổi. Ma trận mặc định như hệ cũ: Quản lý và Admin.
 */
export const MA_QUYEN_ZNS = [
  {
    ma: 'ZNS_CD',
    mo_ta: 'Tạo chiến dịch ZNS (có phí)',
    mac_dinh: { NV: 'Không', TN: 'Không', QL: 'Có', AD: 'Có', KH: 'Không' },
  },
  {
    ma: 'ZNS_DUYET',
    mo_ta: 'Duyệt chiến dịch ZNS',
    mac_dinh: { NV: 'Không', TN: 'Không', QL: 'Có', AD: 'Có', KH: 'Không' },
  },
] as const satisfies readonly {
  ma: string;
  mo_ta: string;
  mac_dinh: Record<'NV' | 'TN' | 'QL' | 'AD' | 'KH', CoKhong>;
}[];

export type MaQuyenZns = (typeof MA_QUYEN_ZNS)[number]['ma'];

/** 42 mã của hệ cũ (khớp sheet `CH_PhanQuyen`). */
export const MA_QUYEN_HE_CU: readonly string[] = PERMISSIONS_HE_CU.map((p) => p[0]);

const PERMISSIONS = [
  ...PERMISSIONS_HE_CU,
  ...[
    ...MA_QUYEN_CONG_NO_MOI,
    ...MA_QUYEN_BANG_VIEC_MOI,
    ...MA_QUYEN_KHACH_MOI,
    ...MA_QUYEN_ZNS,
  ].map(
    (q) => [q.ma, q.mo_ta, q.mac_dinh.NV, q.mac_dinh.TN, q.mac_dinh.QL, q.mac_dinh.KH] as const,
  ),
];

export type MaQuyen =
  | (typeof PERMISSIONS_HE_CU)[number][0]
  | MaQuyenCongNoMoi
  | MaQuyenBangViecMoi
  | MaQuyenKhachMoi
  | MaQuyenZns;

export const MA_QUYEN: readonly MaQuyen[] = PERMISSIONS.map((p) => p[0]);

export const MO_TA_QUYEN = Object.fromEntries(PERMISSIONS.map((p) => [p[0], p[1]])) as Record<
  MaQuyen,
  string
>;

export function la_ma_quyen(gia_tri: string): gia_tri is MaQuyen {
  return (MA_QUYEN as readonly string[]).includes(gia_tri);
}

/**
 * Ma trận mặc định theo vai trò.
 * Hệ cũ cho Admin "luôn qua" trong code (`Auth.js:can_`); ở hệ mới Admin có đủ mọi mã trong bảng (ADR-004 mục 3).
 * Nhà cung cấp luôn bị chặn (`Auth.js:can_`), nên không có mã nào.
 */
export const MA_TRAN_MAC_DINH: Record<MaVaiTro, ReadonlySet<MaQuyen>> = {
  NV: new Set(PERMISSIONS.filter((p) => p[2] === 'Có').map((p) => p[0])),
  TN: new Set(PERMISSIONS.filter((p) => p[3] === 'Có').map((p) => p[0])),
  QL: new Set(PERMISSIONS.filter((p) => p[4] === 'Có').map((p) => p[0])),
  AD: new Set(MA_QUYEN),
  KH: new Set(PERMISSIONS.filter((p) => p[5] === 'Có').map((p) => p[0])),
  NCC: new Set<MaQuyen>(),
};

/**
 * Mã quyền được cấp thêm hoặc thu hồi cho riêng một tài khoản nhân viên (ADR-004, bổ sung S35).
 * Danh sách cho phép: mã quản trị (`ND_QL`, `CAIDAT`…) không bao giờ cấp lẻ được.
 */
export const MA_QUYEN_CAP_RIENG = ['KH_PHI'] as const satisfies readonly MaQuyen[];

export type HieuLucQuyen = 'cap' | 'thu_hoi';

/** Quyền hiệu lực = quyền vai trò + cấp thêm − thu hồi. Mã ngoài danh sách cho phép bị bỏ qua. */
export function quyen_hieu_luc(
  theo_vai_tro: ReadonlySet<MaQuyen>,
  ghi_de: readonly { ma: string; hieu_luc: string }[],
): Set<MaQuyen> {
  const ra = new Set(theo_vai_tro);
  for (const g of ghi_de) {
    const ma = MA_QUYEN_CAP_RIENG.find((m) => m === g.ma);
    if (!ma) continue;
    if (g.hieu_luc === 'cap') ra.add(ma);
    else if (g.hieu_luc === 'thu_hoi') ra.delete(ma);
  }
  return ra;
}

export function co_quyen_mac_dinh(vai_tro: MaVaiTro, ma: MaQuyen): boolean {
  return MA_TRAN_MAC_DINH[vai_tro].has(ma);
}

/** Phạm vi theo bảng của API list/save cũ (`Config.js:TABLE_ACL`). Giữ tên bảng cũ; phiên tạo bảng nào thì nối bảng đó. */
export type LoaiPhamViBang =
  'all' | 'kh' | 'cv' | 'bc' | 'bg' | 'nv' | 'da' | 'da2' | 'ch' | 'ch2' | 'lh' | 'nd';

export interface QuyenBang {
  read: MaQuyen | null;
  write: MaQuyen | null;
  scope: LoaiPhamViBang;
}

export const TABLE_ACL = {
  KhachHang: { read: 'KH_XEM', write: 'KH_SUA', scope: 'kh' },
  KH_DichVu: { read: 'KH_XEM', write: 'KH_SUA', scope: 'kh' },
  CongViec: { read: 'KH_XEM', write: 'CV_SUA', scope: 'cv' },
  HoSoChungTu: { read: 'KH_XEM', write: 'HS_SUA', scope: 'kh' },
  HoaDonThang: { read: 'KH_XEM', write: 'HS_SUA', scope: 'kh' },
  NoThue: { read: 'KH_XEM', write: 'HS_SUA', scope: 'kh' },
  NoBaoHiem: { read: 'KH_XEM', write: 'HS_SUA', scope: 'kh' },
  BaoCao: { read: 'KH_XEM', write: 'BC_LAP', scope: 'kh' },
  BaoCao_LichSu: { read: 'KH_XEM', write: null, scope: 'bc' },
  BaoCao_YeuCau: { read: 'KH_XEM', write: null, scope: 'bc' },
  CongNo: { read: 'CN_XEM', write: 'CN_LAP', scope: 'kh' },
  ThanhToan: { read: 'CN_XEM', write: null, scope: 'kh' },
  BaoGia: { read: 'HD_XEM', write: 'HD_SUA', scope: 'bg' },
  HopDong: { read: 'HD_XEM', write: 'HD_SUA', scope: 'kh' },
  HopDong_PhuLuc: { read: 'HD_XEM', write: null, scope: 'kh' },
  CV_EmailKH: { read: 'KH_XEM', write: null, scope: 'kh' },
  CH_DichVu: { read: null, write: 'CAIDAT', scope: 'all' },
  CH_BacThang: { read: null, write: 'CAIDAT', scope: 'all' },
  CH_MauCongViec: { read: null, write: 'CAIDAT', scope: 'all' },
  CH_QuyTrinhDuyet: { read: null, write: 'CAIDAT', scope: 'all' },
  CH_DanhMuc: { read: null, write: 'CAIDAT', scope: 'all' },
  CH_PhanQuyen: { read: null, write: 'CAIDAT', scope: 'all' },
  NguoiDung: { read: null, write: 'ND_QL', scope: 'nd' },
  ChuKySo: { read: 'KH_XEM', write: 'TK_SUA', scope: 'kh' },
  HoaDonDienTu: { read: 'KH_XEM', write: 'TK_SUA', scope: 'kh' },
  TaiKhoanKH: { read: 'KH_XEM', write: 'TK_SUA', scope: 'kh' },
  TraoDoi: { read: 'TD_GUI', write: null, scope: 'kh' },
  BaoCaoNV: { read: 'BCNV_LAP', write: null, scope: 'nv' },
  BanGiaoNV: { read: 'BG_NV', write: null, scope: 'nv' },
  BanGiaoKH: { read: 'KH_XEM', write: null, scope: 'kh' },
  CH_MauBanGiao: { read: null, write: 'CAIDAT', scope: 'all' },
  CH_MangNghiepVu: { read: null, write: 'CAIDAT', scope: 'all' },
  CH_MauVanBan: { read: null, write: 'CAIDAT', scope: 'all' },
  CH_MauEmail: { read: null, write: 'CAIDAT', scope: 'all' },
  KH_CoQuan: { read: 'KH_XEM', write: null, scope: 'kh' },
  CH_MauDuAn: { read: null, write: 'CAIDAT', scope: 'all' },
  CH_LienKetQT: { read: null, write: 'CAIDAT', scope: 'all' },
  CH_LoaiDeXuat: { read: null, write: 'CAIDAT', scope: 'all' },
  CH_ThuLaoPL: { read: null, write: 'CAIDAT', scope: 'all' },
  CH_HuongDan: { read: null, write: 'CAIDAT', scope: 'all' },
  NV_CheDo: { read: 'KPI_CHOT', write: 'KPI_CHOT', scope: 'all' },
  CH_Luong3P: { read: null, write: 'CAIDAT', scope: 'all' },
  CH_LichNam: { read: null, write: 'LICH_SUA', scope: 'all' },
  PMKT_ThongTin: { read: 'KH_XEM', write: 'HS_SUA', scope: 'kh' },
  CH_HeThongTK: { read: null, write: 'CAIDAT', scope: 'all' },
  CH_MauTK: { read: null, write: 'CAIDAT', scope: 'all' },
  PMKT_KhoaSo: { read: 'KH_XEM', write: null, scope: 'kh' },
  L3P_CongThang: { read: 'KPI_CHOT', write: 'KPI_CHOT', scope: 'all' },
  LienHe: { read: 'CO_HOI', write: null, scope: 'lh' },
  KH_LienHe: { read: 'KH_XEM', write: null, scope: 'kh' },
  CoHoi: { read: 'CO_HOI', write: null, scope: 'ch' },
  CoHoi_HoatDong: { read: 'CO_HOI', write: null, scope: 'ch2' },
  DuAn: { read: 'DA_XEM', write: null, scope: 'da' },
  DuAn_TraoDoi: { read: 'DA_XEM', write: null, scope: 'da2' },
  SaoLuu: { read: 'SAOLUU', write: null, scope: 'all' },
  ZaloLog: { read: 'CAIDAT', write: null, scope: 'all' },
  NV_Zalo: { read: 'CAIDAT', write: null, scope: 'all' },
  ZaloHangDoi: { read: 'CAIDAT', write: null, scope: 'all' },
  KH_ThuGop: { read: 'CAIDAT', write: null, scope: 'all' },
  DoiTac: { read: 'DT_QL', write: 'DT_QL', scope: 'all' },
  NguoiGioiThieu: { read: 'HH_QL', write: 'HH_QL', scope: 'all' },
  DonHang: { read: 'DH_XEM', write: null, scope: 'kh' },
  ChiTietDon: { read: 'DH_XEM', write: null, scope: 'kh' },
  DichVuCoHan: { read: 'KH_XEM', write: 'TK_SUA', scope: 'kh' },
  HoaHong: { read: 'HH_QL', write: null, scope: 'all' },
  GioiThieuDT: { read: 'DH_XEM', write: null, scope: 'kh' },
  DoiChieuCN: { read: 'CN_XEM', write: null, scope: 'kh' },
  KhaoSat: { read: 'KH_XEM', write: null, scope: 'kh' },
  KPI_KT: { read: 'KPI_CHOT', write: null, scope: 'all' },
  NhacNo: { read: 'CN_XEM', write: null, scope: 'kh' },
  GiaHanTT: { read: 'CN_XEM', write: null, scope: 'kh' },
  RuiRoNo: { read: 'CN_XEM', write: null, scope: 'kh' },
  NhatKy: { read: 'CAIDAT', write: null, scope: 'all' },
} as const satisfies Record<string, QuyenBang>;

/**
 * S53 (C7): sửa ma trận vai trò × mã quyền. Chỉ vai trò Admin sửa; luật cứng chống leo thang:
 * - `ND_QL`, `CAIDAT` chỉ thuộc Admin, không gán được cho vai trò khác;
 * - Admin không bị thu `ND_QL`, `CAIDAT` (không tự khóa mình);
 * - Nhà cung cấp luôn không có mã nào;
 * - Khách hàng chỉ được mã đang có sẵn ở ma trận mặc định của khách (thu hồi thì được).
 * Mã quyền riêng theo tài khoản (`MA_QUYEN_CAP_RIENG`) vẫn không bao giờ gồm hai mã quản trị.
 */
export const MA_QUYEN_CHI_ADMIN = ['ND_QL', 'CAIDAT'] as const satisfies readonly MaQuyen[];

export function la_ma_chi_admin(ma: string): boolean {
  return (MA_QUYEN_CHI_ADMIN as readonly string[]).includes(ma);
}

/** Mã được phép gán cho vai trò khách: đúng tập mặc định của khách. */
export function ma_cho_phep_vai_tro(vai_tro: MaVaiTro, ma: MaQuyen): boolean {
  if (vai_tro === 'AD') return true;
  if (la_ma_chi_admin(ma)) return false;
  if (vai_tro === 'NCC') return false;
  if (vai_tro === 'KH') return MA_TRAN_MAC_DINH.KH.has(ma);
  return true;
}

/** Ô (vai trò, mã) không sửa được ở mọi trường hợp: Admin giữ mã cốt lõi, nhà cung cấp luôn trống. */
export function o_ma_tran_khoa(vai_tro: MaVaiTro, ma: MaQuyen): boolean {
  if (vai_tro === 'NCC') return true;
  if (vai_tro === 'AD' && la_ma_chi_admin(ma)) return true;
  return false;
}

/**
 * Kiểm một thay đổi ô ma trận. Ném `LoiNghiepVu` mã `chi_admin` (403) hoặc `ma_tran_khong_hop_le` (400).
 * `co` là giá trị mới; `ma` đã qua `la_ma_quyen`.
 */
export function kiem_sua_ma_tran(p: {
  nguoi_lam: MaVaiTro;
  vai_tro: MaVaiTro;
  ma: MaQuyen;
  co: boolean;
}): void {
  if (p.nguoi_lam !== 'AD') {
    throw new LoiNghiepVu('chi_admin', 'Chỉ Admin sửa ma trận phân quyền.');
  }
  if (p.vai_tro === 'NCC') {
    throw new LoiNghiepVu('ma_tran_khong_hop_le', 'Vai trò nhà cung cấp không có quyền nào.');
  }
  if (p.vai_tro === 'AD' && !p.co && la_ma_chi_admin(p.ma)) {
    throw new LoiNghiepVu(
      'ma_tran_khong_hop_le',
      `Admin phải giữ quyền ${p.ma}, nếu không sẽ tự khóa mình.`,
    );
  }
  if (p.co && !ma_cho_phep_vai_tro(p.vai_tro, p.ma)) {
    throw new LoiNghiepVu(
      'ma_tran_khong_hop_le',
      la_ma_chi_admin(p.ma)
        ? `Quyền ${p.ma} chỉ thuộc Admin, không gán cho vai trò khác.`
        : `Vai trò ${VAI_TRO[p.vai_tro]} không được gán quyền ${p.ma}.`,
    );
  }
}
