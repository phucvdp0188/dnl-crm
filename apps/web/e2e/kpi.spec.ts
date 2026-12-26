/** Menu 19, 20, 21 (hiệu suất, KPI & thù lao, KPI kế toán) trên API thật, dữ liệu giả. */
import { expect, test, type Browser, type Page } from '@playwright/test';
import { Api, chon, dangNhapBang, hop, kiemDienThoai, nut, o, the, UNG_VIEN, xuat } from './ho-tro';

test.describe.configure({ mode: 'serial' });

/** Tháng trước theo giờ Việt Nam: tháng mặc định của màn lương. */
const KY = (() => {
  const nay = new Date(Date.now() + 7 * 3600_000);
  return new Date(Date.UTC(nay.getUTCFullYear(), nay.getUTCMonth() - 1, 1))
    .toISOString()
    .slice(0, 7);
})();

async function moTrang(browser: Browser, username: string): Promise<Page> {
  const page = await (await browser.newContext()).newPage();
  await dangNhapBang(page, username);
  return page;
}

/** URL chỉ mang tab và tháng, không mang số tiền. */
const urlSach = (page: Page) =>
  expect(new URL(page.url()).search).toMatch(/^(\?(tab=[a-z-]+&)?(ky=\d{4}-\d{2})?)?$/);

let nvId = '';
let nvTen = '';
const NV = UNG_VIEN.NV[0]!;

test('lương: lập chế độ, chấm công, chốt; nhân viên chỉ thấy phiếu mình rồi xác nhận; chi', async ({
  browser,
  playwright,
}, info) => {
  const nv = await Api.dangNhap(playwright, NV);
  nvId = nv.me.id;
  const ad = await Api.dangNhap(playwright, 'admin');
  const ds = (await ad.goi('GET', '/v1/users')).body.rows as { id: string; ho_ten: string }[];
  nvTen = ds.find((u) => u.id === nvId)!.ho_ten;

  const page = await moTrang(browser, 'admin');
  await page.goto(`/pay-sheets?tab=che-do&ky=${KY}`);
  await nut(page, 'Thêm chế độ').click();
  const f = hop(page, 'Thêm chế độ lương');
  await chon(f, 'Nhân viên').selectOption(nvId);
  await chon(f, 'Cách tính lương').selectOption({ label: '3P' });
  await f.getByLabel('Áp dụng từ tháng').fill(KY);
  await o(f, 'Lương cơ bản (₫)').fill('5.310.000');
  await nut(f, 'Lưu chế độ').click();
  await expect(f).toBeHidden();

  // Sửa gửi If-Match và chỉ trường đã đổi.
  const dong = page.getByRole('row').filter({ hasText: nvTen }).first();
  await expect(dong).toBeVisible();
  await kiemDienThoai(page, info, 'che-do-luong');

  await page.goto(`/pay-sheets?tab=cong&ky=${KY}`);
  const cong = page.getByRole('row').filter({ hasText: nvTen });
  await cong.getByRole('textbox', { name: /^Ngày công/ }).fill('26');
  await nut(page, 'Lưu chấm công').click();
  await expect(page.getByRole('status').filter({ hasText: 'Đã lưu chấm công' })).toBeVisible();

  await page.goto(`/pay-sheets?tab=nhom&ky=${KY}`);
  await expect(nut(page, 'Chốt cả nhóm')).toBeVisible();
  const tep = await xuat(page);
  expect(tep.sheets.get('Bảng lương')!.length).toBeGreaterThan(1);
  await page.getByRole('link', { name: nvTen, exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/pay-sheets/${nvId}\\?ky=${KY}$`));
  await nut(page, 'Chốt bảng').click();
  const c = hop(page, 'Chốt bảng');
  await nut(c, 'Chốt').click();
  await expect(c).toBeHidden();
  await expect(page.getByText('Đã chốt', { exact: true })).toBeVisible();
  urlSach(page);
  await kiemDienThoai(page, info, 'phieu-luong');

  // Nhân viên: không tab nhóm, không nút chốt, chi; phiếu người khác bị chặn.
  const cuaNv = await moTrang(browser, NV);
  await cuaNv.goto(`/pay-sheets?ky=${KY}`);
  await expect(nut(cuaNv, 'Xác nhận bảng')).toBeVisible();
  await expect(cuaNv.getByRole('navigation', { name: 'Các tab KPI và thù lao' })).toHaveCount(0);
  for (const ten of ['Chốt bảng', 'Chi đợt 1', 'Điều chỉnh', 'Mở chốt']) {
    await expect(nut(cuaNv, ten)).toHaveCount(0);
  }
  await cuaNv.goto(`/pay-sheets/${ad.me.id}?ky=${KY}`);
  await expect(cuaNv.getByRole('alert').filter({ hasText: /không/i })).toBeVisible();
  await cuaNv.goto(`/pay-sheets?ky=${KY}`);
  await nut(cuaNv, 'Xác nhận bảng').click();
  await nut(hop(cuaNv, 'Xác nhận bảng'), 'Tôi xác nhận').click();
  await expect(cuaNv.getByText('NV đã xác nhận', { exact: true })).toBeVisible();

  // Chi: hộp xác nhận hiện đúng số tiền rồi mới chi.
  await page.reload();
  await expect(nut(page, 'Điều chỉnh')).toHaveCount(0);
  await nut(page, 'Chi đợt 1').click();
  const chi = hop(page, 'Chi đợt 1');
  await expect(chi.getByText('₫')).toBeVisible();
  await nut(chi, 'Xác nhận chi').click();
  await expect(chi).toBeHidden();
  await expect(page.getByText(/phiếu chi đợt 1:/)).toBeVisible();
  await expect(nut(page, 'Mở chốt')).toHaveCount(0);

  await nv.dong();
  await ad.dong();
});

test('lương: trưởng nhóm xem nhóm nhưng không có nút chốt, chấm công, chế độ', async ({
  browser,
}) => {
  const page = await moTrang(browser, UNG_VIEN.TN[0]!);
  await page.goto(`/pay-sheets?tab=nhom&ky=${KY}`);
  await expect(page.getByRole('table', { name: 'Bảng lương cả nhóm' })).toBeVisible();
  await expect(nut(page, 'Chốt cả nhóm')).toHaveCount(0);
  const tab = page.getByRole('navigation', { name: 'Các tab KPI và thù lao' });
  await expect(tab.getByRole('link', { name: 'Nhóm' })).toBeVisible();
  await expect(tab.getByRole('link', { name: 'Chấm công' })).toHaveCount(0);
  await expect(tab.getByRole('link', { name: 'Chế độ lương' })).toHaveCount(0);
});

test('KPI kế toán: chốt cả nhóm, mở chốt một người; nhân viên chỉ thấy của mình', async ({
  browser,
}, info) => {
  const page = await moTrang(browser, 'admin');
  await page.goto(`/accounting-kpi?ky=${KY}`);
  const bang = page.getByRole('table', { name: 'KPI kế toán cả nhóm' });
  await expect(bang).toBeVisible();
  await nut(page, 'Chốt cả nhóm').click();
  const f = hop(page, 'Chốt cả nhóm');
  await nut(f, 'Chốt').click();
  await expect(page.getByRole('status').filter({ hasText: /Đã chốt \d+ người/ })).toBeVisible();
  await kiemDienThoai(page, info, 'kpi-ke-toan');

  await bang.getByRole('link').first().click();
  await expect(page).toHaveURL(/\/accounting-kpi\/[0-9a-f-]{36}\?ky=/);
  await expect(the(page, 'Cách tính')).toBeVisible();
  await kiemDienThoai(page, info, 'phieu-kpi-ke-toan');
  await nut(page, 'Mở chốt').click();
  await nut(hop(page, 'Mở chốt'), 'Mở chốt').click();
  await expect(page.getByText('Chưa chốt', { exact: true })).toBeVisible();

  const nv = await moTrang(browser, NV);
  await nv.goto(`/accounting-kpi?ky=${KY}`);
  await expect(nv.getByRole('heading', { level: 2 }).filter({ hasText: nvTen })).toBeVisible();
  await expect(nv.getByRole('table', { name: 'KPI kế toán cả nhóm' })).toHaveCount(0);
  await expect(nut(nv, 'Chốt KPI')).toHaveCount(0);
});

test('hiệu suất: quản lý xem nhóm và xuất Excel; nhân viên chỉ thấy mình', async ({
  browser,
}, info) => {
  const page = await moTrang(browser, UNG_VIEN.QL[0]!);
  await page.goto('/performance');
  await chon(page, 'Kỳ').selectOption('y0');
  await expect(the(page, 'Theo nhân viên')).toBeVisible();
  await expect(chon(page, 'Nhân viên')).toBeVisible();
  const tep = await xuat(page);
  expect([...tep.sheets.keys()]).toEqual(['Theo nhân viên', 'Theo danh mục']);
  await kiemDienThoai(page, info, 'hieu-suat');

  const nv = await moTrang(browser, NV);
  await nv.goto('/performance');
  await expect(the(nv, 'Theo nhân viên').getByRole('row')).toHaveCount(2);
  await expect(chon(nv, 'Nhân viên')).toHaveCount(0);
});

test('cài đặt lương và KPI kế toán: nạp mặc định, sửa, lưu', async ({ browser }, info) => {
  const page = await moTrang(browser, 'admin');
  await page.goto('/settings/pay');
  const luong = the(page, 'Lương 3P');
  await expect(luong.getByRole('table')).toBeVisible();
  const nap = nut(luong, 'Nạp bộ mặc định');
  if (await nap.isVisible()) await nap.click();
  await nut(luong, 'Sửa').first().click();
  const f = hop(page, 'Sửa dòng cấu hình');
  await o(f, 'Ghi chú').fill('e2e');
  await nut(f, 'Lưu dòng').click();
  await expect(f).toBeHidden();
  await kiemDienThoai(page, info, 'cai-dat-luong');

  await page.goto('/settings/accounting-kpi');
  await nut(page, 'Lưu công thức').click();
  await expect(page.getByRole('status').filter({ hasText: 'Đã lưu công thức' })).toBeVisible();
  await kiemDienThoai(page, info, 'cai-dat-kpi-ke-toan');
});

test('dự án: thẻ KPI & P3, sửa thông tin hồ sơ', async ({ browser, playwright }, info) => {
  const ad = await Api.dangNhap(playwright, 'admin');
  const duAn = await ad.tatCa('/v1/projects');
  const d = duAn[0]!;
  await ad.dong();

  const page = await moTrang(browser, 'admin');
  await page.goto(`/projects/${d.id}`);
  const kpi = the(page, 'KPI & P3');
  await nut(kpi, 'Sửa KPI').click();
  const f = hop(page, 'Thông tin KPI của hồ sơ');
  // Có nhóm hồ sơ thì dự án mới được tính là hồ sơ KPI.
  await chon(f, 'Nhóm hồ sơ').selectOption({ index: 1 });
  await chon(f, 'Phụ trách hồ sơ').selectOption(nvId);
  await f.getByLabel('Ngày đủ hồ sơ').fill(`${KY}-05`);
  await nut(f, 'Lưu KPI').click();
  await expect(f).toBeHidden();
  await expect(kpi.getByText(nvTen).first()).toBeVisible();
  await kiemDienThoai(page, info, 'du-an-kpi');
});
