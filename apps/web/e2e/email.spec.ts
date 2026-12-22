/** S62: Cài đặt → Email trên hộp thư giả (`EMAIL_CHE_DO=gia`), không gửi gì ra ngoài. */
import { expect, test } from '@playwright/test';
import { dangNhap, kiemDienThoai, nut, o, the } from './ho-tro';

test('Email: trạng thái, sửa dự trữ, gửi thư thử', async ({ page }, info) => {
  await dangNhap(page);
  await page.goto('/settings/email');
  await expect(the(page, 'Kênh email').getByText('Hộp thư giả (không gửi ra ngoài)')).toBeVisible();

  const hanMuc = the(page, 'Hạn mức hôm nay');
  const so = (ten: string) =>
    hanMuc.locator('dt').filter({ hasText: ten }).locator('xpath=following-sibling::dd[1]');

  // Sửa dự trữ rồi trả lại: database dùng chung cho mọi spec.
  const duTru = o(page, 'Dự trữ cho tin của khách');
  const cu = await duTru.inputValue();
  await duTru.fill('10001');
  await nut(page, 'Lưu dự trữ').click();
  await expect(hanMuc.getByRole('alert')).toContainText('từ 0 đến 10000');
  await duTru.fill('7');
  await nut(page, 'Lưu dự trữ').click();
  await expect(duTru).toHaveValue('7');
  await page.reload();
  await expect(duTru).toHaveValue('7');
  await duTru.fill(cu);
  await nut(page, 'Lưu dự trữ').click();
  await expect(duTru).toHaveValue(cu);

  const daDung = Number(await so('Đã dùng').innerText());
  await o(page, 'Gửi tới').fill('thu@vi-du.test');
  await nut(page, 'Gửi thư thử').click();
  await expect(page.getByText('Hộp thư giả đã nhận thư thử, không gửi gì ra ngoài.')).toBeVisible();
  await expect(so('Đã dùng')).toHaveText(String(daDung + 1));
  await kiemDienThoai(page, info, 'cai-dat-email');
});
