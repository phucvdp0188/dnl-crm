/** S101: việc tự động (công tắc job), chọn nhà cung cấp trên báo giá, cảnh báo văn bản, hai nút xóa. */
import { expect, test } from '@playwright/test';
import {
  Api,
  chon,
  dangNhap,
  dangNhapBang,
  DICH_VU,
  hop,
  khop,
  kiemDienThoai,
  nut,
  o,
  taoHopDongNhap,
  the,
  UNG_VIEN,
} from './ho-tro';

const DAU = `s101-${Date.now() % 1_000_000}`;

test('việc tự động: bật phải xác nhận, tắt thì không; nhân viên không có quyền', async ({
  page,
  playwright,
  browser,
}, info) => {
  const api = await Api.dangNhap(playwright, 'admin');
  const lapPhi = async () => (await api.goi('GET', '/v1/settings/jobs')).body.lap_phi as boolean;

  await dangNhap(page);
  await page.goto('/settings/jobs');
  const o1 = page.getByRole('checkbox', { name: 'Lập phí tháng' });
  await expect(o1).not.toBeChecked();
  const hoi = hop(page, 'Xác nhận bật');

  await o1.click();
  await expect(hoi).toContainText('tạo công nợ cho khách');
  await nut(hoi, 'Thôi').click();
  await expect(hoi).toBeHidden();
  await expect(o1).not.toBeChecked();
  expect(await lapPhi()).toBe(false);

  await o1.click();
  await nut(hoi, 'Xác nhận bật').click();
  await expect(o1).toBeChecked();
  expect(await lapPhi()).toBe(true);

  await o1.click();
  await expect(o1).not.toBeChecked();
  await expect(hoi).toBeHidden();
  expect(await lapPhi()).toBe(false);

  const gui = the(page, 'Việc tự động có gửi cho khách');
  await expect(gui.getByRole('link', { name: 'Nhắc nợ' })).toBeVisible();
  await expect(gui.getByText(/Đang (bật|tắt)/)).toHaveCount(4);
  await kiemDienThoai(page, info, 'viec-tu-dong');

  // Hộp xác nhận lồng trong hộp cấu hình: "Thôi" không đóng luôn hộp cấu hình.
  const cu = (await api.goi('GET', '/v1/settings/dunning')).body;
  expect(cu.bat).toBe(false);
  await page.goto('/dunning');
  await nut(page, 'Nhắc tự động').click();
  const cauHinh = hop(page, 'Cấu hình nhắc nợ tự động');
  await cauHinh.getByRole('checkbox', { name: 'Bật nhắc nợ tự động' }).check();
  await nut(cauHinh, 'Lưu cấu hình').click();
  await nut(hoi, 'Thôi').click();
  await expect(cauHinh).toBeVisible();
  expect((await api.goi('GET', '/v1/settings/dunning')).body.bat).toBe(false);
  await nut(cauHinh, 'Lưu cấu hình').click();
  await nut(hoi, 'Xác nhận bật').click();
  await expect(cauHinh).toBeHidden();
  expect((await api.goi('GET', '/v1/settings/dunning')).body.bat).toBe(true);
  // Trả lại vì database dùng chung.
  await api.goi('PUT', '/v1/settings/dunning', cu);
  expect((await api.goi('GET', '/v1/settings/dunning')).body.bat).toBe(false);
  await api.dong();

  const ctx = await browser.newContext();
  const nv = await ctx.newPage();
  await dangNhapBang(nv, UNG_VIEN.NV[0]!);
  await nv.goto('/settings/jobs');
  await expect(nv.getByText('Bạn không có quyền cấu hình việc tự động.')).toBeVisible();
  await ctx.close();
});

test('báo giá: chọn nhà cung cấp cho dòng giới thiệu', async ({ page, playwright }) => {
  const api = await Api.dangNhap(playwright, 'admin');
  const dt = await api.goi('POST', '/v1/partners', { ten_dt: `${DAU} đối tác giả` });
  expect(dt.status, JSON.stringify(dt.body)).toBe(201);
  const ma = dt.body.code as string;

  await dangNhap(page);
  await page.goto('/quotes');
  await page.getByRole('link', { name: 'Soạn báo giá' }).click();
  await o(page, 'Tên khách trên báo giá').fill(`${DAU} khách giả`);
  await chon(page, 'Dịch vụ').selectOption(DICH_VU);
  await expect(o(page, 'Đơn giá (₫)')).not.toHaveValue('0');
  await expect(chon(page, 'Nhà cung cấp')).toHaveCount(0);
  await chon(page, 'Cách bán').selectOption('gioi_thieu_ncc_thu');
  await chon(page, 'Nhà cung cấp').selectOption(ma);
  await nut(page, 'Lưu báo giá').click();
  await expect(page).toHaveURL(/\/quotes\/[0-9a-f-]{36}$/);
  const bg = await api.goi('GET', `/v1${new URL(page.url()).pathname}`);
  expect(bg.body.dong[0].doi_tac_code).toBe(ma);
  await api.dong();
});

test('văn bản còn thiếu khối: cảnh báo khi lập và khi sửa', async ({ page, playwright }) => {
  const api = await Api.dangNhap(playwright, 'admin');
  const ten = `${DAU} mẫu thiếu khối`;
  const mau = await api.goi('POST', '/v1/document-templates', {
    ten_mau: ten,
    loai_vb: 'hop_dong',
    noi_dung: 'Hợp đồng giả\n[DOI_SOAT]',
    mac_dinh: false,
  });
  expect(mau.status, JSON.stringify(mau.body)).toBe(201);
  const khach = (await api.tatCa('/v1/customers'))[0]!;
  const { hd } = await taoHopDongNhap(api, khach.id);

  await dangNhap(page);
  await page.goto(`/contracts/${hd.id}?tab=van-ban`);
  await nut(page, 'Lập văn bản từ mẫu').click();
  const lap = hop(page, 'Lập văn bản từ mẫu');
  await chon(lap, 'Mẫu').selectOption(mau.body.id);
  await nut(lap, 'Lập văn bản').click();
  await expect(lap.getByRole('alert')).toContainText('DOI_SOAT');
  await nut(lap, 'Đóng').last().click();
  await expect(lap).toBeHidden();

  await nut(page.getByRole('table', { name: 'Văn bản của hợp đồng' }), 'Sửa').click();
  await expect(hop(page, 'Sửa văn bản').getByRole('alert')).toContainText('DOI_SOAT');

  await api.goi(
    'DELETE',
    `/v1/document-templates/${mau.body.id}`,
    undefined,
    khop(mau.body.version),
  );
  await api.dong();
});

test('xóa cơ quan quản lý và hóa đơn tháng nhập sai', async ({ page, playwright }) => {
  const api = await Api.dangNhap(playwright, 'admin');
  const khach = (await api.tatCa('/v1/customers'))[0]!;
  const tenCq = `${DAU} cơ quan giả`;
  const cq = await api.goi('POST', `/v1/customers/${khach.id}/agencies`, { ten_co_quan: tenCq });
  expect(cq.status, JSON.stringify(cq.body)).toBe(201);
  const ky = `${2040 + Math.floor(Math.random() * 40)}-03`;
  const hdt = await api.goi('POST', '/v1/monthly-invoices', {
    khach_hang_id: khach.id,
    ky,
    so_hd_dau_vao: 3,
    so_hd_dau_ra: 4,
  });
  expect(hdt.status, JSON.stringify(hdt.body)).toBe(201);

  await dangNhap(page);
  await page.goto('/records?tab=co-quan');
  await page.getByRole('searchbox', { name: 'Tìm khách hàng' }).fill(khach.code);
  await expect(chon(page, 'Khách hàng').locator(`option[value="${khach.id}"]`)).toHaveCount(1);
  await chon(page, 'Khách hàng').selectOption(khach.id);
  const dong = page.getByRole('row').filter({ hasText: tenCq });
  await nut(dong, 'Xóa').click();
  await nut(hop(page, 'Xóa cơ quan quản lý'), 'Xóa cơ quan').click();
  await expect(dong).toHaveCount(0);

  await page.goto(`/customers/${khach.id}?tab=dich-vu`);
  const bang = the(page, 'Hóa đơn phát sinh theo tháng');
  const dongHd = bang.getByRole('row').filter({ hasText: ky });
  await nut(dongHd, 'Xóa hóa đơn').click();
  const x = hop(page, `Xóa hóa đơn tháng ${ky}`);
  await nut(x, 'Xóa và tính lại công nợ').click();
  await expect(x.getByRole('status')).toContainText(`Đã xóa hóa đơn tháng ${ky}`);
  await nut(x, 'Đóng').last().click();
  await expect(dongHd).toHaveCount(0);
  await api.dong();
});
