import { expect, test } from '@playwright/test';
import { dangNhap, hop, nut } from './ho-tro';

test.describe('hộp thoại biểu mẫu chia nhóm', () => {
  test('Thêm việc vừa màn 1366×768, không phải cuộn khi các nhóm gấp', async ({ page }) => {
    await dangNhap(page);
    await page.setViewportSize({ width: 1366, height: 768 });
    await page.goto('/tasks');
    await nut(page, 'Thêm việc').click();
    const f = hop(page, 'Thêm việc');
    await expect(f.getByText('Phân công', { exact: true })).toBeVisible();
    await expect(f.getByText('Thời hạn', { exact: true })).toBeVisible();
    const kich = await f.evaluate((d) => ({ cao: d.scrollHeight, thay: d.clientHeight }));
    expect(kich.cao).toBeLessThanOrEqual(kich.thay);
    await expect(nut(f, 'Tạo công việc')).toBeInViewport();
  });

  test('điện thoại: toàn màn hình, nút Tạo vẫn thấy', async ({ page }) => {
    await dangNhap(page);
    await page.setViewportSize({ width: 375, height: 800 });
    await page.goto('/tasks');
    await nut(page, 'Thêm việc').click();
    const f = hop(page, 'Thêm việc');
    const kt = await f.boundingBox();
    expect(kt?.width).toBe(375);
    expect(kt?.height).toBe(800);
    await expect(nut(f, 'Tạo công việc')).toBeInViewport();
    // Một cột: ô Tiêu đề rộng gần hết hộp thoại, không bị bóp thành cột hẹp.
    const tieuDe = await f.getByLabel('Tiêu đề').boundingBox();
    expect(tieuDe?.width).toBeGreaterThan(300);
  });

  test('nhóm kỳ và phiếu tự mở khi chọn loại phiếu', async ({ page }) => {
    await dangNhap(page);
    await page.goto('/tasks');
    await nut(page, 'Thêm việc').click();
    const f = hop(page, 'Thêm việc');
    await expect(f.getByLabel('Loại kỳ')).toBeHidden();
    await f.getByText('Kỳ và phiếu báo cáo').click();
    await expect(f.getByLabel('Loại kỳ')).toBeVisible();
  });
});
