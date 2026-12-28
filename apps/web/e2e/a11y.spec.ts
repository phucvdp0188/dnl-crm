/** Kiểm a11y tự động (axe, WCAG 2.1 A/AA). Vi phạm serious và critical làm test fail; mức thấp hơn chỉ in ra. */
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { Api, dangNhap, hop, khop, LOAI_DU_AN, nut, taoDon, taoHopDongNhap } from './ho-tro';

const TRANG: [ten: string, duong: string, tieuDe: string][] = [
  ['tổng quan', '/', 'Tổng quan'],
  ['cơ hội', '/leads', 'Cơ hội'],
  ['khách hàng', '/customers', 'Khách hàng'],
  ['tổng quan bán hàng', '/sales', 'Tổng quan bán hàng'],
  ['báo giá', '/quotes', 'Báo giá'],
  ['đơn hàng', '/orders', 'Đơn hàng'],
  ['hợp đồng', '/contracts', 'Hợp đồng'],
  ['dự án', '/projects', 'Dự án'],
  ['công việc', '/tasks', 'Công việc'],
  ['sắp đến hạn', '/renewals', 'Gia hạn dịch vụ'],
  ['chữ ký số', '/digital-signatures', 'Chữ ký số'],
  ['rà soát chữ ký số', '/digital-signatures/review', 'Rà soát chữ ký số'],
  ['dịch vụ có thời hạn', '/term-services', 'Dịch vụ có thời hạn'],
  ['đối tác', '/partners', 'Đối tác'],
  ['người giới thiệu', '/referrers', 'Người giới thiệu'],
  ['hoa hồng', '/commissions', 'Hoa hồng'],
  ['khách gửi đối tác', '/partner-referrals', 'Khách gửi đối tác'],
  ['người dùng', '/users', 'Người dùng'],
  ['công nợ', '/receivables', 'Công nợ'],
  ['phiếu thu', '/receipts', 'Phiếu thu'],
  ['hóa đơn đầu ra', '/output-invoices', 'Hóa đơn đầu ra'],
  ['bậc thang', '/fee-tiers', 'Bậc thang phí'],
  ['lịch nghĩa vụ', '/compliance-calendar', 'Lịch nghĩa vụ năm'],
  ['mẫu việc', '/task-templates', 'Mẫu việc'],
  ['sinh việc', '/recurring-tasks', 'Sinh việc định kỳ'],
  ['chứng từ', '/document-checklists', 'Chứng từ theo kỳ'],
  ['bảng việc', '/work-board', 'Bảng việc tháng'],
  ['chờ duyệt', '/work-board/review', 'Việc chờ duyệt'],
  ['bảng việc nhóm', '/work-board/team', 'Bảng việc của nhóm'],
  ['bảng việc công ty', '/work-board/company', 'Bảng việc toàn công ty'],
  ['nhập liệu tháng', '/accounting-entry', 'Nhập liệu PMKT'],
  ['nhập liệu năm', '/accounting-entry?tab=nam', 'Nhập liệu PMKT'],
  ['nhập liệu theo nhân viên', '/accounting-entry?tab=nhan-vien', 'Nhập liệu PMKT'],
  ['phần mềm kế toán', '/accounting-entry?tab=phan-mem', 'Nhập liệu PMKT'],
  ['nhận chứng từ', '/document-receipts', 'Nhận chứng từ'],
  ['báo cáo', '/reports', 'Báo cáo & phê duyệt'],
  ['ngày nghỉ', '/settings/holidays', 'Ngày nghỉ'],
  ['quy trình duyệt', '/settings/approval-workflows', 'Quy trình duyệt'],
  ['cột bảng việc', '/settings/work-board', 'Cột Bảng việc'],
  ['dịch vụ và giá', '/settings/services', 'Dịch vụ và giá'],
  ['mẫu dự án', '/settings/project-templates', 'Mẫu dự án'],
  ['mẫu văn bản', '/settings/document-templates', 'Mẫu văn bản'],
  ['phân mảng', '/settings/business-areas', 'Phân mảng'],
  ['nhật ký', '/settings/audit-log', 'Nhật ký'],
  ['ma trận quyền', '/settings/permissions', 'Ma trận quyền'],
  ['nhắc gia hạn', '/settings/renewals', 'Nhắc gia hạn'],
  ['thông tin công ty', '/settings/company', 'Thông tin công ty'],
  ['tài khoản nhận tiền', '/settings/payment-account', 'Tài khoản nhận tiền'],
  ['cài đặt Email', '/settings/email', 'Email'],
  ['gửi email hàng loạt', '/tasks/emails', 'Gửi email hàng loạt'],
  ['cài đặt Email khách', '/settings/task-emails', 'Email khách'],
  ['cài đặt Zalo', '/settings/zalo', 'Zalo'],
  ['cài đặt Website', '/settings/website', 'Website'],
  ['tin đi', '/settings/outbox', 'Tin đi'],
  ['Zalo chờ gán', '/zalo-inbox', 'Zalo chờ gán'],
  ['khách sắp mất Zalo', '/zalo-expiring', 'Khách sắp mất Zalo'],
  ['hướng dẫn', '/help', 'Hướng dẫn'],
  ['sức khỏe hệ thống', '/system-health', 'Sức khỏe hệ thống'],
  ['khảo sát', '/surveys', 'Khảo sát hài lòng'],
  ['cài đặt khảo sát', '/settings/surveys', 'Cài đặt khảo sát'],
  ['chiến dịch ZNS', '/zns', 'Chiến dịch ZNS'],
  ['soạn chiến dịch ZNS', '/zns/new', 'Soạn chiến dịch ZNS'],
  ['chi phí ZNS', '/zns/report', 'Chi phí ZNS'],
  ['cài đặt ZNS', '/settings/zns', 'Cài đặt ZNS'],
];

async function quet(page: Page, ten: string) {
  await expect(page.getByText('Đang tải…')).toHaveCount(0);
  const kq = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  const tom = (v: (typeof kq.violations)[number]) =>
    `${v.impact} ${v.id} (${v.nodes.length}): ${v.nodes
      .slice(0, 3)
      .map((n) => n.target.join(' '))
      .join(' | ')}`;
  const nhe = kq.violations.filter((v) => v.impact !== 'serious' && v.impact !== 'critical');
  if (nhe.length) console.log(`[a11y nhẹ] ${ten}:\n  ${nhe.map(tom).join('\n  ')}`);
  const nang = kq.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  expect(nang.map(tom), `a11y ${ten}`).toEqual([]);
}

test('a11y: trang đăng nhập', async ({ page }) => {
  await page.goto('/login');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await quet(page, 'đăng nhập');
});

test('a11y: các trang chính (Admin)', async ({ page }) => {
  // Hơn 60 trang: quá thời hạn mặc định trên máy chậm.
  test.setTimeout(420_000);
  await dangNhap(page);
  for (const [ten, duong, tieuDe] of TRANG) {
    await test.step(ten, async () => {
      await page.goto(duong);
      await expect(page.getByRole('heading', { level: 1, name: tieuDe })).toBeVisible();
      await quet(page, ten);
    });
  }
  await test.step('chi tiết khách hàng', async () => {
    await page.goto('/customers');
    await page.getByRole('table').getByRole('link').first().click();
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await quet(page, 'chi tiết khách hàng');
  });
  await test.step('chi tiết đơn hàng', async () => {
    await page.goto('/orders');
    await page.getByRole('table').getByRole('link').first().click();
    await expect(page.getByRole('heading', { level: 1, name: /^Đơn hàng/ })).toBeVisible();
    await quet(page, 'chi tiết đơn hàng');
  });
});

/** Biểu đồ và thẻ của Tổng quan đổi màu theo chế độ tối (cả hai mẫu giao diện dùng chung biến màu). */
test('a11y: Tổng quan ở chế độ tối', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await dangNhap(page);
  await expect(page.getByRole('region', { name: 'Tuổi nợ' })).toBeVisible();
  await quet(page, 'tổng quan (tối)');
});

/** Màn hình bổ sung (S6g): trang chi tiết và từng hộp thoại đang mở. */
test('a11y: hợp đồng, dự án, công việc, cơ hội, đơn (có hộp thoại)', async ({
  page,
  playwright,
}) => {
  const admin = await Api.dangNhap(playwright, 'admin');
  const khach = (await admin.tatCa('/v1/customers'))[0]!;
  const { hd } = await taoHopDongNhap(admin, khach.id);
  const du = (
    await admin.goi('POST', '/v1/projects', {
      khach_hang_id: khach.id,
      loai_da: LOAI_DU_AN,
      ten_da: 'Dự án a11y',
      sinh_viec: true,
    })
  ).body;
  const viec = (await admin.goi('GET', `/v1/tasks?du_an_id=${du.id}&limit=5`)).body.rows[0];
  const lead = (
    await admin.goi('POST', '/v1/leads', { ten_ch: 'Cơ hội a11y', khach_hang_id: khach.id })
  ).body;
  const don = await taoDon(admin, khach.id);
  await admin.dong();

  await dangNhap(page);
  const hopThoai = async (
    ten: string,
    duong: string,
    tieuDe: RegExp,
    nutMo: string,
    hopTen: string,
  ) =>
    test.step(ten, async () => {
      await page.goto(duong);
      await expect(page.getByRole('heading', { level: 1, name: tieuDe })).toBeVisible();
      await quet(page, ten);
      await nut(page, nutMo).click();
      await expect(hop(page, hopTen)).toBeVisible();
      await quet(page, `${ten} (hộp thoại)`);
      await page.keyboard.press('Escape');
    });
  await hopThoai('hợp đồng: sửa', `/contracts/${hd.id}`, /^Hợp đồng/, 'Sửa', 'Sửa hợp đồng');
  await hopThoai(
    'hợp đồng: kích hoạt',
    `/contracts/${hd.id}`,
    /^Hợp đồng/,
    'Kích hoạt',
    'Kích hoạt hợp đồng',
  );
  await hopThoai(
    'hợp đồng: thanh lý',
    `/contracts/${hd.id}`,
    /^Hợp đồng/,
    'Thanh lý',
    'Thanh lý hợp đồng',
  );
  await hopThoai('dự án: sửa', `/projects/${du.id}`, /Dự án a11y/, 'Sửa', 'Sửa dự án');
  await hopThoai('công việc: sửa', `/tasks/${viec.id}`, /./, 'Sửa', 'Sửa công việc');
  await hopThoai(
    'cơ hội: gắn đơn',
    `/leads/${lead.id ?? lead.co_hoi?.id}`,
    /Cơ hội a11y/,
    'Gắn đơn / dự án',
    'Gắn đơn hàng, dự án vào cơ hội',
  );
  await hopThoai('đơn: sửa', `/orders/${don.id}`, /^Đơn hàng/, 'Sửa đơn', 'Sửa đơn hàng');
  await hopThoai('đơn: tạo', '/orders', /^Đơn hàng$/, 'Tạo đơn thủ công', 'Tạo đơn hàng');
});

/** Lát e: trang chi tiết, hộp thoại và trang công khai xác nhận đối chiếu. */
test('a11y: đối chiếu, gia hạn, nhắc nợ, trang công khai', async ({ page, playwright }) => {
  test.slow();
  const admin = await Api.dangNhap(playwright, 'admin');
  const dong = (await admin.goi('GET', '/v1/receivables?con_no=true&limit=1')).body.rows[0];
  const bienBan = (
    await admin.goi('POST', '/v1/reconciliations', { khach_hang_id: dong.khach_hang_id })
  ).body;
  const gui = await admin.goi(
    'POST',
    `/v1/reconciliations/${bienBan.id}:send`,
    { kenh: 'ghi_nhan' },
    khop(bienBan.version),
  );
  expect(gui.status).toBe(200);
  const giaHan = await admin.goi('POST', '/v1/payment-extensions', {
    khach_hang_id: dong.khach_hang_id,
    cong_no_ids: [dong.id],
    han_moi: new Date(Date.now() + 15 * 86_400_000).toISOString().slice(0, 10),
    thoa_thuan: 'Đề nghị a11y (giả)',
  });
  await admin.dong();

  await page.goto(gui.body.link);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.getByRole('radio', { name: 'Có chênh lệch' }).check();
  await quet(page, 'xác nhận đối chiếu công khai');

  await dangNhap(page);
  const trang = async (ten: string, duong: string, tieuDe: RegExp, nutMo?: string, h?: string) =>
    test.step(ten, async () => {
      await page.goto(duong);
      await expect(page.getByRole('heading', { level: 1, name: tieuDe })).toBeVisible();
      await quet(page, ten);
      if (!nutMo) return;
      await nut(page, nutMo).first().click();
      await expect(hop(page, h!)).toBeVisible();
      await quet(page, `${ten} (hộp thoại)`);
      await page.keyboard.press('Escape');
    });
  await trang('danh sách đối chiếu', '/reconciliations', /^Đối chiếu công nợ$/);
  await trang('danh sách gia hạn', '/payment-extensions', /^Gia hạn thanh toán$/);
  await trang(
    'chi tiết đối chiếu',
    `/reconciliations/${bienBan.id}`,
    /^Đối chiếu /,
    'Gửi lại',
    'Gửi biên bản cho khách',
  );
  // Khoản này có thể đã nằm trong đề nghị chờ duyệt của test khác: khi đó bỏ qua trang chi tiết.
  if (giaHan.status === 201) {
    await trang('chi tiết gia hạn', `/payment-extensions/${giaHan.body.id}`, /^Gia hạn /);
  }
  await trang('nhắc nợ', '/dunning', /^Nhắc nợ$/, 'Ghi nhật ký', 'Ghi nhật ký nhắc nợ');
  await trang('rủi ro: cấu hình', '/debt-risk', /rủi ro/, 'Cấu hình', 'Cấu hình rủi ro nợ phí');
  await trang(
    'khách 360: lập biên bản',
    `/customers/${dong.khach_hang_id}?tab=cong-no`,
    /./,
    'Lập biên bản đối chiếu',
    'Lập biên bản đối chiếu',
  );
});

test('a11y: việc định kỳ (hộp thoại, kết quả xem trước)', async ({ page }) => {
  await dangNhap(page);
  const hopThoai = async (duong: string, nutMo: string, hopTen: string | RegExp) =>
    test.step(`${duong}: ${nutMo}`, async () => {
      await page.goto(duong);
      await expect(page.getByText('Đang tải…')).toHaveCount(0);
      await nut(page, nutMo).first().click();
      await expect(page.getByRole('dialog', { name: hopTen })).toBeVisible();
      await quet(page, `${duong} (${nutMo})`);
      await page.keyboard.press('Escape');
    });
  await hopThoai('/compliance-calendar', 'Thêm việc vào lịch', 'Thêm việc vào lịch');
  await hopThoai('/task-templates', 'Thêm mẫu việc', 'Thêm mẫu việc');
  await hopThoai('/task-templates', 'Sửa', /^Sửa mẫu /);
  await hopThoai('/document-checklists', 'Thêm mục chứng từ', 'Thêm mục chứng từ');

  await page.goto('/recurring-tasks');
  await page.getByLabel('Ngày chạy').fill('2027-05-05');
  await nut(page, 'Xem trước').click();
  await expect(page.getByRole('region', { name: 'Xem trước' })).toBeVisible();
  await quet(page, 'sinh việc: xem trước');
  await nut(page, 'Sinh việc').click();
  await expect(hop(page, 'Sinh việc định kỳ')).toBeVisible();
  await quet(page, 'sinh việc: xác nhận');
});
