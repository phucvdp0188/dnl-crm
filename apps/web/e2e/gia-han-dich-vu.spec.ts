/**
 * Gia hạn dịch vụ có thời hạn và chữ ký số (việc 2.2, phần web; API S18). Dữ liệu giả, API thật.
 * Không kiểm gửi thư: hệ thống chỉ ghi nhận đã liên hệ.
 */
import { expect, test, type Page } from '@playwright/test';
import ExcelJS from 'exceljs';
import {
  Api,
  chon,
  dangNhap,
  dangNhapBang,
  hop,
  khop,
  nut,
  o,
  the,
  UNG_VIEN,
  moMuc,
} from './ho-tro';

/** `yyyy-MM-dd` cách hôm nay `n` ngày, theo giờ Việt Nam. */
function ngayCach(n: number): string {
  const d = new Date(Date.now() + n * 86_400_000);
  return d.toLocaleDateString('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' });
}
const vn = (d: string) => d.split('-').reverse().join('/');
const heading = (page: Page, name: string | RegExp) =>
  page.getByRole('heading', { level: 1, name });
const serial = () => `E2E${Date.now()}${Math.floor(Math.random() * 1000)}`;

async function khachDau(api: Api) {
  return (await api.tatCa('/v1/customers'))[0]!;
}

async function taoCks(api: Api, khachId: string, hetHan: string, so = serial()) {
  const r = await api.goi('POST', '/v1/digital-signatures', {
    khach_hang_id: khachId,
    nha_cung_cap: 'VNPT',
    so_serial: so,
    goi_nam: 'nam_1',
    den_ngay: hetHan,
  });
  expect(r.status, JSON.stringify(r.body)).toBe(201);
  return r.body as { id: string; code: string; version: number; so_serial: string };
}

test('chữ ký số: thêm, liên hệ, gia hạn hai cách, ngừng, dùng lại, xóa', async ({
  page,
  playwright,
}) => {
  const admin = await Api.dangNhap(playwright, 'admin');
  const khach = await khachDau(admin);
  await dangNhap(page);
  await (await moMuc(page, 'Gia hạn dịch vụ')).click();
  await expect(heading(page, 'Gia hạn dịch vụ')).toBeVisible();
  await page.getByRole('link', { name: 'Chữ ký số', exact: true }).click();
  await expect(heading(page, 'Chữ ký số')).toBeVisible();

  // Thêm: bỏ trống ngày hết hạn thì API tính từ ngày bắt đầu và gói.
  await nut(page, 'Thêm chữ ký số').click();
  const them = hop(page, 'Thêm chữ ký số');
  await them.getByRole('searchbox', { name: 'Tìm khách hàng' }).fill(khach.code);
  await expect(chon(them, 'Khách hàng').locator(`option[value="${khach.id}"]`)).toHaveCount(1);
  await chon(them, 'Khách hàng').selectOption(khach.id);
  await o(them, 'Nhà cung cấp').fill('VNPT');
  const so = serial();
  await o(them, 'Số serial').fill(so);
  await them.getByLabel('Hiệu lực từ').fill('2026-01-01');
  await nut(them, 'Lưu').click();
  await expect(page).toHaveURL(/\/digital-signatures\/[0-9a-f-]{36}$/);
  const thongTin = the(page, 'Thông tin');
  await expect(thongTin).toContainText(vn('2026-12-31'));
  const urlCu = page.url();

  await nut(page, 'Liên hệ').click();
  const lh = page.getByRole('dialog', { name: /^Ghi nhận liên hệ/ });
  await nut(lh, 'Ghi nhận').click();
  await expect(lh.getByRole('alert')).toContainText('Chọn trạng thái, kênh hoặc nhập ghi chú.');
  await chon(lh, 'Trạng thái liên hệ').selectOption('da_goi');
  await chon(lh, 'Kênh').selectOption('Gọi điện');
  await o(lh, 'Ghi chú').fill('Khách hẹn tuần sau');
  await nut(lh, 'Ghi nhận').click();
  await expect(lh).toBeHidden();
  await expect(thongTin).toContainText('Đã gọi');
  await expect(thongTin).toContainText('Khách hẹn tuần sau');

  // Người khác sửa trong lúc hộp thoại đang mở: hiện lỗi 409 của API.
  const id = urlCu.split('/').pop()!;
  await nut(page, 'Gia hạn').click();
  let gh = hop(page, 'Gia hạn chữ ký số');
  const ban = (await admin.goi('GET', `/v1/digital-signatures/${id}`)).body;
  const sua = await admin.goi(
    'PATCH',
    `/v1/digital-signatures/${id}`,
    { nguoi_giu_token: 'Khách giữ' },
    khop(ban.version),
  );
  expect(sua.status).toBe(200);
  await nut(gh, 'Gia hạn').click();
  await expect(gh.getByRole('alert')).toContainText('người khác sửa');
  await nut(gh, 'Đóng').click();

  // Cùng chứng thư: hạn mới = hạn cũ + 1 ngày + gói − 1.
  await nut(page, 'Gia hạn').click();
  gh = hop(page, 'Gia hạn chữ ký số');
  await nut(gh, 'Gia hạn').click();
  await expect(gh).toBeHidden();
  await expect(thongTin).toContainText(vn('2027-12-31'));
  await expect(the(page, 'Lịch sử gia hạn')).toContainText('Gia hạn cùng chứng thư');

  // Cấp chứng thư mới: sang bản mới, bản cũ chỉ còn xem và xóa.
  await nut(page, 'Gia hạn').click();
  gh = hop(page, 'Gia hạn chữ ký số');
  await chon(gh, 'Cách gia hạn').selectOption('moi');
  const soMoi = serial();
  await o(gh, 'Số serial mới').fill(soMoi);
  await nut(gh, 'Gia hạn').click();
  await expect(page).not.toHaveURL(urlCu);
  await expect(thongTin).toContainText(soMoi);
  await expect(the(page, 'Bản liên quan')).toContainText(so);
  const urlMoi = page.url();
  await page.goto(urlCu);
  await expect(page.getByRole('note')).toContainText('đã được thay bằng bản khác');
  await expect(nut(page, 'Gia hạn')).toHaveCount(0);
  await expect(nut(page, 'Sửa')).toHaveCount(0);
  await page.getByRole('link', { name: 'Mở bản mới' }).click();
  await expect(page).toHaveURL(urlMoi);

  await nut(page, 'Ngừng sử dụng').click();
  const ngung = hop(page, 'Ngừng sử dụng chữ ký số');
  await nut(ngung, 'Ngừng sử dụng').click();
  await expect(ngung.getByRole('alert')).toContainText('Chọn lý do ngừng sử dụng.');
  await o(ngung, 'Lý do ngừng').fill('Khách đổi nhà cung cấp');
  await nut(ngung, 'Ngừng sử dụng').click();
  await expect(ngung).toBeHidden();
  await expect(thongTin).toContainText('Khách đổi nhà cung cấp');
  await nut(page, 'Dùng lại').click();
  await nut(hop(page, 'Dùng lại chữ ký số'), 'Dùng lại').click();
  await expect(thongTin).not.toContainText('Khách đổi nhà cung cấp');

  await nut(page, 'Xóa').click();
  await nut(hop(page, 'Xóa chữ ký số'), 'Xóa').click();
  await expect(page).toHaveURL(/\/digital-signatures$/);
  const conLai = await admin.tatCa(`/v1/digital-signatures?trang_thai_sd=tat_ca&q=${soMoi}`);
  expect(conLai).toHaveLength(0);
  await admin.dong();
});

test('rà soát chữ ký số hết hạn: ngừng hàng loạt', async ({ page, playwright }) => {
  const admin = await Api.dangNhap(playwright, 'admin');
  const c = await taoCks(admin, (await khachDau(admin)).id, ngayCach(-200));
  await dangNhap(page);
  await page.goto('/digital-signatures');
  await page.getByRole('link', { name: 'Rà soát hết hạn' }).click();
  await expect(heading(page, 'Rà soát chữ ký số')).toBeVisible();
  await page.getByRole('checkbox', { name: `Chọn ${c.code}` }).check();
  await nut(page, 'Ngừng 1 chữ ký số').click();
  await expect(page.getByRole('status').filter({ hasText: 'Đã ngừng' })).toContainText(
    'Đã ngừng 1 chữ ký số',
  );
  await expect(page.getByRole('checkbox', { name: `Chọn ${c.code}` })).toHaveCount(0);
  const sau = (await admin.goi('GET', `/v1/digital-signatures/${c.id}`)).body;
  expect(sau.trang_thai_sd).toBe('ngung_su_dung');
  await admin.dong();
});

test('dịch vụ có thời hạn: thêm, sửa, không gia hạn, xóa', async ({ page, playwright }) => {
  const admin = await Api.dangNhap(playwright, 'admin');
  const khach = await khachDau(admin);
  await admin.dong();
  await dangNhap(page);
  await page.goto(`/customers/${khach.id}?tab=dich-vu`);
  const theDv = the(page, 'Dịch vụ có thời hạn');
  await nut(theDv, 'Thêm dịch vụ').click();
  const them = hop(page, 'Thêm dịch vụ có thời hạn');
  await them.getByLabel('Hết hạn').fill(ngayCach(20));
  await nut(them, 'Lưu').click();
  await expect(them.getByRole('alert')).toContainText('Nhập mã dịch vụ hoặc tên dịch vụ.');
  const ten = `Tên miền ${serial()}`;
  await o(them, 'Tên dịch vụ').fill(ten);
  await nut(them, 'Lưu').click();
  await expect(them).toBeHidden();
  const dong = theDv.getByRole('row').filter({ hasText: ten });
  await expect(dong).toContainText('Còn 20 ngày');
  await dong.getByRole('link').first().click();
  await expect(heading(page, ten)).toBeVisible();

  await nut(page, 'Sửa').click();
  const sua = hop(page, 'Sửa dịch vụ');
  await sua.getByLabel('Hết hạn').fill(ngayCach(45));
  await nut(sua, 'Lưu').click();
  await expect(sua).toBeHidden();
  const thongTin = the(page, 'Thông tin');
  await expect(thongTin).toContainText('Còn 45 ngày');

  await nut(page, 'Liên hệ').click();
  const lh = page.getByRole('dialog', { name: /^Ghi nhận liên hệ/ });
  await chon(lh, 'Trạng thái liên hệ').selectOption('khong_gia_han');
  await expect(lh).toContainText('Dịch vụ sẽ chuyển sang Ngừng');
  await nut(lh, 'Ghi nhận').click();
  await expect(lh).toBeHidden();
  await expect(thongTin).toContainText('Ngừng');

  await nut(page, 'Xóa').click();
  await nut(hop(page, 'Xóa dịch vụ'), 'Xóa').click();
  await expect(page).toHaveURL(/\/term-services$/);
  await page.getByRole('searchbox', { name: 'Tìm dịch vụ' }).fill(ten);
  await expect(page.getByText('Không có dịch vụ.')).toBeVisible();
});

test('sắp đến hạn: lọc, liên hệ tại dòng, xuất Excel; thẻ trong hồ sơ khách', async ({
  page,
  playwright,
}) => {
  const admin = await Api.dangNhap(playwright, 'admin');
  const khach = await khachDau(admin);
  const c = await taoCks(admin, khach.id, ngayCach(5));
  await dangNhap(page);
  await page.goto('/renewals');
  await page.getByRole('searchbox', { name: 'Tìm', exact: true }).fill(c.so_serial);
  // Ô tìm trễ 300 ms: chờ danh sách đã lọc rồi mới bấm, nếu không bảng tải lại giữa chừng.
  await expect(page.getByText('1 mục.', { exact: true })).toBeVisible();
  const dong = page.getByRole('row').filter({ hasText: 'Chữ ký số VNPT' });
  await expect(dong).toHaveCount(1);
  await expect(dong).toContainText('Còn 5 ngày');
  await expect(page.getByRole('list', { name: 'Số mục theo thời hạn' })).toContainText('1–7 ngày');

  await nut(dong, 'Liên hệ').click();
  const lh = page.getByRole('dialog', { name: `Ghi nhận liên hệ ${c.code}` });
  await chon(lh, 'Trạng thái liên hệ').selectOption('khach_hen');
  await nut(lh, 'Ghi nhận').click();
  await expect(lh).toBeHidden();
  await expect(dong).toContainText('Khách hẹn');

  const cho = page.waitForEvent('download');
  await nut(page, 'Xuất Excel').click();
  const tep = await cho;
  expect(tep.suggestedFilename()).toMatch(/^sap-den-han-\d{4}-\d{2}-\d{2}\.xlsx$/);
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(await tep.path());
  const bang = wb.getWorksheet('Sắp đến hạn')!;
  expect(bang.rowCount).toBe(2);
  expect(bang.getRow(2).values).toEqual(expect.arrayContaining([c.code, c.so_serial, 'Khách hẹn']));

  await page.goto(`/customers/${khach.id}?tab=dich-vu`);
  await expect(the(page, 'Chữ ký số')).toContainText(c.code);
  await admin.dong();
});

test('phạm vi: nhân viên không thấy chữ ký số của khách người khác', async ({
  page,
  playwright,
}) => {
  const admin = await Api.dangNhap(playwright, 'admin');
  const ten = UNG_VIEN.NV[0]!;
  const nv = await Api.dangNhap(playwright, ten);
  const cuaNv = new Set((await nv.tatCa('/v1/customers')).map((k) => k.id));
  const ngoai = (await admin.tatCa('/v1/customers')).find((k) => !cuaNv.has(k.id))!;
  const c = await taoCks(admin, ngoai.id, ngayCach(10));
  await nv.dong();
  await admin.dong();

  await dangNhapBang(page, ten);
  await page.goto('/digital-signatures');
  await page.getByRole('searchbox', { name: 'Tìm chữ ký số' }).fill(c.so_serial);
  await expect(page.getByText('Không có chữ ký số.')).toBeVisible();
  await page.goto(`/digital-signatures/${c.id}`);
  await expect(page.getByText('Không tìm thấy chữ ký số')).toBeVisible();
});

test('thiếu TK_SUA: chỉ xem, không có nút ghi', async ({ page, playwright }) => {
  const admin = await Api.dangNhap(playwright, 'admin');
  const c = await taoCks(admin, (await khachDau(admin)).id, ngayCach(8));
  await admin.dong();
  // Ma trận mặc định cho mọi nhân viên TK_SUA, nên bỏ quyền ngay trên phản hồi phiên để kiểm giao diện.
  await page.route(/\/v1\/auth\/(login|refresh)$/, async (route) => {
    if (route.request().method() !== 'POST') return route.continue();
    const res = await route.fetch();
    const body = await res.json();
    if (body.user) {
      body.user.permissions = body.user.permissions.filter((p: string) => p !== 'TK_SUA');
    }
    await route.fulfill({ response: res, json: body });
  });
  await dangNhap(page);
  for (const [duong, tieuDe, vang] of [
    ['/renewals', 'Gia hạn dịch vụ', 'Liên hệ'],
    ['/digital-signatures', 'Chữ ký số', 'Thêm chữ ký số'],
    ['/term-services', 'Dịch vụ có thời hạn', 'Thêm dịch vụ'],
    [`/digital-signatures/${c.id}`, `Chữ ký số ${c.code}`, 'Gia hạn'],
  ] as const) {
    await page.goto(duong);
    await expect(heading(page, tieuDe)).toBeVisible();
    await expect(page.getByText('Đang tải…')).toHaveCount(0);
    await expect(nut(page, vang)).toHaveCount(0);
  }
  await page.goto('/digital-signatures/review');
  await expect(page.getByText('Bạn không có quyền sửa chữ ký số.')).toBeVisible();
});
