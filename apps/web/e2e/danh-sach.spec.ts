import { expect, test, type Page } from '@playwright/test';
import { Api, chon, dangNhap, locNhanh, nut } from './ho-tro';

const tran = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

test.describe('trang danh sách', () => {
  test('ô tìm của báo giá, đơn hàng, dự án', async ({ page, playwright }) => {
    const admin = await Api.dangNhap(playwright, 'admin');
    await dangNhap(page);
    for (const [duong, api, o] of [
      ['/quotes', '/v1/quotes', 'Tìm báo giá'],
      ['/orders', '/v1/orders', 'Tìm đơn hàng'],
      ['/projects', '/v1/projects', 'Tìm dự án'],
    ] as const) {
      const ma = String((await admin.goi('GET', `${api}?limit=1`)).body.rows[0].code);
      await page.goto(duong);
      await page.getByRole('searchbox', { name: o }).fill(ma);
      await expect(page.locator('table.bang tbody tr')).toHaveCount(1);
      await expect(page.locator('table.bang tbody tr')).toBeVisible();
    }
  });

  test('nút lọc nhanh lọc đúng và đánh dấu nút đang chọn', async ({ page, playwright }) => {
    const admin = await Api.dangNhap(playwright, 'admin');
    const nhap = await admin.tatCa('/v1/quotes?trang_thai=nhap&limit=200');
    await dangNhap(page);
    await page.goto('/quotes');
    await expect(locNhanh(page, 'Trạng thái', 'Tất cả')).toHaveAttribute('aria-pressed', 'true');
    await locNhanh(page, 'Trạng thái', 'Nháp').click();
    await expect(locNhanh(page, 'Trạng thái', 'Nháp')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('table.bang tbody tr')).toHaveCount(Math.min(50, nhap.length));
  });

  test('điện thoại: bộ lọc thu vào nút "Bộ lọc", không tràn ngang', async ({ page }) => {
    await dangNhap(page);
    await page.setViewportSize({ width: 375, height: 760 });
    await page.goto('/receivables');
    await expect(chon(page, 'Tuổi nợ')).toBeHidden();
    await nut(page, 'Bộ lọc').click();
    await chon(page, 'Còn nợ').selectOption('true');
    await expect(nut(page, 'Bộ lọc (1)')).toHaveAttribute('aria-expanded', 'true');
    for (const d of ['/receivables', '/orders', '/customers', '/tasks', '/settings/permissions']) {
      await page.goto(d);
      await page.waitForLoadState('networkidle');
      expect(await tran(page), d).toBeLessThanOrEqual(0);
    }
  });

  test('màn rộng: tiêu đề bảng dính khi cuộn, không tràn ngang', async ({ page }) => {
    await dangNhap(page);
    for (const rong of [1101, 1280, 1366]) {
      await page.setViewportSize({ width: rong, height: 760 });
      for (const d of [
        '/customers',
        '/quotes',
        '/contracts',
        '/orders',
        '/receivables',
        '/dunning',
        '/reports',
        '/leads',
        '/work-board',
      ]) {
        await page.goto(d);
        await page.waitForLoadState('networkidle');
        expect(await tran(page), `${d} ở ${rong}px`).toBeLessThanOrEqual(0);
      }
      if (rong < 1280) continue; // hẹp hơn thì bảng khách có thể không vừa khung
      await page.goto('/customers');
      const dau = page.locator('table.bang thead th').first();
      await expect(dau).toBeVisible();
      await page.mouse.wheel(0, 900);
      await expect.poll(async () => (await dau.boundingBox())!.y).toBeLessThan(70);
      await expect.poll(async () => (await dau.boundingBox())!.y).toBeGreaterThanOrEqual(0);
    }
  });
});
