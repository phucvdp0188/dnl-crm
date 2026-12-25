/** S47: tab Trao đổi trên hồ sơ khách và cấu hình gửi Zalo, trên Zalo giả và hộp thư giả. */
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { Api, dangNhap, nut, sqlE2e } from './ho-tro';

async function kiemDienThoai(page: Page, info: TestInfo, ten: string) {
  const goc = page.viewportSize()!;
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByText('Đang tải…')).toHaveCount(0);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
    `tràn ngang: ${ten}`,
  ).toBeLessThanOrEqual(390);
  await page.screenshot({ path: info.outputPath(`${ten}.png`), fullPage: true });
  const kq = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  expect(
    kq.violations
      .filter((v) => v.impact === 'serious' || v.impact === 'critical')
      .map((v) => `${v.id}: ${v.nodes[0]?.target.join(' ')}`),
    `a11y ${ten}`,
  ).toEqual([]);
  await page.setViewportSize(goc);
}

test('Trao đổi: xem tin khách, trả lời, báo kết quả gửi', async ({ page, playwright }, info) => {
  const admin = await Api.dangNhap(playwright, 'admin');
  let khach: { id: string } | undefined;
  let nguoi: { lien_he_id: string } | undefined;
  for (const k of await admin.tatCa('/v1/customers')) {
    const d = (await admin.goi('GET', `/v1/customers/${k.id}`)).body;
    if (d.lien_he.length) {
      [khach, nguoi] = [k, d.lien_he[0]];
      break;
    }
  }
  await admin.dong();
  expect(khach, 'dữ liệu giả cần một khách có người liên hệ').toBeTruthy();

  // Người liên hệ có email và Zalo đang mở cửa sổ: tin trả lời đi được bằng cả hai đường.
  await sqlE2e(
    `update crm.lien_he set email = 'trao-doi-e2e@example.test', zalo_uid = $2, zalo_tuong_tac_cuoi = now() where id = $1`,
    [nguoi!.lien_he_id, `e2e-td-${Date.now()}`],
  );
  await sqlE2e(
    `insert into crm.trao_doi (code, khach_hang_id, ben_gui, kenh, noi_dung, luc)
     values ($2, $1, 'khach', 'zalo', 'Khách hỏi thử e2e', now() - interval '1 hour')`,
    [khach!.id, `TD9${String(Date.now()).slice(-8)}`],
  );

  await dangNhap(page);
  await page.goto(`/customers/${khach!.id}?tab=trao-doi`);
  await expect(page.getByText('Khách hỏi thử e2e')).toBeVisible();

  await page.getByLabel('Trả lời khách').fill('Chào anh, bên em đã nhận được ạ.');
  await nut(page, 'Gửi').click();
  await expect(page.getByText(/Đã xếp hàng gửi/)).toBeVisible();
  await expect(page.getByText('Chào anh, bên em đã nhận được ạ.')).toBeVisible();
  await kiemDienThoai(page, info, 'trao-doi');
});

test('Cài đặt Zalo: sửa cấu hình gửi và lưu', async ({ page }, info) => {
  await dangNhap(page);
  await page.goto('/settings/zalo');
  const nhacNo = page.getByRole('checkbox', { name: /Nhắc nợ qua Zalo/ });
  await expect(nhacNo).not.toBeChecked();
  await nhacNo.check();
  await page.getByRole('textbox', { name: 'Cửa sổ tư vấn (ngày)' }).fill('99');
  await nut(page, 'Lưu cấu hình').click();
  await expect(page.getByText('Số ngày cửa sổ phải là số nguyên từ 1 đến 30.')).toBeVisible();
  await page.getByRole('textbox', { name: 'Cửa sổ tư vấn (ngày)' }).fill('6');
  await nut(page, 'Lưu cấu hình').click();
  await nut(page.getByRole('dialog', { name: 'Xác nhận bật' }), 'Xác nhận bật').click();
  await expect(page.getByText('Đã lưu cấu hình gửi.')).toBeVisible();
  await page.reload();
  await expect(page.getByRole('checkbox', { name: /Nhắc nợ qua Zalo/ })).toBeChecked();
  await expect(page.getByRole('textbox', { name: 'Cửa sổ tư vấn (ngày)' })).toHaveValue('6');
  await kiemDienThoai(page, info, 'cau-hinh-zalo');

  // Trả về mặc định để các test khác không thấy nhắc nợ qua Zalo bật.
  await page.getByRole('checkbox', { name: /Nhắc nợ qua Zalo/ }).uncheck();
  await nut(page, 'Lưu cấu hình').click();
  await expect(page.getByText('Đã lưu cấu hình gửi.')).toBeVisible();
});
