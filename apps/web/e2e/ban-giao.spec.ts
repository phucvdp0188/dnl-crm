/** Menu 25 (báo cáo công việc) và 26 (bàn giao) trên API thật, dữ liệu giả. */
import { expect, test, type Browser, type Page } from '@playwright/test';
import { Api, chon, dangNhapBang, hop, kiemDienThoai, nut, o, the, UNG_VIEN } from './ho-tro';

const DAU = `bg-e2e-${Date.now() % 1_000_000}`;

async function moTrang(browser: Browser, username: string): Promise<Page> {
  const page = await (await browser.newContext()).newPage();
  await dangNhapBang(page, username);
  return page;
}

async function taiPdf(page: Page) {
  const cho = page.waitForEvent('response', (r) => r.url().endsWith('/pdf'));
  await nut(page, 'Tải PDF').click();
  const res = await cho;
  expect(res.status()).toBe(200);
  expect(res.headers()['content-type']).toContain('application/pdf');
}

/** Lệnh trong hộp xác nhận. */
async function xacNhan(page: Page, mo: string, tieuDe: string, dongY: string) {
  await nut(page, mo).click();
  const f = hop(page, tieuDe);
  await nut(f, dongY).click();
}

test('báo cáo công việc: nhân viên lập, gửi; quản lý mở từ thông báo và nhận xét', async ({
  browser,
  playwright,
}, info) => {
  // Một nhân viên chưa có báo cáo quý của kỳ gợi ý đầu tiên.
  let nv: Api | undefined;
  for (const u of UNG_VIEN.NV) {
    const a = await Api.dangNhap(playwright, u);
    const ky = (await a.goi('GET', '/v1/staff-reports/periods')).body.rows.find(
      (r: { loai_ky: string }) => r.loai_ky === 'quy',
    ).ky as string;
    const co = await a.goi('GET', `/v1/staff-reports?nhan_vien_id=${a.me.id}&loai_ky=quy&ky=${ky}`);
    if (!co.body.rows.length) {
      nv = a;
      break;
    }
    await a.dong();
  }
  expect(nv, 'dữ liệu giả: cần một NV chưa có báo cáo quý này').toBeTruthy();

  const page = await moTrang(browser, nv!.me.username);
  await page.goto('/staff-reports');
  await nut(page, 'Lập báo cáo').click();
  const f = hop(page, 'Lập báo cáo công việc');
  await chon(f, 'Loại kỳ').selectOption('quy');
  await nut(f, 'Tạo báo cáo').click();
  await expect(page).toHaveURL(/\/staff-reports\/[0-9a-f-]{36}$/);
  const id = page.url().split('/').pop()!;
  await expect(the(page, 'Số liệu trong kỳ')).toBeVisible();

  await o(page, 'Kết quả công việc nổi bật').fill(`${DAU} xong tờ khai quý`);
  await nut(page, 'Lưu nháp').click();
  await expect(page.getByRole('status').filter({ hasText: 'Đã lưu nháp' })).toBeVisible();
  await nut(page, 'Làm mới số liệu').click();
  await expect(page.getByRole('status').filter({ hasText: 'Đã tính lại' })).toBeVisible();
  await taiPdf(page);
  await kiemDienThoai(page, info, 'bao-cao-nhap');

  const nhap = (await nv!.goi('GET', `/v1/staff-reports/${id}`)).body;
  let quanLy: Api | undefined;
  for (const u of [...UNG_VIEN.TN, ...UNG_VIEN.QL]) {
    const a = await Api.dangNhap(playwright, u);
    if (a.me.id === nhap.nguoi_nhan) {
      quanLy = a;
      break;
    }
    await a.dong();
  }
  expect(quanLy, 'dữ liệu giả: báo cáo phải tự chọn quản lý trực tiếp').toBeTruthy();

  await xacNhan(page, 'Gửi quản lý', 'Gửi báo cáo', 'Gửi');
  await expect(page.getByText('Đã gửi', { exact: true })).toBeVisible();
  await expect(o(page, 'Kết quả công việc nổi bật')).toHaveCount(0);

  const ql = await moTrang(browser, quanLy!.me.username);
  await ql.getByRole('button', { name: /^Thông báo, / }).click();
  await ql
    .getByRole('button', { name: new RegExp(`Báo cáo công việc ${nhap.ky_text}`) })
    .first()
    .click();
  await expect(ql).toHaveURL(new RegExp(`/staff-reports/${id}$`));
  await o(ql, 'Nhận xét').fill(`${DAU} tốt`);
  await nut(ql, 'Đã xem và nhận xét').click();
  await expect(ql.getByText('Đã xem', { exact: true })).toBeVisible();

  await ql.goto('/staff-reports');
  await chon(ql, 'Trạng thái').selectOption('da_xem');
  await expect(ql.getByRole('link', { name: nhap.code, exact: true })).toBeVisible();
  await kiemDienThoai(ql, info, 'bao-cao-ds');

  await page.context().close();
  await ql.context().close();
  await nv!.dong();
  await quanLy!.dong();
});

test('bàn giao nhân viên nghỉ: lập, sửa, chốt, chuyển giao', async ({
  browser,
  playwright,
}, info) => {
  const admin = await Api.dangNhap(playwright, 'admin');
  // Hai nhân viên do test tạo: chuyển giao không đụng dữ liệu của spec khác.
  const tao = async (hau: string) => {
    const ten = `${DAU} ${hau}`;
    const r = await admin.goi('POST', '/v1/user-accounts', {
      username: `${DAU}${hau}`.replaceAll('-', ''),
      ho_ten: ten,
      vai_tro: 'NV',
    });
    expect(r.status, JSON.stringify(r.body)).toBe(201);
    const ds = (await admin.goi('GET', '/v1/users')).body.rows as { id: string; ho_ten: string }[];
    return { ten, id: ds.find((u) => u.ho_ten === ten)!.id };
  };
  const giao = await tao('giao');
  const nhan = await tao('nhan');
  const khach = (await admin.goi('GET', '/v1/customers?limit=1')).body.rows[0] as { id: string };
  const viec = await admin.goi('POST', '/v1/tasks', {
    tieu_de: `${DAU} việc dở`,
    khach_hang_id: khach.id,
    nguoi_thuc_hien: giao.id,
  });
  expect(viec.status, JSON.stringify(viec.body)).toBe(201);

  const page = await moTrang(browser, 'admin');
  await page.goto('/handovers');
  await nut(page, 'Lập biên bản bàn giao').click();
  const f = hop(page, 'Lập biên bản bàn giao công việc');
  await chon(f, 'Người bàn giao').selectOption(giao.id);
  await chon(f, 'Người nhận').selectOption(nhan.id);
  await nut(f, 'Lập biên bản').click();
  await expect(page).toHaveURL(/\/staff-handovers\/[0-9a-f-]{36}$/);

  await o(page, 'Lý do').fill(`${DAU} nghỉ việc`);
  await expect(nut(page, 'Chốt biên bản')).toHaveCount(0);
  await nut(page, 'Lưu và tính lại số liệu').click();
  await expect(page.getByRole('status').filter({ hasText: 'Đã cập nhật' })).toBeVisible();
  await page.locator('summary', { hasText: 'Việc chưa hoàn thành' }).click();
  await expect(page.getByRole('cell', { name: `${DAU} việc dở` })).toBeVisible();
  await kiemDienThoai(page, info, 'ban-giao-nv-nhap');

  await xacNhan(page, 'Chốt biên bản', 'Chốt biên bản', 'Chốt');
  await expect(page.getByText('Đã chốt', { exact: true })).toBeVisible();
  await xacNhan(page, 'Thực hiện chuyển giao', 'Thực hiện chuyển giao', 'Xác nhận chuyển giao');
  const kq = the(page, 'Kết quả chuyển giao');
  await expect(kq.getByText('Không còn mục nào gắn với người nghỉ.')).toBeVisible();
  await expect(kq.locator('dt:has-text("Công việc") + dd')).toHaveText('1');
  await taiPdf(page);
  await kiemDienThoai(page, info, 'ban-giao-nv-xong');

  await page.context().close();
  await admin.dong();
});

test('bàn giao hồ sơ cho khách: gợi ý, sửa danh mục, xác nhận, file đã ký', async ({
  browser,
  playwright,
}, info) => {
  const nv = await Api.dangNhap(playwright, UNG_VIEN.NV[0]!);
  const khach = (await nv.goi('GET', '/v1/customers?limit=1')).body.rows[0] as {
    id: string;
    code: string;
  };
  expect(khach, 'dữ liệu giả: NV phải có khách').toBeTruthy();

  const page = await moTrang(browser, nv.me.username);
  await page.goto('/handovers');
  // NV không có `BG_NV`: chỉ thấy phần hồ sơ.
  await expect(nut(page, 'Lập biên bản bàn giao')).toHaveCount(0);
  await nut(page, 'Lập biên bản hồ sơ').click();
  const f = hop(page, 'Lập biên bản bàn giao hồ sơ');
  await chon(f, 'Khách hàng').selectOption(khach.id);
  await nut(f, 'Lập biên bản').click();
  await expect(page).toHaveURL(/\/customer-handovers\/[0-9a-f-]{36}$/);
  const id = page.url().split('/').pop()!;

  const dong = page.locator('.ds-dong > details');
  await expect(dong.first()).toBeVisible();
  const soGoiY = await dong.count();
  await nut(page, 'Thêm dòng').click();
  await o(dong.last(), 'Tên hồ sơ, tài liệu').fill(`${DAU} sổ quỹ`);
  await nut(page, 'Lưu biên bản').click();
  await expect(page.getByRole('status').filter({ hasText: 'Đã lưu biên bản' })).toBeVisible();
  await expect(dong).toHaveCount(soGoiY + 1);
  await kiemDienThoai(page, info, 'ban-giao-kh-nhap');

  await nut(page, 'Xác nhận đã bàn giao').click();
  const x = hop(page, 'Xác nhận bàn giao');
  // Không đánh dấu thanh lý hay kết thúc dịch vụ: spec khác còn dùng khách này.
  // Hai ô thanh lý, kết thúc dịch vụ chỉ hiện khi có `KH_SUA`.
  await expect(x.getByRole('checkbox')).toHaveCount(nv.me.permissions.includes('KH_SUA') ? 2 : 0);
  await nut(x, 'Đã bàn giao').click();
  await expect(page.getByRole('status').filter({ hasText: 'Đã xác nhận' })).toBeVisible();
  await expect(nut(page, 'Lưu biên bản')).toHaveCount(0);
  await expect(page.getByRole('cell', { name: `${DAU} sổ quỹ` })).toBeVisible();

  const file = the(page, 'Biên bản đã ký');
  await file.getByLabel('Tải file cho “File đã ký”').setInputFiles({
    name: `${DAU}.pdf`,
    mimeType: 'application/pdf',
    buffer: Buffer.from('%PDF-1.4\n%%EOF\n'),
  });
  await nut(file, 'Lưu file đã ký').click();
  await expect(file.getByRole('status').filter({ hasText: 'Đã lưu file' })).toBeVisible();
  const sau = (await nv.goi('GET', `/v1/customer-handovers/${id}`)).body;
  expect(sau.file_ky).toMatch(/^tep:/);
  await taiPdf(page);
  await kiemDienThoai(page, info, 'ban-giao-kh-xong');

  await page.context().close();
  await nv.dong();
});

test('cài đặt bàn giao: công tắc nhắc, điều khoản, mẫu danh mục', async ({ browser }, info) => {
  const page = await moTrang(browser, 'admin');
  await page.goto('/settings/handover');
  const nhac = page.getByRole('checkbox', { name: 'Nhắc nhân viên nộp báo cáo trong app' });
  await expect(nhac).not.toBeChecked();
  await nhac.click();
  await nut(hop(page, 'Xác nhận bật'), 'Xác nhận bật').click();
  await expect(nhac).toBeChecked();
  await nhac.click();
  await expect(nhac).not.toBeChecked();

  await o(page, 'Điều khoản mặc định của biên bản hồ sơ').fill(`${DAU} điều khoản`);
  await nut(page, 'Lưu cài đặt').click();
  await expect(page.getByRole('status').filter({ hasText: 'Đã lưu cài đặt' })).toBeVisible();

  const mau = page.locator('.ds-dong > details');
  await expect(mau.first()).toBeVisible();
  const so = await mau.count();
  await nut(page, 'Thêm mẫu').click();
  await o(mau.last(), 'Tên hồ sơ').fill(`${DAU} hồ sơ mẫu`);
  await nut(page, 'Lưu cả bộ mẫu').click();
  await expect(page.getByRole('status').filter({ hasText: 'Đã lưu bộ mẫu' })).toBeVisible();
  await page.reload();
  await expect(mau).toHaveCount(so + 1);
  await kiemDienThoai(page, info, 'cai-dat-ban-giao');
  await page.context().close();
});
