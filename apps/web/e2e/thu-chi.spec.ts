/**
 * K21: sổ thu chi và lãi lỗ trên API thật (dữ liệu giả). Lập, đính chứng từ, sửa, hủy phiếu khác;
 * phiếu gắn đơn đòi lý do; lãi lỗ lấy khoản chi vừa lập; quyền theo vai trò.
 */
import { expect, test, type Page } from '@playwright/test';
import {
  Api,
  chon,
  dangNhap,
  dangNhapBang,
  hop,
  kiemDienThoai,
  nut,
  o,
  taoDon,
  the,
  UNG_VIEN,
  xuat,
} from './ho-tro';

// Ô tìm kiểu search mang vai trò searchbox.
const timPhieu = (page: Page) => page.getByRole('searchbox', { name: 'Tìm phiếu' });

test('sổ thu chi và lãi lỗ', async ({ page, playwright }, info) => {
  const admin = await Api.dangNhap(playwright, 'admin');
  await dangNhap(page);
  const dau = `tc-e2e-${Date.now() % 1_000_000}`;
  const khoan = `Khoản ${dau}`;

  await page.goto('/cash-entries');
  await nut(page, 'Lập phiếu').click();
  const fLap = hop(page, 'Lập phiếu thu, chi');
  await o(fLap, 'Số tiền (₫)').fill('0');
  await nut(fLap, 'Lập phiếu').click();
  await expect(fLap.getByRole('alert')).toContainText('Số tiền');
  await o(fLap, 'Số tiền (₫)').fill('1.200.000');
  await o(fLap, 'Tên đối tượng').fill('Chủ nhà giả');
  // Ô có danh sách gợi ý (datalist) mang vai trò combobox.
  await chon(fLap, 'Khoản mục').fill(khoan);
  await o(fLap, 'Nội dung').fill(dau);
  await nut(fLap, 'Lập phiếu').click();

  // Lập xong mở chi tiết: đính chứng từ.
  const ct = page.getByRole('dialog');
  await expect(ct.getByRole('status')).toContainText('Đã lập phiếu');
  await ct.getByLabel('Tải file cho “Tệp hoặc link chứng từ”').setInputFiles({
    name: 'hoa-don-gia.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from('%PDF-1.4 gia'),
  });
  await nut(ct, 'Lưu chứng từ').click();
  await expect(nut(ct, 'Lưu chứng từ')).toBeDisabled();
  await expect(nut(ct, 'hoa-don-gia.pdf').first()).toBeVisible();

  await nut(ct, 'Sửa phiếu').click();
  await o(ct, 'Số tiền (₫)').fill('1.300.000');
  await nut(ct, 'Lưu').click();
  await expect(ct).toContainText('1.300.000');
  await kiemDienThoai(page, info, 'thu-chi-chi-tiet');
  await nut(ct, 'Đóng').click();

  // Lọc đúng phiếu này: tổng Chi khớp.
  await timPhieu(page).fill(dau);
  const so = page.getByLabel('Số chính');
  await expect(so).toContainText('1.300.000');
  await expect(page.getByRole('table')).toContainText('Chủ nhà giả');
  const tep = await xuat(page);
  expect(tep.sheets.get('Sổ thu chi')).toHaveLength(2);
  expect(tep.sheets.get('Sổ thu chi')![1]).toContain(1_300_000);
  await kiemDienThoai(page, info, 'so-thu-chi');

  // Lãi lỗ thấy khoản chi vừa lập.
  await page.goto('/profit-loss');
  await expect(the(page, 'Chi phí theo khoản mục')).toContainText(khoan);
  const bc = await xuat(page);
  expect([...bc.sheets.keys()]).toEqual(['Tổng hợp', 'Theo tháng']);
  await kiemDienThoai(page, info, 'lai-lo');

  // Hủy phiếu.
  await page.goto('/cash-entries');
  await timPhieu(page).fill(dau);
  await page.getByRole('table').getByRole('button').first().click();
  await nut(ct, 'Hủy phiếu').click();
  await nut(ct, 'Xác nhận hủy phiếu').click();
  await expect(page.getByRole('status').filter({ hasText: 'Đã hủy phiếu' })).toBeVisible();
  await expect(page.getByText('Không có phiếu nào khớp bộ lọc.')).toBeVisible();

  // Phiếu gắn đơn: không đổi loại, đối tượng; đổi số tiền phải có lý do.
  const khach = (await admin.tatCa('/v1/customers'))[0]!;
  const don = await taoDon(admin, khach.id);
  const thu = await admin.goi('POST', `/v1/orders/${don.id}/payments`, {});
  expect(thu.status, JSON.stringify(thu.body)).toBe(201);
  await timPhieu(page).fill(don.code);
  await page.getByRole('table').getByRole('button').first().click();
  await expect(ct).toContainText('Đơn hàng');
  await nut(ct, 'Sửa phiếu').click();
  await expect(chon(ct, 'Loại phiếu')).toHaveCount(0);
  await o(ct, 'Số tiền (₫)').fill('1.000');
  await nut(ct, 'Lưu').click();
  await expect(ct.getByRole('alert')).toContainText('lý do');
  await o(ct, 'Lý do sửa').fill('nhập nhầm');
  await nut(ct, 'Lưu').click();
  await expect(ct).toContainText('[Sửa');
  await admin.dong();
});

test('nhân viên không có DT_QL: xem sổ, không lập, không có Lãi lỗ', async ({ page }) => {
  await dangNhapBang(page, UNG_VIEN.NV[0]!);
  const menu = page.getByRole('navigation', { name: 'Menu chính' });
  await expect(menu.getByRole('link', { name: 'Lãi lỗ', exact: true })).toHaveCount(0);
  await page.goto('/cash-entries');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Sổ thu chi');
  await expect(page.getByText('Đang tải…')).toHaveCount(0);
  await expect(nut(page, 'Lập phiếu')).toHaveCount(0);
  await page.goto('/profit-loss');
  await expect(page.getByRole('alert').filter({ hasText: /quyền/ })).toBeVisible();
});
