/** Mục menu, dùng chung cho sidebar, thanh đáy điện thoại và tìm nhanh. */
import type { MaQuyen } from '../lib/kieu';
import type { TenBieuTuong } from './bieu-tuong';

export interface MucMenu {
  href: string;
  ten: string;
  icon: TenBieuTuong;
  nhom: '' | 'Bán hàng' | 'Triển khai' | 'Tài chính' | 'Hệ thống';
  /** Nhiều mã: có một trong số đó là thấy. */
  quyen?: MaQuyen | MaQuyen[];
  /** Ẩn với tài khoản mảng Pháp lý (API chặn hoặc không có dữ liệu cho mảng này). */
  khongPhapLy?: boolean;
}

export const MENU: MucMenu[] = [
  { href: '/', ten: 'Tổng quan', icon: 'nha', nhom: '' },
  { href: '/leads', ten: 'Cơ hội', icon: 'pheu', nhom: 'Bán hàng', quyen: 'CO_HOI' },
  { href: '/contacts', ten: 'Người liên hệ', icon: 'nguoi', nhom: 'Bán hàng', quyen: 'CO_HOI' },
  { href: '/customers', ten: 'Khách hàng', icon: 'toa', nhom: 'Bán hàng', quyen: 'KH_XEM' },
  { href: '/zalo-inbox', ten: 'Zalo chờ gán', icon: 'nhan_tin', nhom: 'Bán hàng', quyen: 'TD_GUI' },
  {
    href: '/zalo-expiring',
    ten: 'Khách sắp mất Zalo',
    icon: 'nhan_tin',
    nhom: 'Bán hàng',
    quyen: 'TD_GUI',
  },
  {
    href: '/zns',
    ten: 'Chiến dịch ZNS',
    icon: 'nhan_tin',
    nhom: 'Bán hàng',
    quyen: ['ZNS_CD', 'ZNS_DUYET'],
  },
  { href: '/sales', ten: 'Tổng quan bán hàng', icon: 'bao_cao', nhom: 'Bán hàng', quyen: 'DH_XEM' },
  { href: '/quotes', ten: 'Báo giá', icon: 'phieu', nhom: 'Bán hàng', quyen: 'HD_XEM' },
  { href: '/contracts', ten: 'Hợp đồng', icon: 'but', nhom: 'Bán hàng', quyen: 'HD_XEM' },
  { href: '/orders', ten: 'Đơn hàng', icon: 'gio', nhom: 'Bán hàng', quyen: 'DH_XEM' },
  {
    href: '/renewals',
    ten: 'Gia hạn dịch vụ',
    icon: 'vong',
    nhom: 'Bán hàng',
    quyen: 'GH_XEM',
  },
  { href: '/surveys', ten: 'Khảo sát hài lòng', icon: 'tick', nhom: 'Bán hàng', quyen: 'KH_XEM' },
  {
    href: '/partner-referrals',
    ten: 'Khách gửi đối tác',
    icon: 'vong',
    nhom: 'Bán hàng',
    quyen: 'DH_XEM',
  },
  { href: '/projects', ten: 'Dự án', icon: 'cap', nhom: 'Triển khai', quyen: 'DA_XEM' },
  { href: '/tasks', ten: 'Công việc', icon: 'tick', nhom: 'Triển khai', quyen: 'KH_XEM' },
  { href: '/compliance-calendar', ten: 'Việc định kỳ', icon: 'lich', nhom: 'Triển khai' },
  { href: '/work-board', ten: 'Bảng việc', icon: 'luoi', nhom: 'Triển khai', quyen: 'KH_XEM' },
  {
    href: '/accounting-entry',
    ten: 'Nhập liệu PMKT',
    icon: 'phieu',
    nhom: 'Triển khai',
    quyen: 'KH_XEM',
  },
  {
    href: '/reports',
    ten: 'Báo cáo & duyệt',
    icon: 'bao_cao',
    nhom: 'Triển khai',
    quyen: 'KH_XEM',
  },
  {
    href: '/records',
    ten: 'Hồ sơ & dữ liệu',
    icon: 'phieu',
    nhom: 'Triển khai',
    quyen: 'KH_XEM',
    khongPhapLy: true,
  },
  {
    href: '/requests',
    ten: 'Đề xuất nội bộ',
    icon: 'phieu',
    nhom: 'Triển khai',
    quyen: 'DX_TAO',
  },
  {
    href: '/staff-reports',
    ten: 'Báo cáo công việc',
    icon: 'bao_cao',
    nhom: 'Triển khai',
    quyen: ['BCNV_LAP', 'BCNV_XEM'],
  },
  {
    href: '/handovers',
    ten: 'Bàn giao',
    icon: 'vong',
    nhom: 'Triển khai',
    quyen: ['BG_NV', 'BG_KH'],
  },
  { href: '/performance', ten: 'Hiệu suất', icon: 'bao_cao', nhom: 'Triển khai' },
  { href: '/pay-sheets', ten: 'KPI & thù lao', icon: 'tien', nhom: 'Triển khai' },
  { href: '/accounting-kpi', ten: 'KPI kế toán', icon: 'bao_cao', nhom: 'Triển khai' },
  { href: '/receivables', ten: 'Công nợ', icon: 'tien', nhom: 'Tài chính', quyen: 'CN_XEM' },
  { href: '/partners', ten: 'Đối tác', icon: 'toa', nhom: 'Tài chính', quyen: 'DT_QL' },
  {
    href: '/referrers',
    ten: 'Người giới thiệu',
    icon: 'nguoi',
    nhom: 'Tài chính',
    quyen: 'HH_QL',
  },
  { href: '/commissions', ten: 'Hoa hồng', icon: 'tien', nhom: 'Tài chính', quyen: 'HH_QL' },
  { href: '/cash-entries', ten: 'Sổ thu chi', icon: 'phieu', nhom: 'Tài chính', quyen: 'CN_XEM' },
  {
    href: '/profit-loss',
    ten: 'Lãi lỗ',
    icon: 'bao_cao',
    nhom: 'Tài chính',
    quyen: ['GIA_NHAP', 'DT_QL'],
  },
  { href: '/users', ten: 'Người dùng', icon: 'khien', nhom: 'Hệ thống', quyen: 'ND_QL' },
  {
    href: '/system-health',
    ten: 'Sức khỏe hệ thống',
    icon: 'khien',
    nhom: 'Hệ thống',
    quyen: 'CAIDAT',
  },
  { href: '/help', ten: 'Hướng dẫn', icon: 'phieu', nhom: 'Hệ thống' },
  { href: '/settings', ten: 'Cài đặt', icon: 'banh_rang', nhom: 'Hệ thống' },
];

/** Thanh đáy trên điện thoại: năm màn dùng nhiều nhất, theo thứ tự này. */
export const MENU_DAY = ['/', '/customers', '/work-board', '/receivables', '/leads'];

export const menuTheoQuyen = (quyen: readonly string[], phapLy = false) =>
  MENU.filter(
    (m) =>
      (!m.quyen || [m.quyen].flat().some((q) => quyen.includes(q))) && !(phapLy && m.khongPhapLy),
  );

export interface NhomMuc {
  /** Rỗng cho "Tổng quan" (không thuộc nhóm nào). */
  ten: string;
  muc: MucMenu[];
}

/** Gom các mục theo nhóm, giữ thứ tự xuất hiện; nhóm không còn mục nào thì không có. */
export const gomTheoNhom = (muc: readonly MucMenu[]): NhomMuc[] => {
  const kq: NhomMuc[] = [];
  for (const m of muc) {
    const cuoi = kq[kq.length - 1];
    if (cuoi && cuoi.ten === m.nhom) cuoi.muc.push(m);
    else kq.push({ ten: m.nhom, muc: [m] });
  }
  return kq;
};

/** Trang đầu tiên của nhóm, nơi tab nhóm trên thanh trên dẫn tới. */
export const trangDauNhom = (nhom: readonly NhomMuc[], ten: string): string =>
  nhom.find((n) => n.ten === ten)?.muc[0]?.href ?? '/';

/** Một dòng mô tả mỗi trang, hiện trong bảng thả của thanh trên. */
const MO_TA: Record<string, string> = {
  '/': 'Việc gấp, nợ và kết quả theo kỳ',
  '/leads': 'Khách tiềm năng đang theo dõi',
  '/contacts': 'Đầu mối liên hệ của khách',
  '/customers': 'Hồ sơ, tình trạng, công nợ',
  '/zalo-inbox': 'Tin nhắn chưa gán cho khách',
  '/zalo-expiring': 'Cần nhắc nhắn lại Zalo OA',
  '/zns': 'Tin Zalo hàng loạt, có phí',
  '/sales': 'Doanh thu, phễu, đơn mới',
  '/quotes': 'Soạn, gửi, chốt báo giá',
  '/contracts': 'Hiệu lực và hết hạn',
  '/orders': 'Giao việc, thu tiền',
  '/renewals': 'Chữ ký số, dịch vụ có thời hạn',
  '/surveys': 'Mức hài lòng của khách',
  '/partner-referrals': 'Khách chuyển cho đối tác',
  '/projects': 'Theo dõi từng hồ sơ dịch vụ',
  '/tasks': 'Việc của tôi và của nhóm',
  '/compliance-calendar': 'Lịch nghĩa vụ theo năm',
  '/work-board': 'Việc theo tháng và nhân viên',
  '/accounting-entry': 'Chứng từ nhập phần mềm kế toán',
  '/reports': 'Báo cáo cho khách và duyệt',
  '/records': 'Nợ thuế, BHXH, hóa đơn điện tử',
  '/requests': 'Gửi và duyệt đề xuất',
  '/staff-reports': 'Báo cáo công việc của nhân viên',
  '/handovers': 'Bàn giao nhân viên, khách',
  '/performance': 'Chỉ số làm việc',
  '/pay-sheets': 'Bảng thù lao theo kỳ',
  '/accounting-kpi': 'Chỉ tiêu mảng kế toán',
  '/receivables': 'Phải thu, tuổi nợ, nhắc nợ',
  '/partners': 'Đối tác và phiếu hoa hồng',
  '/referrers': 'Người giới thiệu khách',
  '/commissions': 'Tính và chi hoa hồng',
  '/cash-entries': 'Phiếu thu, phiếu chi',
  '/profit-loss': 'Doanh thu trừ giá vốn',
  '/users': 'Tài khoản và phân quyền',
  '/system-health': 'Hàng đợi, lỗi, kết nối',
  '/help': 'Bài hướng dẫn từng màn',
  '/settings': 'Ngày nghỉ, thông tin công ty…',
};

export const moTa = (href: string): string => MO_TA[href] ?? '';
