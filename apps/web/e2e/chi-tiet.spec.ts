import { expect, test, type Page } from '@playwright/test';
import { Api, dangNhap, nut, the } from './ho-tro';

const tran = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

async function dau(api: Api, duong: string) {
  const r = await api.goi('GET', `${duong}?limit=1`);
  return r.body.rows[0] as { id: string; code: string };
}

test.describe('trang chi tiết', () => {
  test('nút quay lại, số chính và thanh bước của đơn hàng', async ({ page, playwright }) => {
    const admin = await Api.dangNhap(playwright, 'admin');
    const don = (await admin.goi('GET', '/v1/orders?trang_thai=dang_xu_ly&limit=1')).body.rows[0];
    await dangNhap(page);
    await page.goto(`/orders/${don.id}`);
    await expect(page.getByLabel('Số chính')).toContainText('Còn lại');
    await expect(page.locator('[aria-current="step"]')).toContainText('Đang xử lý');
    await page.getByRole('link', { name: '← Danh sách đơn hàng' }).click();
    await expect(page).toHaveURL(/\/orders$/);
  });

  test('hồ sơ khách chia tab, tải lại vẫn đúng tab', async ({ page, playwright }) => {
    const admin = await Api.dangNhap(playwright, 'admin');
    const khach = await dau(admin, '/v1/customers');
    await dangNhap(page);
    await page.goto(`/customers/${khach.id}`);
    const tab = page.getByRole('navigation', { name: 'Các mục hồ sơ khách' });
    await expect(the(page, 'Hồ sơ')).toBeVisible();
    await expect(the(page, 'Công nợ')).toHaveCount(0);
    await tab.getByRole('link', { name: 'Công nợ' }).click();
    await expect(the(page, 'Công nợ')).toBeVisible();
    await page.reload();
    await expect(tab.getByRole('link', { name: 'Công nợ' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    await expect(the(page, 'Công nợ')).toBeVisible();
  });

  test('bảng dài chỉ hiện vài dòng, bấm Xem thêm ra hết', async ({ page, playwright }) => {
    const admin = await Api.dangNhap(playwright, 'admin');
    // Dữ liệu giả không chắc khách nào có nhiều dòng: tìm bảng đầu tiên dài quá 5.
    const BANG = [
      ['dich_vu', 'dich-vu', 'Dịch vụ đang dùng'],
      ['lien_he', 'ho-so', 'Người liên hệ'],
      ['bao_gia', 'ban-hang', 'Báo giá'],
      ['hop_dong', 'ban-hang', 'Hợp đồng'],
      ['don_hang', 'ban-hang', 'Đơn hàng'],
      ['co_hoi', 'ban-hang', 'Cơ hội'],
      ['du_an', 'du-an', 'Dự án'],
    ] as const;
    let tim: { id: string; tab: string; ten: string; so: number } | undefined;
    for (const k of await admin.tatCa('/v1/customers')) {
      const d = (await admin.goi('GET', `/v1/customers/${k.id}`)).body;
      const b = BANG.find(([truong]) => (d[truong] as unknown[]).length > 5);
      if (b) {
        tim = { id: k.id, tab: b[1], ten: b[2], so: d[b[0]].length };
        break;
      }
    }
    test.skip(!tim, 'dữ liệu giả không có bảng nào quá 5 dòng');
    await dangNhap(page);
    await page.goto(`/customers/${tim!.id}?tab=${tim!.tab}`);
    const bang = the(page, tim!.ten);
    await expect(bang.locator('tbody tr')).toHaveCount(5);
    await nut(bang, `Xem thêm (${tim!.so - 5})`).click();
    await expect(bang.locator('tbody tr')).toHaveCount(tim!.so);
  });

  test('mọi trang chi tiết không tràn ngang trên điện thoại và máy tính', async ({
    page,
    playwright,
  }) => {
    const admin = await Api.dangNhap(playwright, 'admin');
    const trang: string[] = [];
    for (const [web, api] of [
      ['/orders', '/v1/orders'],
      ['/quotes', '/v1/quotes'],
      ['/contracts', '/v1/contracts'],
      ['/projects', '/v1/projects'],
      ['/tasks', '/v1/tasks'],
      ['/leads', '/v1/leads'],
      ['/receivables', '/v1/receivables'],
      ['/customers', '/v1/customers'],
      ['/contacts', '/v1/contacts'],
    ] as const) {
      trang.push(`${web}/${(await dau(admin, api)).id}`);
    }
    trang.push(`${trang[7]}?tab=ban-hang`, `${trang[7]}?tab=cong-no`);
    await dangNhap(page);
    for (const rong of [375, 1366]) {
      await page.setViewportSize({ width: rong, height: 760 });
      for (const d of trang) {
        await page.goto(d);
        await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
        await page.waitForLoadState('networkidle');
        expect(await tran(page), `${d} ở ${rong}px`).toBeLessThanOrEqual(0);
      }
    }
  });
});
