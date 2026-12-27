/**
 * Web bán hàng (S56, K15): tổng quan, phiên bản báo giá, hợp đồng trực tiếp, văn bản từ mẫu,
 * phụ lục, mẫu văn bản, xuất CSV, ẩn giá nhập. Dữ liệu giả trong `dnl_e2e`.
 */
import { MA_TRAN_MAC_DINH, type MaVaiTro } from '@dnl/domain';
import { expect, test } from '@playwright/test';
import {
  Api,
  chon,
  dangNhap,
  dangNhapBang,
  hop,
  khop,
  nut,
  o,
  taoDon,
  UNG_VIEN,
  moMuc,
} from './ho-tro';

const h1 = (page: import('@playwright/test').Page) => page.getByRole('heading', { level: 1 });
const duoi = () => Math.random().toString(36).slice(2, 7).toUpperCase();
const MAU = ['# HỢP ĐỒNG', 'Khách: {{TenKH}}', '[BANG_DICH_VU]'].join('\n');

test('tổng quan bán hàng: đổi kỳ, thẻ số, bảng', async ({ page, playwright }) => {
  const admin = await Api.dangNhap(playwright, 'admin');
  const khach = (await admin.tatCa('/v1/customers'))[0]!;
  await taoDon(admin, khach.id);
  await admin.dong();
  await dangNhap(page);
  await (await moMuc(page, 'Tổng quan bán hàng')).click();
  await expect(h1(page)).toHaveText('Tổng quan bán hàng');
  await expect(
    page.getByRole('list', { name: 'Số chính' }).or(page.getByLabel('Số chính')),
  ).toContainText('Doanh thu');
  await expect(page.getByText('Giá vốn', { exact: true })).toBeVisible();
  await chon(page, 'Kỳ').selectOption('y0');
  await expect(page.getByRole('region', { name: 'Theo nhóm dịch vụ' })).toBeVisible();
  await chon(page, 'Kỳ').selectOption('tuy');
  await expect(page.getByText('Chọn đủ hai ngày')).toBeVisible();
  await o(page, 'Từ ngày').fill('2026-01-01');
  await o(page, 'Đến ngày').fill('2026-12-31');
  await expect(page.getByText('Chọn đủ hai ngày')).toHaveCount(0);
});

test('đơn hàng: giá nhập chỉ hiện với người có GIA_NHAP; CSV cũng vậy', async ({
  page,
  playwright,
}) => {
  const admin = await Api.dangNhap(playwright, 'admin');
  const khach = (await admin.tatCa('/v1/customers'))[0]!;
  const don = await taoDon(admin, khach.id);
  const csvAd = await admin.goi('GET', '/v1/orders:export');
  expect(csvAd.status).toBe(200);
  expect(String(csvAd.body)).toContain('Giá vốn');
  await admin.dong();

  await dangNhap(page);
  await page.goto(`/orders/${don.id}`);
  const [pdf] = await Promise.all([page.waitForEvent('popup'), nut(page, 'Xem PDF').click()]);
  await pdf.close();
  await page.goto('/orders');
  await nut(page, 'Tạo đơn thủ công').click();
  await expect(o(hop(page, 'Tạo đơn hàng'), 'Giá nhập (₫)')).toBeVisible();
  await expect(o(hop(page, 'Tạo đơn hàng'), 'Số serial')).toBeVisible();
  await page.keyboard.press('Escape');

  const vai = (['NV', 'TN', 'QL'] as const).find(
    (v) =>
      !(MA_TRAN_MAC_DINH[v as MaVaiTro] as Set<string>).has('GIA_NHAP') &&
      (MA_TRAN_MAC_DINH[v as MaVaiTro] as Set<string>).has('DH_SUA'),
  );
  test.skip(!vai, 'Không có vai trò DH_SUA mà thiếu GIA_NHAP trong ma trận mặc định');
  const ten = UNG_VIEN[vai!][0]!;
  const nv = await Api.dangNhap(playwright, ten);
  const csv = await nv.goi('GET', '/v1/orders:export');
  expect(csv.status).toBe(200);
  expect(String(csv.body)).not.toContain('Giá vốn');
  await nv.dong();
  await page.context().clearCookies();
  await page.evaluate(() => sessionStorage.clear());
  await dangNhapBang(page, ten);
  await page.goto('/orders');
  await nut(page, 'Tạo đơn thủ công').click();
  await expect(o(hop(page, 'Tạo đơn hàng'), 'Số serial')).toBeVisible();
  await expect(o(hop(page, 'Tạo đơn hàng'), 'Giá nhập (₫)')).toHaveCount(0);
});

test('báo giá: tạo bản mới, xem lịch sử, bản cũ chỉ đọc; xuất CSV', async ({
  page,
  playwright,
}) => {
  const admin = await Api.dangNhap(playwright, 'admin');
  const khach = (await admin.tatCa('/v1/customers'))[0]!;
  const bg = (
    await admin.goi('POST', '/v1/quotes', {
      khach_hang_id: khach.id,
      dong: [{ ma_dv: 'PL04', don_gia: 1_000_000 }],
    })
  ).body;
  const gui = await admin.goi('POST', `/v1/quotes/${bg.id}:send`, undefined, khop(bg.version));
  expect(gui.status).toBe(200);
  await admin.dong();

  await dangNhap(page);
  await page.goto(`/quotes/${bg.id}`);
  await nut(page, 'Tạo bản mới').click();
  await expect(page).toHaveURL(new RegExp(`/quotes/(?!${bg.id})[0-9a-f-]{36}$`));
  const ls = page.getByRole('region', { name: 'Phiên bản báo giá' });
  await expect(ls).toContainText('Bản 1');
  await expect(ls).toContainText('Bản 2');
  await ls.getByRole('link', { name: /Bản 1/ }).click();
  await expect(page.getByText('đã được thay bằng phiên bản mới')).toBeVisible();
  await expect(nut(page, 'Sửa')).toHaveCount(0);
  await expect(nut(page, 'Tạo bản mới')).toHaveCount(0);

  await page.goto('/quotes');
  const dl = page.waitForEvent('download');
  await nut(page, 'Xuất CSV').click();
  expect((await dl).suggestedFilename()).toMatch(/^bao-gia-.*\.csv$/);
});

test('hợp đồng: tạo trực tiếp, văn bản từ mẫu, PDF, ký và khóa, phụ lục', async ({
  page,
  playwright,
}) => {
  const admin = await Api.dangNhap(playwright, 'admin');
  const mau = await admin.goi('POST', '/v1/document-templates', {
    ten_mau: `Mẫu e2e ${duoi()}`,
    loai_vb: 'hop_dong',
    noi_dung: MAU,
    mac_dinh: true,
  });
  expect(mau.status).toBe(201);

  await dangNhap(page);
  await page.goto('/contracts');
  await nut(page, 'Tạo hợp đồng').click();
  const f = hop(page, 'Tạo hợp đồng trực tiếp');
  await chon(f, 'Khách hàng').selectOption({ index: 1 });
  await chon(f, 'Cách tính giá').selectOption('theo_thang');
  await o(f, 'Ngày ký').fill('2026-12-01');
  await o(f, 'Từ ngày').fill('2026-12-01');
  await o(f, 'Đến ngày').fill('2027-11-30');
  await o(f, 'Giá trị (₫)').fill('5000000');
  await nut(f, 'Tạo hợp đồng').click();
  await expect(page).toHaveURL(/\/contracts\/[0-9a-f-]{36}$/);
  await expect(page.getByText('Theo tháng').first()).toBeVisible();
  const id = page.url().split('/').pop()!;

  // Kích hoạt (cần số hợp đồng) bằng API, rồi làm tiếp bằng giao diện.
  const hd = (await admin.goi('GET', `/v1/contracts/${id}`)).body;
  const sua = await admin.goi(
    'PATCH',
    `/v1/contracts/${id}`,
    { so_hd: `HD-E2E-${duoi()}` },
    khop(hd.version),
  );
  expect(sua.status).toBe(200);
  const kh = await admin.goi('POST', `/v1/contracts/${id}:activate`, {}, khop(sua.body.version));
  expect(kh.status, JSON.stringify(kh.body)).toBe(200);
  await page.reload();

  // Văn bản từ mẫu.
  await nut(page, 'Lập văn bản từ mẫu').click();
  await nut(hop(page, 'Lập văn bản từ mẫu'), 'Lập văn bản').click();
  const bang = page.getByRole('table', { name: 'Văn bản của hợp đồng' });
  await expect(bang).toContainText('Nháp');
  const [pdf] = await Promise.all([page.waitForEvent('popup'), nut(bang, 'Xem PDF').click()]);
  await pdf.close();
  await nut(bang, 'Đánh dấu đã gửi').click();
  await expect(bang).toContainText('Đã gửi');
  await expect(nut(bang, 'Sửa')).toHaveCount(0);
  await nut(bang, 'Đã ký').click();
  await nut(hop(page, 'Ghi nhận đã ký'), 'Xác nhận đã ký').click();
  await expect(bang).toContainText('Đã ký: sửa bằng phụ lục');
  await expect(nut(bang, 'Sửa')).toHaveCount(0);
  await expect(nut(bang, 'Tạo bản mới')).toHaveCount(0);
  await expect(nut(bang, 'Đánh dấu đã gửi')).toHaveCount(0);

  // Phụ lục.
  await nut(page, 'Lập phụ lục').click();
  const pl = hop(page, 'Lập phụ lục hợp đồng');
  await o(pl, 'Tiêu đề').fill('Gia hạn một năm');
  await o(pl, 'Gia hạn đến ngày').fill('2028-11-30');
  await o(pl, 'Giá trị thêm (₫)').fill('1000000');
  await nut(pl, 'Lập phụ lục').click();
  const bpl = page.getByRole('table', { name: 'Phụ lục của hợp đồng' });
  await expect(bpl).toContainText('Gia hạn một năm');
  await nut(bpl, 'Ký phụ lục').click();
  await expect(bpl).toContainText('Đã ký');
  await expect(page.getByText('30/11/2028').first()).toBeVisible();

  // Danh sách: lọc cách tính giá, xuất CSV.
  await page.goto('/contracts');
  await chon(page, 'Cách tính giá').selectOption('theo_thang');
  await expect(page.getByRole('table', { name: 'Danh sách hợp đồng' })).toContainText('Theo tháng');
  const dl = page.waitForEvent('download');
  await nut(page, 'Xuất CSV').click();
  expect((await dl).suggestedFilename()).toMatch(/^hop-dong-.*\.csv$/);
  await admin.dong();
});

test('mẫu văn bản: thêm, kiểm tra, sửa, xóa', async ({ page }) => {
  await dangNhap(page);
  await page.goto('/settings/document-templates');
  await expect(h1(page)).toHaveText('Mẫu văn bản');
  const ten = `Mẫu thử ${duoi()}`;
  await nut(page, 'Thêm mẫu').click();
  const f = hop(page, 'Thêm mẫu văn bản');
  await o(f, 'Tên mẫu').fill(ten);
  await chon(f, 'Loại văn bản').selectOption('bao_gia');
  await f
    .getByRole('textbox', { name: 'Nội dung mẫu', exact: true })
    .fill('# Mẫu\n{{TenKH}}\n[PHAM_VI]');
  await nut(f, 'Kiểm tra mẫu').click();
  await expect(f.getByText('PHAM_VI')).toBeVisible();
  await nut(f, 'Lưu mẫu').click();
  const hang = page.getByRole('row', { name: new RegExp(ten) });
  await expect(hang).toBeVisible();
  await nut(hang, 'Sửa').click();
  await o(hop(page, `Sửa mẫu ${ten}`), 'Tên mẫu').fill(`${ten} v2`);
  await nut(hop(page, `Sửa mẫu ${ten}`), 'Lưu mẫu').click();
  const hang2 = page.getByRole('row', { name: new RegExp(`${ten} v2`) });
  await expect(hang2).toBeVisible();
  await nut(hang2, 'Xóa').click();
  await nut(hop(page, `Xóa mẫu ${ten} v2`), 'Xóa mẫu').click();
  await expect(page.getByRole('row', { name: new RegExp(ten) })).toHaveCount(0);
});

test('xem được trên màn điện thoại 390px', async ({ page, playwright }) => {
  const admin = await Api.dangNhap(playwright, 'admin');
  const hd = (await admin.tatCa('/v1/contracts'))[0];
  await admin.dong();
  await page.setViewportSize({ width: 390, height: 844 });
  await dangNhap(page);
  for (const duong of [
    '/sales',
    '/quotes',
    '/orders',
    '/contracts',
    ...(hd ? [`/contracts/${hd.id}`] : []),
    '/settings/document-templates',
  ]) {
    await page.goto(duong);
    await expect(h1(page)).toBeVisible();
    await expect(page.getByText('Đang tải…')).toHaveCount(0);
    const rong = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(rong, `${duong} tràn ngang`).toBeLessThanOrEqual(390);
  }
});
