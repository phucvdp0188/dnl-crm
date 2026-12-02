import { expect, test, type Page } from '@playwright/test';
import { chon, dangNhap, hop, nut, o } from './ho-tro';

const TEN_DANG_NHAP = 'thu.nv01';
const MAT_KHAU_MOI = 'mat-khau-moi-456';

async function dangXuat(page: Page) {
  await nut(page, 'Đăng xuất').click();
  await expect(page).toHaveURL(/\/login/);
}

async function dangNhapBang(page: Page, username: string, matKhau: string) {
  await page.goto('/login');
  await o(page, 'Tên đăng nhập').fill(username);
  await page.getByLabel('Mật khẩu').fill(matKhau);
  await nut(page, 'Đăng nhập').click();
}

test('Admin tạo tài khoản, người mới đổi mật khẩu tạm, Admin khóa thì không đăng nhập được', async ({
  page,
}) => {
  await dangNhap(page);
  await page
    .getByRole('navigation', { name: 'Menu chính' })
    .getByRole('link', { name: 'Người dùng', exact: true })
    .click();
  await expect(page.getByRole('heading', { level: 1, name: 'Người dùng' })).toBeVisible();

  // Tạo tài khoản
  await nut(page, 'Thêm người dùng').click();
  const form = hop(page, 'Thêm người dùng');
  await o(form, 'Tên đăng nhập').fill(TEN_DANG_NHAP);
  await o(form, 'Họ tên').fill('Nhân viên thử');
  await chon(form, 'Vai trò').selectOption('NV');
  await nut(form, 'Tạo tài khoản').click();

  // Mật khẩu tạm hiện một lần
  const hopMk = hop(page, 'Mật khẩu tạm');
  await expect(hopMk.getByText('Chỉ hiện một lần')).toBeVisible();
  const matKhauTam = await o(hopMk, 'Mật khẩu tạm của tài khoản').inputValue();
  expect(matKhauTam.length).toBeGreaterThanOrEqual(12);
  await nut(hopMk, 'Đã chép, đóng').click();
  await expect(page).toHaveURL(/\/users\/[0-9a-f-]{36}$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Nhân viên thử' })).toBeVisible();
  // Tải lại trang: không còn mật khẩu ở đâu cả
  await page.reload();
  await expect(page.getByRole('heading', { level: 1, name: 'Nhân viên thử' })).toBeVisible();
  await expect(page.getByText(matKhauTam)).toHaveCount(0);
  expect(
    await page.evaluate(
      (m) => JSON.stringify({ ...localStorage, ...sessionStorage }).includes(m),
      matKhauTam,
    ),
  ).toBe(false);
  await dangXuat(page);

  // Người mới đăng nhập bằng mật khẩu tạm, bị buộc đổi
  await dangNhapBang(page, TEN_DANG_NHAP, matKhauTam);
  await expect(page).toHaveURL(/\/change-password/);
  await page.getByLabel('Mật khẩu hiện tại').fill(matKhauTam);
  await page.getByLabel(/^Mật khẩu mới/).fill(MAT_KHAU_MOI);
  await page.getByLabel('Nhập lại mật khẩu mới').fill(MAT_KHAU_MOI);
  await nut(page, 'Đổi mật khẩu').click();
  await expect(page.getByRole('heading', { name: 'Tổng quan' })).toBeVisible();
  // Nhân viên không thấy menu Người dùng
  await expect(
    page
      .getByRole('navigation', { name: 'Menu chính' })
      .getByRole('link', { name: 'Người dùng', exact: true }),
  ).toHaveCount(0);
  await dangXuat(page);

  // Admin khóa
  await dangNhap(page);
  await page.goto('/users');
  await page.getByRole('link', { name: TEN_DANG_NHAP, exact: true }).click();
  await nut(page, 'Khóa').click();
  await nut(hop(page, 'Khóa tài khoản'), 'Khóa tài khoản').click();
  await expect(page.getByText('Đã khóa', { exact: true })).toBeVisible();
  await dangXuat(page);

  // Tài khoản bị khóa không vào được
  await dangNhapBang(page, TEN_DANG_NHAP, MAT_KHAU_MOI);
  await expect(page.getByRole('alert')).toBeVisible();
  await expect(page).toHaveURL(/\/login/);

  // Admin mở khóa rồi đặt lại mật khẩu: có mật khẩu tạm mới
  await dangNhap(page);
  await page.goto('/users');
  await page.getByRole('link', { name: TEN_DANG_NHAP, exact: true }).click();
  await nut(page, 'Mở khóa').click();
  await nut(hop(page, 'Mở khóa tài khoản'), 'Mở khóa').click();
  await expect(page.getByText('Hoạt động', { exact: true })).toBeVisible();
  await nut(page, 'Đặt lại mật khẩu').click();
  await nut(hop(page, 'Đặt lại mật khẩu'), 'Đặt lại mật khẩu').click();
  const moi = await o(hop(page, 'Mật khẩu tạm'), 'Mật khẩu tạm của tài khoản').inputValue();
  expect(moi).not.toBe(matKhauTam);
});

test('Admin không tự khóa mình', async ({ page }) => {
  await dangNhap(page);
  await page.goto('/users');
  await page.getByRole('link', { name: 'admin', exact: true }).click();
  await expect(nut(page, 'Sửa')).toBeVisible();
  await expect(nut(page, 'Khóa')).toHaveCount(0);
  await expect(nut(page, 'Đặt lại mật khẩu')).toHaveCount(0);
});
