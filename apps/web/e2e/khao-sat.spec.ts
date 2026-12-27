/** S111 (K29): khảo sát hài lòng (menu 14) – nhân viên gửi, khách trả lời trên điện thoại, xử lý, cài đặt. */
import { expect, test } from '@playwright/test';
import { Api, chon, dangNhap, hop, kiemDienThoai, nut, o, the } from './ho-tro';

const DIEN_THOAI = { width: 390, height: 844 };

test('Khảo sát: gửi link, khách chấm điểm thấp trên điện thoại, nhân viên xử lý', async ({
  page,
  browser,
  playwright,
}, info) => {
  const api = await Api.dangNhap(playwright, 'admin');
  const khach = (await api.goi('GET', '/v1/customers?limit=1')).body.rows[0];

  await dangNhap(page);
  // Nút ở trang khách: khách đã chọn sẵn.
  await page.goto(`/customers/${khach.id}`);
  await nut(page, 'Khảo sát').click();
  const gui = hop(page, 'Gửi khảo sát hài lòng');
  await chon(gui, 'Gửi qua').selectOption('link');
  await nut(gui, 'Tạo phiếu và lấy link').click();
  const oLink = o(gui, 'Link khảo sát');
  await expect(oLink).toHaveValue(/\/khao-sat\//);
  const link = await oLink.inputValue();
  const ma = /Mở phiếu (KS\d+)/.exec(
    await gui.getByRole('link', { name: /Mở phiếu/ }).innerText(),
  )![1]!;

  // Khách: trình duyệt riêng, không đăng nhập, khổ điện thoại.
  const ngoai = await browser.newContext({ viewport: DIEN_THOAI, locale: 'vi-VN' });
  const k = await ngoai.newPage();
  await k.goto(link);
  await expect(k.getByRole('heading', { name: 'Đánh giá dịch vụ' })).toBeVisible();
  await expect(nut(k, 'Gửi đánh giá')).toBeDisabled();
  await kiemDienThoai(k, info, 'khao-sat-khach');
  const chung = k.getByRole('group', { name: 'Mức hài lòng chung' });
  await chung.getByRole('radio', { name: '2 sao', exact: true }).check();
  await k
    .getByRole('group', { name: 'Đúng hạn' })
    .getByRole('radio', { name: '1 sao', exact: true })
    .check();
  await k
    .getByRole('group', { name: /giới thiệu/ })
    .getByRole('radio', { name: '0', exact: true })
    .check();
  await o(k, 'Góp ý thêm').fill('Trả hồ sơ chậm (thử e2e)');
  await k.screenshot({ path: info.outputPath('khao-sat-da-chon.png'), fullPage: true });
  await nut(k, 'Gửi đánh giá').click();
  await expect(k.getByRole('status')).toContainText('rất tiếc');
  // Mở lại link đã trả lời, và link sai.
  await k.reload();
  await expect(k.getByRole('status')).toContainText('đã được trả lời');
  await k.goto('/khao-sat/link-sai-khong-ton-tai-0000000000');
  await expect(k.getByRole('alert').filter({ hasText: 'Link' })).toBeVisible();
  await expect(nut(k, 'Gửi đánh giá')).toHaveCount(0);
  await ngoai.close();

  // Thông báo điểm thấp mở đúng phiếu.
  await page.goto('/');
  await page.getByRole('button', { name: /^Thông báo, / }).click();
  await page
    .getByRole('button', { name: /Khách chấm 2★/ })
    .first()
    .click();
  await expect(page.getByRole('heading', { name: `Khảo sát ${ma}` })).toBeVisible();
  await expect(page.getByText('Trả hồ sơ chậm (thử e2e)')).toBeVisible();
  await expect(page.getByText('Cần xử lý', { exact: true })).toBeVisible();
  await expect(nut(page, 'Lấy link')).toHaveCount(0);
  const xuLy = the(page, 'Xử lý');
  await o(xuLy, 'Cách đã xử lý / kết quả liên hệ khách').fill('Đã gọi và hẹn lịch (thử e2e)');
  await nut(xuLy, 'Ghi xử lý').click();
  await expect(page.getByText('Đã xử lý', { exact: true })).toBeVisible();
  await expect(xuLy.getByText('Đã lưu cách xử lý.')).toBeVisible();
  await kiemDienThoai(page, info, 'khao-sat-chi-tiet');

  // Danh sách: số tổng hợp, lọc trạng thái; phiếu có kênh link và người gửi.
  await page.goto('/surveys?trang_thai=da_xu_ly');
  await expect(page.getByRole('row').filter({ hasText: ma })).toContainText('Link');
  await expect(page.getByText('Điểm hài lòng TB')).toBeVisible();
  await kiemDienThoai(page, info, 'khao-sat-danh-sach');
  await nut(page, 'Chờ trả lời').click();
  await expect(page.getByRole('link', { name: ma, exact: true })).toHaveCount(0);
  await api.dong();
});

test('Khảo sát: gửi email, lấy link phiếu đang chờ, cài đặt và chạy ngay', async ({
  page,
  playwright,
}, info) => {
  const api = await Api.dangNhap(playwright, 'admin');
  // Gửi email cho khách đầu tiên có email nhận tin (EMAIL_CHE_DO=gia: chỉ xếp hàng đợi).
  const ds = (await api.goi('GET', '/v1/customers?limit=40')).body.rows as { id: string }[];
  let phieu: { id: string; code: string } | undefined;
  for (const kh of ds) {
    const r = await api.goi('POST', '/v1/surveys', {
      khach_hang_id: kh.id,
      loai: 'dinh_ky',
      kenh: 'email',
    });
    if (r.status === 201) {
      phieu = r.body.survey;
      break;
    }
    expect(r.body.code).toBe('khong_gui_duoc_email');
  }
  expect(phieu, 'không khách giả nào có email').toBeTruthy();

  await dangNhap(page);
  await page.goto(`/surveys/${phieu!.id}`);
  await nut(page, 'Lấy link').click();
  await expect(o(page, 'Link khảo sát')).toHaveValue(/\/khao-sat\//);

  await page.goto('/settings/surveys');
  const han = o(page, 'Link hết hạn sau (ngày)');
  await expect(han).toHaveValue(/^\d+$/);
  const banDau = await han.inputValue();
  // Bật tự gửi phải xác nhận; bỏ thì không lưu.
  await chon(page, 'Tự động gửi').selectOption('co');
  await nut(page, 'Lưu cấu hình').click();
  await nut(hop(page, 'Xác nhận bật'), 'Thôi').click();
  await chon(page, 'Tự động gửi').selectOption('khong');
  await han.fill('45');
  await nut(page, 'Lưu cấu hình').click();
  await expect(page.getByText('Đã lưu cấu hình.')).toBeVisible();
  await page.reload();
  await expect(han).toHaveValue('45');
  await expect(chon(page, 'Tự động gửi')).toHaveValue('khong');
  await nut(page, 'Chạy gửi tự động ngay').click();
  await expect(page.getByText(/Tự gửi đang tắt.*Đã gửi 0 phiếu/)).toBeVisible();
  await kiemDienThoai(page, info, 'khao-sat-cai-dat');
  await han.fill(banDau);
  await nut(page, 'Lưu cấu hình').click();
  await expect(page.getByText('Đã lưu cấu hình.')).toBeVisible();
  await api.dong();
});
