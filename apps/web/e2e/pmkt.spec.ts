/** Nhập liệu PMKT (menu 04): bốn tab, khai báo phần mềm, Excel đúng bộ lọc, khổ điện thoại. */
import { expect, test, type Page } from '@playwright/test';
import { Api, chon, dangNhap, hop, nut, o, TAI_KHOAN, xuat } from './ho-tro';

interface Khach {
  khach_hang_id: string;
  ma_khach_hang: string;
  thong_tin: unknown;
}

const timKhach = (page: Page) => page.getByRole('searchbox', { name: 'Tìm khách' });
/** Trang không được rộng hơn màn hình; bảng rộng cuộn trong khung của nó. */
const khongTran = (page: Page) =>
  expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth))
    .toBeLessThanOrEqual(0);

test.describe('nhập liệu PMKT', () => {
  let api: Api;
  test.beforeAll(async ({ playwright }) => {
    api = await Api.dangNhap(playwright, TAI_KHOAN.username);
  });
  test.afterAll(() => api.dong());

  const lay = async (duong: string) => {
    const r = await api.goi('GET', `/v1/accounting-entry/${duong}`);
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    return r.body as { rows: Khach[] };
  };

  test('tháng, năm, nhân viên: file Excel đúng các dòng đang lọc', async ({ page }) => {
    const [dau] = (await lay('monthly')).rows;
    const ma = dau!.ma_khach_hang;
    await dangNhap(page);
    await page.goto('/accounting-entry');
    await timKhach(page).fill(ma);
    await expect(page.locator('table.bang tbody tr')).toHaveCount(1);
    const thang = [...(await xuat(page)).sheets.values()][0]!;
    expect(thang).toHaveLength(2);
    expect(thang[1]![0]).toBe(ma);
    await nut(page.locator('table.bang tbody tr'), 'Lịch sử').click();
    await expect(page.getByRole('dialog', { name: /^Lịch sử/ })).toBeVisible();
    await nut(page.getByRole('dialog'), 'Đóng').click();

    const tab = page.getByRole('navigation', { name: 'Các tab nhập liệu' });
    await tab.getByRole('link', { name: 'Năm' }).click();
    const bang = page.getByRole('table', { name: /^Nhập liệu năm/ });
    // Gõ lại nếu ô tìm bị dựng lại khi đổi tab (chạy chậm trên CI thì lần gõ đầu rơi vào tab cũ).
    await expect(async () => {
      await expect(bang).toBeVisible({ timeout: 3_000 });
      await timKhach(page).fill(ma);
      await expect(bang.locator('tbody tr')).toHaveCount(1, { timeout: 3_000 });
    }).toPass({ timeout: 20_000 });
    const nam = [...(await xuat(page)).sheets.values()][0]!;
    expect(nam).toHaveLength(2);
    expect(nam[0]).toContain('T12');

    await tab.getByRole('link', { name: 'Nhân viên' }).click();
    const nv = (await lay('staff')).rows;
    await expect(nut(page, 'Xuất Excel')).toBeVisible();
    expect([...(await xuat(page)).sheets.values()][0]!).toHaveLength(nv.length + 1);
  });

  test('phần mềm: khai báo rồi sửa, lọc cảnh báo; địa chỉ khóa sổ cũ vẫn dùng được', async ({
    page,
  }) => {
    const r = await api.goi('GET', '/v1/accounting-software');
    const khach = (r.body.rows as Khach[]).find((x) => !x.thong_tin)!;
    await dangNhap(page);
    await page.goto('/accounting-entry?tab=phan-mem');
    await timKhach(page).fill(khach.ma_khach_hang);
    const dong = page.locator('table.bang tbody tr');
    await expect(dong).toHaveCount(1);
    await expect(dong).toContainText('Chưa khai báo phần mềm');
    await nut(dong, 'Khai báo').click();
    const h = page.getByRole('dialog', { name: /^Phần mềm:/ });
    await chon(h, 'Phần mềm').selectOption({ label: 'MISA SME' });
    await chon(h, 'Tài khoản riêng từng người').selectOption({ label: 'Có' });
    await nut(h, 'Lưu').click();
    await expect(h).toBeHidden();
    await expect(dong).toContainText('MISA SME');
    await expect(dong).toContainText('Thiếu 4 mục phân quyền');

    await nut(dong, 'Sửa').click();
    await o(h, 'Tên cơ sở dữ liệu').fill('DB gia 01');
    await nut(h, 'Lưu').click();
    await expect(h).toBeHidden();
    await expect(dong).toContainText('DB gia 01');
    const file = [...(await xuat(page)).sheets.values()][0]!;
    expect(file).toHaveLength(2);
    expect(file[1]).toContain('DB gia 01');

    await page.goto('/period-locks?ky=2026-10');
    await expect(page).toHaveURL(/\/accounting-entry\?ky=2026-10$/);
    await expect(o(page, 'Tháng')).toHaveValue('2026-10');
  });

  test('khổ điện thoại: cả bốn tab không tràn ngang', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await dangNhap(page);
    for (const tab of ['thang', 'nam', 'nhan-vien', 'phan-mem']) {
      await page.goto(`/accounting-entry?tab=${tab}`);
      await expect(nut(page, 'Xuất Excel')).toBeVisible();
      await khongTran(page);
    }
    await expect(hop(page, 'Phần mềm')).toHaveCount(0);
  });
});
