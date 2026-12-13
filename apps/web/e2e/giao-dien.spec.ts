import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { chon, dangNhap } from './ho-tro';

test('đổi mẫu giao diện: mặc định A, chọn G+H thì nhớ sau khi tải lại', async ({ page }) => {
  await dangNhap(page);
  const goc = page.locator('html');
  await expect(goc).not.toHaveAttribute('data-giao-dien', /.+/);

  await chon(page, 'Giao diện').selectOption('gh');
  await expect(goc).toHaveAttribute('data-giao-dien', 'gh');
  await page.reload();
  await expect(goc).toHaveAttribute('data-giao-dien', 'gh');
  await expect(chon(page, 'Giao diện')).toHaveValue('gh');
  await expect(page.getByRole('heading', { level: 1, name: 'Tổng quan' })).toBeVisible();
  await expect(page.getByText('Đang tải…')).toHaveCount(0);

  // a11y.spec.ts quét mẫu mặc định; ở đây quét thêm mẫu chọn thêm.
  const kq = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
  const nang = kq.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  expect(nang.map((v) => `${v.id}: ${v.nodes[0]?.target.join(' ')}`)).toEqual([]);

  await chon(page, 'Giao diện').selectOption('a');
  await expect(goc).not.toHaveAttribute('data-giao-dien', /.+/);
});

test('mẫu A: số việc quá hạn cạnh Bảng việc, không đổi tên mục menu', async ({ page }) => {
  // Giả lập phản hồi: dữ liệu giả không chắc tài khoản admin có việc quá hạn.
  await page.route(/\/v1\/tasks\?.*qua_han=true/, (r) =>
    r.fulfill({ json: { rows: [{ id: '1' }, { id: '2' }], next_cursor: null } }),
  );
  await dangNhap(page);
  const muc = page
    .getByRole('navigation', { name: 'Menu chính' })
    .getByRole('link', { name: 'Bảng việc', exact: true });
  await expect(muc).toHaveAccessibleDescription('2 việc quá hạn của tôi');
  await expect(muc.locator('.huy-hieu')).toHaveText('2');

  await chon(page, 'Giao diện').selectOption('gh');
  await expect(muc.locator('.huy-hieu')).toHaveCount(0);
});
