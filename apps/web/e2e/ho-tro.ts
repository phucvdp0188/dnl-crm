import { expect, type Locator, type Page } from '@playwright/test';

// Tài khoản và dữ liệu giả do `tools/migrate fake` sinh (api-server.mjs).
export const TAI_KHOAN = { username: 'admin', password: 'matkhau-gia-123' };
/** Dịch vụ pháp lý thu một lần trong bộ dữ liệu giả (seed 42). */
export const DICH_VU = 'PL04';
/** Dịch vụ thu theo năm: công ty bán thì chấp nhận không có đơn hàng. */
export const DICH_VU_DINH_KY = 'KH02';
export const LOAI_DU_AN = 'Thành lập doanh nghiệp';

export const o = (g: Page | Locator, ten: string) =>
  g.getByRole('textbox', { name: ten, exact: true });
export const chon = (g: Page | Locator, ten: string) =>
  g.getByRole('combobox', { name: ten, exact: true });
export const nut = (g: Page | Locator, ten: string) =>
  g.getByRole('button', { name: ten, exact: true });
export const hop = (page: Page, ten: string) =>
  page.getByRole('dialog', { name: ten, exact: true });
export const the = (page: Page, ten: string) =>
  page.getByRole('region', { name: ten, exact: true });

export async function dangNhap(page: Page) {
  await page.goto('/login');
  await o(page, 'Tên đăng nhập').fill(TAI_KHOAN.username);
  await page.getByLabel('Mật khẩu').fill(TAI_KHOAN.password);
  await nut(page, 'Đăng nhập').click();
  await expect(page.getByRole('heading', { name: 'Tổng quan' })).toBeVisible();
}

/** Soạn báo giá một dòng dịch vụ trên form đang mở rồi lưu. */
export async function dienBaoGia(page: Page, dichVu = DICH_VU, cachBan?: string) {
  await chon(page, 'Dịch vụ').selectOption(dichVu);
  await expect(o(page, 'Đơn giá (₫)')).not.toHaveValue('0');
  if (cachBan !== undefined) await chon(page, 'Cách bán').selectOption(cachBan);
  await nut(page, 'Lưu báo giá').click();
  await expect(page).toHaveURL(/\/quotes\/[0-9a-f-]{36}$/);
}

export async function guiKhach(page: Page): Promise<string> {
  await nut(page, 'Gửi khách').click();
  const link = o(page, 'Link duyệt báo giá');
  await expect(link).toHaveValue(/\/bao-gia\//);
  return link.inputValue();
}
