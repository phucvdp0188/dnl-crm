/**
 * K04 (S38): công việc và dự án trên web. Đầu mục x/y trên danh sách và Kanban, đổi trạng thái tuân quy
 * tắc máy chủ, việc từ mẫu kèm phiếu, tệp, trao đổi, hạn cam kết, dòng thời gian, chuyển giao, điện
 * thoại. Cần S3 giả của `pnpm db:up`.
 */
import { expect, test, type Page } from '@playwright/test';
import {
  Api,
  chon,
  dangNhap,
  dangNhapBang,
  hop,
  LOAI_DU_AN,
  locNhanh,
  nut,
  o,
  TAI_KHOAN,
  the,
} from './ho-tro';

const h1 = (page: Page) => page.getByRole('heading', { level: 1 });
const cot = (page: Page, ten: string) => page.getByRole('region', { name: `Cột ${ten}` });
const PDF = {
  name: 'Biên nhận e2e.pdf',
  mimeType: 'application/pdf',
  buffer: Buffer.from('%PDF-1.4 du lieu gia: k04'),
};

async function khachDau(admin: Api) {
  return (await admin.tatCa('/v1/customers'))[0]!;
}

/** Bấm tên file: nội dung tải về đúng file đã chọn. */
async function moFile(page: Page, ten: string) {
  const [popup, cap] = await Promise.all([
    page.waitForEvent('popup'),
    page.waitForResponse((r) => r.url().endsWith('/download-url')),
    nut(page, ten).first().click(),
  ]);
  const { url } = (await cap.json()) as { url: string };
  expect(await (await page.request.get(url)).body()).toEqual(PDF.buffer);
  await popup.close().catch(() => {});
}

test('đầu mục 0/2 → 2/2 trên danh sách và Kanban; đổi trạng thái theo quy tắc', async ({
  page,
  playwright,
}) => {
  const admin = await Api.dangNhap(playwright, TAI_KHOAN.username);
  const khach = await khachDau(admin);
  const ten = `Việc đầu mục ${Date.now()}`;
  const tao = await admin.goi('POST', '/v1/tasks', {
    tieu_de: ten,
    khach_hang_id: khach.id,
    nguoi_thuc_hien: admin.me.id,
    checklist: ['Mục một', 'Mục hai'],
  });
  expect(tao.status, JSON.stringify(tao.body)).toBe(201);
  await admin.dong();
  await dangNhap(page);

  const timViec = async (duong: string) => {
    await page.goto(duong);
    // Ô tìm gửi trễ: chờ kết quả lọc về rồi mới thao tác, kẻo bảng nạp lại giữa chừng.
    await Promise.all([
      page.waitForResponse((r) => r.url().includes('/v1/tasks?') && r.url().includes('q=')),
      page.getByRole('searchbox', { name: 'Tìm việc' }).fill(ten),
    ]);
  };
  const the_ = () => page.getByRole('listitem').filter({ hasText: ten });
  const kiem = async (xy: string) => {
    await timViec('/tasks');
    await expect(page.getByRole('row', { name: new RegExp(ten) })).toContainText(xy);
    await locNhanh(page, 'Kiểu xem', 'Kanban').click();
    await expect(the_()).toContainText(`Đầu mục ${xy}`);
  };
  const tick = async (muc: string) => {
    await page.goto(`/tasks/${tao.body.id}`);
    await page.getByRole('checkbox', { name: muc }).click();
    await expect(page.getByRole('checkbox', { name: muc })).toBeChecked();
  };

  await kiem('0/2');
  await tick('Mục một');
  await kiem('1/2');

  // Tick đầu mục đầu tiên thì máy chủ đã chuyển việc sang Đang làm. Còn đầu mục chưa xong thì không
  // cho hoàn thành, thẻ giữ nguyên cột.
  await chon(the_(), 'Trạng thái việc').selectOption('hoan_thanh');
  await expect(page.getByRole('alert').filter({ hasText: 'đầu mục' })).toBeVisible();
  await expect(cot(page, 'Đang làm').getByText(ten)).toBeVisible();

  await chon(the_(), 'Trạng thái việc').selectOption('cho_khach_bo_sung');
  await expect(cot(page, 'Chờ khách bổ sung').getByText(ten)).toBeVisible();
  await the_().dragTo(cot(page, 'Đang làm'));
  await expect(cot(page, 'Đang làm').getByText(ten)).toBeVisible();

  await tick('Mục hai');
  await kiem('2/2');
  await chon(the_(), 'Trạng thái việc').selectOption('hoan_thanh');
  // "Đang mở" ẩn việc đã xong; "Đã xong" hiện lại.
  await expect(the_()).toHaveCount(0);
  await locNhanh(page, 'Hiển thị', 'Đã xong').click();
  await expect(cot(page, 'Hoàn thành').getByText(ten)).toBeVisible();
});

test('việc từ mẫu kèm phiếu; tệp đính kèm và trao đổi', async ({ page, playwright }) => {
  const admin = await Api.dangNhap(playwright, TAI_KHOAN.username);
  const khach = await khachDau(admin);
  const tenMau = `Mẫu sự vụ ${Date.now()}`;
  const mau = await admin.goi('POST', '/v1/task-templates', {
    ten_viec: tenMau,
    chu_ky: 'su_vu',
    loai_bc: 'Báo cáo e2e',
    checklist: ['Nhận hồ sơ'],
  });
  expect(mau.status, JSON.stringify(mau.body)).toBe(201);
  await admin.dong();

  await dangNhap(page);
  await page.goto('/tasks');
  await nut(page, 'Thêm việc').click();
  const f = hop(page, 'Thêm việc');
  await chon(f, 'Mẫu việc sự vụ').selectOption({ label: tenMau });
  await expect(f.getByLabel('Loại phiếu báo cáo')).toHaveValue('Báo cáo e2e');
  await f.getByRole('searchbox', { name: 'Tìm khách hàng' }).fill(khach.code);
  await chon(f, 'Khách hàng').selectOption(khach.id);
  await nut(f, 'Tạo công việc').click();
  // Mẫu có phiếu nên ô kỳ bắt buộc: trình duyệt chặn gửi, hộp thoại giữ nguyên.
  await expect(chon(f, 'Loại kỳ')).toHaveJSProperty('validity.valueMissing', true);
  await chon(f, 'Loại kỳ').selectOption('quy');
  await chon(f, 'Quý').selectOption('2');
  await o(f, 'Năm của kỳ').fill('2033');
  await nut(f, 'Tạo công việc').click();
  await expect(h1(page)).toContainText(tenMau);
  await expect(page.getByRole('link', { name: /Báo cáo e2e 2033-Q2/ })).toBeVisible();
  await expect(page.getByRole('checkbox', { name: 'Nhận hồ sơ' })).toBeVisible();

  await nut(page, 'Sửa').click();
  const sua = hop(page, 'Sửa công việc');
  await sua.getByLabel('Tải file cho “Link file đính kèm”').setInputFiles(PDF);
  await expect(sua.getByRole('button', { name: PDF.name })).toBeVisible();
  await nut(sua, 'Lưu công việc').click();
  await expect(sua).toBeHidden();
  await moFile(page, PDF.name);

  const traoDoi = the(page, 'Trao đổi');
  await traoDoi.getByLabel('Nội dung trao đổi').fill('Đã nhận bản gốc');
  await traoDoi.getByText(/^Nhắc tên/).click();
  await traoDoi.getByRole('checkbox').first().check();
  await traoDoi.getByLabel('Tải file cho “File trao đổi”').setInputFiles(PDF);
  await expect(traoDoi.getByRole('button', { name: PDF.name })).toBeVisible();
  await nut(traoDoi, 'Gửi trao đổi').click();
  const dong = traoDoi.getByRole('listitem').filter({ hasText: 'Đã nhận bản gốc' });
  await expect(dong).toContainText('Nhắc:');
  await expect(dong.getByRole('button', { name: PDF.name })).toBeVisible();
  await expect(traoDoi.getByLabel('Nội dung trao đổi')).toHaveValue('');
});

test('dự án: hạn cam kết, dòng thời gian, trao đổi, xuất; xem trên điện thoại', async ({
  page,
  playwright,
}, info) => {
  const admin = await Api.dangNhap(playwright, TAI_KHOAN.username);
  const khach = await khachDau(admin);
  await dangNhap(page);
  await page.goto('/projects');
  await nut(page, 'Tạo dự án').click();
  const f = hop(page, 'Tạo dự án');
  const ten = `Dự án K04 ${Date.now()}`;
  await f.getByRole('searchbox', { name: 'Tìm khách hàng' }).fill(khach.code);
  await chon(f, 'Khách hàng').selectOption(khach.id);
  await chon(f, 'Loại dự án').selectOption(LOAI_DU_AN);
  await o(f, 'Tên dự án').fill(ten);
  await f.getByLabel('Ngày nhận đủ hồ sơ').fill('2026-03-02');
  await o(f, 'Số cam kết').fill('5');
  await nut(f, 'Tạo dự án').click();
  await expect(h1(page)).toContainText(ten);
  const id = page.url().split('/').pop()!;

  // 5 ngày làm việc, tính cả thứ Hai 02/03/2026.
  const du = (await admin.goi('GET', `/v1/projects/${id}`)).body;
  expect(du.han_cam_ket).toBe('2026-03-06');
  const thongTin = the(page, 'Thông tin');
  await expect(thongTin).toContainText('06/03/2026');
  await expect(thongTin).toContainText('Trễ cam kết');

  // Mẫu dữ liệu giả: bước 3 trở đi đợi bước liền trước.
  const dtg = the(page, 'Dòng thời gian');
  await expect(dtg.getByRole('listitem').nth(2)).toContainText('Chờ bước 2');

  const traoDoi = the(page, 'Trao đổi');
  await traoDoi.getByLabel('Nội dung trao đổi').fill('Khách hẹn bổ sung');
  await nut(traoDoi, 'Gửi trao đổi').click();
  await expect(
    traoDoi.getByRole('listitem').filter({ hasText: 'Khách hẹn bổ sung' }),
  ).toBeVisible();

  await page.goto('/projects');
  await page.getByRole('searchbox', { name: 'Tìm dự án' }).fill(ten);
  await expect(page.getByRole('row', { name: new RegExp(ten) })).toContainText('06/03/2026');
  const [tep] = await Promise.all([page.waitForEvent('download'), nut(page, 'Xuất Excel').click()]);
  expect(tep.suggestedFilename()).toMatch(/^du-an-.*\.xlsx$/);

  await page.setViewportSize({ width: 390, height: 844 });
  const viec = (await admin.goi('GET', `/v1/tasks?du_an_id=${id}&limit=1`)).body.rows[0];
  for (const [anh, duong] of [
    ['du-an-ds', '/projects'],
    ['du-an', `/projects/${id}`],
    ['viec', `/tasks/${viec.id}`],
    ['viec-ds', '/tasks'],
    ['kanban', '/tasks?xem=kanban'],
  ] as const) {
    await page.goto(duong);
    await expect(h1(page)).toBeVisible();
    await expect(page.getByText('Đang tải…')).toHaveCount(0);
    const rong = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(rong, `${duong} tràn ngang`).toBeLessThanOrEqual(390);
    await page.screenshot({ path: info.outputPath(`${anh}.png`), fullPage: true });
  }
  await admin.dong();
});

test('chuyển giao việc: chỉ người có CV_GIAO', async ({ page, playwright }) => {
  const admin = await Api.dangNhap(playwright, TAI_KHOAN.username);
  const khach = await khachDau(admin);
  // nv015 không được spec nào khác dùng nên chuyển hết việc không ảnh hưởng.
  const nguon = await Api.dangNhap(playwright, 'nv015');
  const tao = await admin.goi('POST', '/v1/tasks', {
    tieu_de: `Việc chuyển giao ${Date.now()}`,
    khach_hang_id: khach.id,
    nguoi_thuc_hien: nguon.me.id,
  });
  expect(tao.status, JSON.stringify(tao.body)).toBe(201);

  await dangNhapBang(page, 'nv015');
  await page.goto('/tasks');
  await expect(nut(page, 'Thêm việc')).toBeVisible();
  await expect(nut(page, 'Chuyển giao')).toHaveCount(0);
  await nut(page, 'Đăng xuất').click();
  await expect(page).toHaveURL(/\/login/);

  await dangNhap(page);
  await page.goto('/tasks');
  await nut(page, 'Chuyển giao').click();
  const f = hop(page, 'Chuyển giao công việc');
  await chon(f, 'Từ nhân viên').selectOption(nguon.me.id);
  await chon(f, 'Sang nhân viên').selectOption(admin.me.id);
  await expect(nut(f, 'Chuyển giao')).toBeDisabled();
  await f.getByLabel(/Tôi đã kiểm tra/).check();
  await nut(f, 'Chuyển giao').click();
  await expect(f.getByRole('status')).toContainText(/Đã chuyển \d+ việc/);
  const sau = await admin.goi('GET', `/v1/tasks/${tao.body.id}`);
  expect(sau.body.nguoi_thuc_hien).toBe(admin.me.id);
  await nguon.dong();
  await admin.dong();
});
