/** Kiểm a11y tự động (axe, WCAG 2.1 A/AA). Vi phạm serious và critical làm test fail; mức thấp hơn chỉ in ra. */
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { dangNhap } from './ho-tro';

const TRANG: [ten: string, duong: string, tieuDe: string][] = [
  ['cơ hội', '/leads', 'Cơ hội'],
  ['khách hàng', '/customers', 'Khách hàng'],
  ['báo giá', '/quotes', 'Báo giá'],
  ['đơn hàng', '/orders', 'Đơn hàng'],
  ['dự án', '/projects', 'Dự án'],
  ['công việc', '/tasks', 'Công việc'],
  ['người dùng', '/users', 'Người dùng'],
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
