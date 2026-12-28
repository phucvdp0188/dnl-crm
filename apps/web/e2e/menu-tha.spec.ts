import { expect, test } from '@playwright/test';
import { dangNhap, dangNhapBang, UNG_VIEN } from './ho-tro';

const nutMo = (page: import('@playwright/test').Page, nhom: string) =>
  page.getByRole('button', { name: `Mở danh sách trang ${nhom}`, exact: true });

test('menu trên: bảng thả mở, chọn trang, Esc đóng', async ({ page }) => {
  await dangNhap(page);
  await nutMo(page, 'Bán hàng').click();
  await expect(nutMo(page, 'Bán hàng')).toHaveAttribute('aria-expanded', 'true');
  const bang = page.getByRole('navigation', { name: 'Nhóm menu' });
  const khach = bang.getByRole('link', { name: /^Khách hàng/ });
  await expect(khach).toBeVisible();
  await expect(khach).toContainText('Hồ sơ, tình trạng, công nợ');

  await page.keyboard.press('Escape');
  await expect(khach).toHaveCount(0);
  await expect(nutMo(page, 'Bán hàng')).toBeFocused();

  // Mở nhóm khác thì nhóm cũ đóng; bấm ra ngoài cũng đóng.
  await nutMo(page, 'Bán hàng').click();
  await nutMo(page, 'Triển khai').click();
  await expect(khach).toHaveCount(0);
  await expect(bang.getByRole('link', { name: /^Công việc/ })).toBeVisible();
  await page.getByRole('main').click({ position: { x: 5, y: 5 } });
  await expect(bang.getByRole('link', { name: /^Công việc/ })).toHaveCount(0);

  // Chọn một trang: đi tới trang đó và bảng đóng.
  await nutMo(page, 'Bán hàng').click();
  await khach.click();
  await expect(page).toHaveURL(/\/customers$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Khách hàng' })).toBeVisible();
  await expect(khach).toHaveCount(0);
});

test('menu trên: bảng thả chỉ có trang được phép', async ({ page }) => {
  await dangNhapBang(page, UNG_VIEN.NV[0]!);
  const bang = page.getByRole('navigation', { name: 'Nhóm menu' });
  const nuts = page.getByRole('button', { name: /^Mở danh sách trang / });
  const so = await nuts.count();
  expect(so).toBeGreaterThan(0);
  for (let i = 0; i < so; i++) {
    await nuts.nth(i).click();
    for (const ten of ['Đối tác', 'Người giới thiệu', 'Hoa hồng', 'Người dùng']) {
      await expect(bang.getByRole('link', { name: new RegExp(`^${ten}`) })).toHaveCount(0);
    }
    await page.keyboard.press('Escape');
  }
});
