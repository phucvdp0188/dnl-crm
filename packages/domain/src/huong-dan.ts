/**
 * Hướng dẫn trong app (menu 35, K30). Viết lại `Ux.js:HELP_DEF`, `help_okFor_`, `help_topic_`, `help_keys_`
 * (3.16.30). Nội dung mặc định viết mới theo màn của hệ mới; bản Admin sửa lưu ở `sys.huong_dan`.
 * Khóa mục theo đường dẫn web (`/customers` → `customers`; trang chi tiết: `customer`, `project`, `order`).
 * Chỉ cho nhân viên: bài cho khách hàng, đối tác chưa port.
 *
 * Cú pháp nội dung: dòng thường = đoạn văn · "- " = gạch đầu dòng · "1. " = bước · "## " = tiêu đề nhỏ ·
 * **đậm** · `nút`. Không phải HTML.
 */
import type { MaVaiTro } from './phan-quyen.js';

export const VAI_TRO_HUONG_DAN = ['tat_ca', 'nhan_vien', 'quan_ly', 'admin'] as const;
export type VaiTroHuongDan = (typeof VAI_TRO_HUONG_DAN)[number];

export const MA_MUC_HUONG_DAN = /^[a-z0-9][a-z0-9_-]{0,39}$/;

/** `help_okFor_`: "Quản lý" gồm cả Trưởng nhóm. Tài khoản không phải nhân viên không được xem gì. */
export function duoc_xem_huong_dan(vai_tro: MaVaiTro, cho: VaiTroHuongDan): boolean {
  if (vai_tro === 'KH' || vai_tro === 'NCC') return false;
  if (cho === 'admin') return vai_tro === 'AD';
  if (cho === 'quan_ly') return vai_tro === 'AD' || vai_tro === 'QL' || vai_tro === 'TN';
  return true;
}

export interface MucMacDinh {
  ma: string;
  tieu_de: string;
  vai_tro: VaiTroHuongDan;
  noi_dung: string;
}

/** Bản Admin đã sửa hoặc tự thêm. */
export interface MucDaSua extends MucMacDinh {
  an: boolean;
}

export interface MucHuongDan extends MucDaSua {
  co_mac_dinh: boolean;
  da_sua: boolean;
}

export interface TinHuongDan {
  phien_ban: string;
  /** `yyyy-MM`. */
  ngay: string;
  noi_dung: string;
}

const muc = (
  ma: string,
  tieu_de: string,
  vai_tro: VaiTroHuongDan,
  ...dong: string[]
): MucMacDinh => ({ ma, tieu_de, vai_tro, noi_dung: dong.join('\n') });

export const HUONG_DAN_MAC_DINH: readonly MucMacDinh[] = [
  muc(
    'dashboard',
    'Tổng quan',
    'tat_ca',
    'Trang đầu tiên sau khi đăng nhập: việc đến hạn, việc quá hạn, việc chờ duyệt và các cảnh báo trong phạm vi của bạn.',
    '- Bấm vào một ô số để mở màn liên quan.',
    '- Số liệu chỉ gồm khách hàng, công việc bạn được xem.',
    '- Nút **?** mở hướng dẫn của màn đang xem.',
  ),
  muc(
    'leads',
    'Cơ hội',
    'nhan_vien',
    'Khách đang hỏi dịch vụ, theo giai đoạn từ lúc mới đến khi thắng hoặc thua.',
    '- Đặt ngày hẹn tiếp theo để được nhắc trong app.',
    '- Ghi lại mỗi lần liên hệ vào lịch sử của cơ hội.',
  ),
  muc(
    'contacts',
    'Người liên hệ',
    'nhan_vien',
    'Người liên hệ của cơ hội và khách hàng. Số điện thoại được kiểm trùng khi lưu.',
  ),
  muc(
    'customers',
    'Khách hàng',
    'nhan_vien',
    'Danh sách khách bạn được xem theo nhóm và mảng phụ trách.',
    '## Trạng thái hợp tác',
    '- **Đang hợp tác**, **Tạm dừng**, **Hoàn thành dịch vụ**, **Đã thanh lý**, **Ngừng**.',
    '- Khách đã xong dịch vụ vẫn giữ hồ sơ và vẫn theo dõi công nợ.',
  ),
  muc(
    'customer',
    'Hồ sơ khách hàng',
    'nhan_vien',
    'Mọi thông tin của một khách trên một trang: dịch vụ và phí, công việc, hồ sơ, hóa đơn, liên hệ.',
    '- Chỉ người có quyền sửa khách hàng mới sửa được thông tin pháp lý.',
    '- Không lưu mật khẩu thuế, BHXH của khách trong app.',
  ),
  muc(
    'zalo-inbox',
    'Zalo chờ gán',
    'nhan_vien',
    'Tin Zalo chưa biết của khách nào. Gắn tin với đúng khách để trao đổi nằm trong hồ sơ khách đó.',
  ),
  muc(
    'zalo-expiring',
    'Khách sắp mất Zalo',
    'nhan_vien',
    'Người liên hệ sắp hết hạn nhận tin từ Zalo OA. Nhắc họ nhắn lại OA để công ty tiếp tục gửi thông báo.',
    '- Bấm `Sao chép lời nhắn` rồi gửi bằng Zalo cá nhân, hoặc đọc khi gọi điện.',
    '- Khách nhắn lại OA (ví dụ “OK”) thì dòng rời danh sách.',
    '- Màn này không tự gửi tin cho khách.',
  ),
  muc(
    'zns',
    'Chiến dịch ZNS',
    'nhan_vien',
    'Gửi tin Zalo hàng loạt cho khách. Tin ZNS tính phí; tin Zalo OA cho khách còn trong cửa sổ thì miễn phí.',
    '1. `Soạn chiến dịch`: chọn mẫu, ai nhận, lịch gửi, bấm `Xem trước` để thấy số người nhận và chi phí.',
    '2. `Gửi duyệt`. Người duyệt khác người soạn (trừ Admin) bấm `Duyệt` thì mới gửi.',
    '3. Theo dõi ở trang chiến dịch; `Dừng gửi` hủy tin chưa gửi, tin đã gửi không thu hồi được.',
    '- `Gửi thử` gửi một tin thật, có phí.',
    '- Khách từ chối tin quảng bá: chọn ở hồ sơ khách.',
    '- Ngân sách, mẫu và vòng gửi ở Cài đặt › ZNS. Vòng gửi tắt thì chiến dịch đã duyệt chưa gửi.',
  ),
  muc('sales', 'Tổng quan bán hàng', 'nhan_vien', 'Số liệu cơ hội, báo giá, đơn hàng trong kỳ.'),
  muc(
    'quotes',
    'Báo giá',
    'nhan_vien',
    'Soạn báo giá, gửi khách xem và chấp nhận.',
    '- Báo giá đã gửi muốn đổi thì `Tạo bản mới`, bản cũ được giữ lại.',
    '- Khi khách chấp nhận, hệ thống lập đơn hàng và hợp đồng nháp.',
  ),
  muc(
    'contracts',
    'Hợp đồng',
    'nhan_vien',
    'Hợp đồng dịch vụ, phụ lục và văn bản in theo mẫu.',
    '- Hợp đồng đã ký bị khóa; thay đổi bằng phụ lục.',
  ),
  muc(
    'orders',
    'Đơn hàng',
    'nhan_vien',
    'Đơn bán dịch vụ, sản phẩm thu một lần. Theo dõi trạng thái, thu tiền và xuất văn bản.',
  ),
  muc(
    'order',
    'Chi tiết đơn hàng',
    'nhan_vien',
    'Các dòng dịch vụ, đối tác xử lý, thu tiền của một đơn.',
    '- Giá nhập và hoa hồng chỉ người có quyền mới thấy.',
  ),
  muc(
    'renewals',
    'Gia hạn dịch vụ',
    'nhan_vien',
    'Chữ ký số, hóa đơn điện tử và dịch vụ có thời hạn sắp hết hạn.',
  ),
  muc(
    'surveys',
    'Khảo sát hài lòng',
    'nhan_vien',
    'Phiếu mời khách đánh giá dịch vụ (1–5 sao, mức sẵn sàng giới thiệu) và kết quả nhận được.',
    '1. Bấm `Gửi khảo sát`, chọn khách, rồi gửi email hoặc lấy link để gửi qua Zalo.',
    '2. Khách chấm điểm thấp thì phiếu ở trạng thái **Cần xử lý** và người phụ trách nhận thông báo.',
    '3. Liên hệ khách, mở phiếu và bấm `Ghi xử lý`.',
    '- Mỗi lần lấy link đều được ghi vào nhật ký. Cài đặt tự gửi dành cho người có quyền cài đặt.',
  ),
  muc(
    'partner-referrals',
    'Khách gửi đối tác',
    'nhan_vien',
    'Theo dõi khách đã giới thiệu sang đối tác và trạng thái xử lý.',
  ),
  muc(
    'projects',
    'Dự án',
    'nhan_vien',
    'Việc làm theo đợt, nhiều người cùng làm: thành lập hoặc thay đổi doanh nghiệp, quyết toán, hoàn thuế…',
  ),
  muc(
    'project',
    'Trang dự án',
    'nhan_vien',
    'Các bước của dự án, người phụ trách, hạn và trao đổi trong dự án.',
  ),
  muc(
    'tasks',
    'Công việc',
    'nhan_vien',
    'Việc định kỳ và việc sự vụ được giao cho bạn hoặc nhóm của bạn.',
    '- Mở một việc để cập nhật trạng thái, đính kèm tệp và trao đổi.',
  ),
  muc(
    'compliance-calendar',
    'Việc định kỳ',
    'nhan_vien',
    'Lịch nghĩa vụ và quy tắc sinh việc theo tháng, quý, năm.',
  ),
  muc(
    'work-board',
    'Bảng việc tháng',
    'nhan_vien',
    'Ma trận khách × đầu việc kế toán của tháng: ai làm, trạng thái, ngày xong.',
  ),
  muc(
    'accounting-entry',
    'Nhập liệu PMKT',
    'nhan_vien',
    'Theo dõi việc nhập liệu phần mềm kế toán của từng khách theo tháng, kể cả khóa sổ.',
  ),
  muc(
    'reports',
    'Báo cáo & duyệt',
    'nhan_vien',
    'Phiếu báo cáo thuế, báo cáo tài chính gửi khách duyệt.',
    '1. Lập phiếu, đính kèm tệp.',
    '2. Người có quyền duyệt kiểm tra, rồi gửi khách.',
    '3. Khách duyệt hoặc yêu cầu sửa qua liên kết được gửi.',
  ),
  muc(
    'records',
    'Hồ sơ & dữ liệu',
    'nhan_vien',
    'Nợ thuế, nợ BHXH và KPCĐ, gói hóa đơn điện tử, cơ quan quản lý, hóa đơn phát sinh tháng.',
    '- Nhập nhiều dòng bằng tệp CSV.',
  ),
  muc(
    'requests',
    'Đề xuất nội bộ',
    'nhan_vien',
    'Đề xuất mua sắm, tạm ứng, hoàn ứng, nghỉ phép… gửi người duyệt theo cấp, có lịch sử.',
  ),
  muc(
    'staff-reports',
    'Báo cáo công việc',
    'nhan_vien',
    'Báo cáo ngày, tuần, tháng của nhân viên: số liệu lấy từ công việc, người quản lý xem và nhận xét.',
    '- Báo cáo đã gửi là bản chụp, không tính lại.',
  ),
  muc(
    'handovers',
    'Bàn giao',
    'nhan_vien',
    'Bàn giao việc của nhân viên và bàn giao hồ sơ cho khách.',
    '- Lập biên bản bàn giao nhân viên **trước** khi khóa tài khoản người nghỉ.',
  ),
  muc(
    'staff-handovers',
    'Biên bản bàn giao nhân viên',
    'nhan_vien',
    'Danh sách việc, khách được bàn giao giữa hai người.',
    '- Biên bản đã chốt không tính lại số liệu.',
  ),
  muc(
    'customer-handovers',
    'Bàn giao hồ sơ khách',
    'nhan_vien',
    'Biên bản hồ sơ trả hoặc giao cho khách.',
    '- Bàn giao hồ sơ khách không đổi người làm việc nội bộ.',
  ),
  muc(
    'receivables',
    'Công nợ',
    'nhan_vien',
    'Phí dịch vụ định kỳ và khoản phải thu.',
    '- Số **Đã thu** chỉ tăng khi có phiếu thu.',
    '- Giảm trừ, xóa nợ phải ghi lý do.',
  ),
  muc(
    'partners',
    'Đối tác',
    'nhan_vien',
    'Đối tác cung cấp dịch vụ, công nợ phải trả và hoa hồng đối tác.',
  ),
  muc('referrers', 'Người giới thiệu', 'nhan_vien', 'Người giới thiệu khách và tỷ lệ hoa hồng.'),
  muc('commissions', 'Hoa hồng', 'nhan_vien', 'Chốt và chi hoa hồng cho người giới thiệu.'),
  muc(
    'cash-entries',
    'Sổ thu chi',
    'nhan_vien',
    'Mọi phiếu thu, chi. Lọc theo loại, ngày, đối tượng, khoản mục; xuất Excel.',
    '- Được sửa hay hủy một phiếu tùy chứng từ gốc của phiếu.',
  ),
  muc(
    'profit-loss',
    'Lãi lỗ',
    'quan_ly',
    'Doanh thu, chi phí và lãi theo tháng, so cùng kỳ hoặc kỳ liền trước. Là số toàn công ty.',
  ),
  muc(
    'users',
    'Người dùng',
    'admin',
    'Tạo tài khoản, chọn vai trò và mảng, khóa, đặt lại mật khẩu.',
  ),
  muc(
    'settings',
    'Cài đặt',
    'tat_ca',
    'Thông tin công ty, dịch vụ và bảng giá, mẫu việc, quy trình duyệt, ngày lễ, email, Zalo…',
    '- Mỗi mục chỉ hiện với người có quyền tương ứng.',
    '- Thay đổi cài đặt được ghi vào nhật ký.',
  ),
  muc(
    'system-health',
    'Sức khỏe hệ thống',
    'admin',
    'Tình trạng máy chủ, job hằng ngày, hàng đợi tin, sao lưu và kiểm tra dữ liệu.',
    '- Màn này chỉ đọc: mở bản ghi lỗi để sửa ở màn thường.',
    '- Nên xem mỗi tuần một lần.',
  ),
];

export const TIN_HUONG_DAN_MAC_DINH: readonly TinHuongDan[] = [
  {
    phien_ban: '2026-12',
    ngay: '2026-12',
    noi_dung: '- Có hướng dẫn ngay trong app: bấm **?** để mở bài của màn đang xem.',
  },
];

/** Gộp mục mặc định với bản đã sửa (`help_topic_`, `help_keys_`): bản sửa thay toàn bộ, mục tự thêm xếp sau. */
export function gop_huong_dan(da_sua: readonly MucDaSua[]): MucHuongDan[] {
  const sua = new Map(da_sua.map((m) => [m.ma, m]));
  const mac_dinh = new Set(HUONG_DAN_MAC_DINH.map((m) => m.ma));
  return [
    ...HUONG_DAN_MAC_DINH.map((d): MucHuongDan => {
      const o = sua.get(d.ma);
      return { ...d, an: false, ...o, co_mac_dinh: true, da_sua: !!o };
    }),
    ...da_sua
      .filter((m) => !mac_dinh.has(m.ma))
      .sort((a, b) => a.ma.localeCompare(b.ma))
      .map((m): MucHuongDan => ({ ...m, co_mac_dinh: false, da_sua: true })),
  ];
}
