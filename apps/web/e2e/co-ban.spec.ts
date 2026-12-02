import { expect, test } from '@playwright/test';
import { dangNhap, nut, o, TAI_KHOAN } from './ho-tro';

test('sai mật khẩu thì báo lỗi; chưa đăng nhập thì về trang đăng nhập', async ({ page }) => {
  await page.goto('/orders');
  await expect(page).toHaveURL(/\/login\?tiep=%2Forders$/);
  await o(page, 'Tên đăng nhập').fill(TAI_KHOAN.username);
  await page.getByLabel('Mật khẩu').fill('sai-mat-khau');
  await nut(page, 'Đăng nhập').click();
  await expect(page.getByRole('alert').filter({ hasText: /mật khẩu/i })).toBeVisible();
  await page.getByLabel('Mật khẩu').fill(TAI_KHOAN.password);
  await nut(page, 'Đăng nhập').click();
  await expect(page).toHaveURL(/\/orders$/);
  await nut(page, 'Đăng xuất').click();
  await expect(page).toHaveURL(/\/login/);
});

test.describe('màn hình điện thoại', () => {
  test.use({ viewport: { width: 375, height: 740 }, hasTouch: true });

  test('menu thu gọn và không trang nào cuộn ngang', async ({ page }) => {
    const loi: string[] = [];
    page.on('pageerror', (e) => loi.push(e.message));
    await dangNhap(page);
    for (const muc of [
      'Cơ hội',
      'Người liên hệ',
      'Khách hàng',
      'Báo giá',
      'Đơn hàng',
      'Dự án',
      'Công việc',
      'Người dùng',
    ]) {
      await nut(page, '☰ Menu').click();
      await page
        .getByRole('navigation', { name: 'Menu chính' })
        .getByRole('link', { name: muc, exact: true })
        .click();
      await expect(page.getByRole('heading', { level: 1, name: muc })).toBeVisible();
      await expect(page.getByText('Đang tải…')).toHaveCount(0);
      const tran = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      );
      expect(tran, `trang ${muc} tràn ngang`).toBeLessThanOrEqual(0);
    }
    expect(loi).toEqual([]);
  });
});
