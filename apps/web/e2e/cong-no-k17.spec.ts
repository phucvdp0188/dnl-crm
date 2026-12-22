/**
 * Công nợ và gia hạn K17 trên API thật + dữ liệu giả: tài khoản nhận tiền, QR, phiếu thu, lập nhiều
 * tháng, nhập nợ cũ, hóa đơn đầu ra, đối chiếu hàng loạt, email gia hạn (hộp thư giả, không gửi ra
 * ngoài). Kết quả kiểm lại bằng API. Số tài khoản là số giả.
 */
import { expect, test } from '@playwright/test';
import ExcelJS from 'exceljs';
import { Api, chon, dangNhap, dangNhapBang, hop, nut, o, the, UNG_VIEN, xuat } from './ho-tro';

interface CN {
  id: string;
  code: string;
  khach_hang_id: string;
  con_lai: number;
}
const dongNo = async (api: Api) =>
  (await api.tatCa('/v1/receivables?con_no=true&limit=200')) as unknown as CN[];

const ngayCach = (n: number) =>
  new Date(Date.now() + n * 86_400_000).toLocaleDateString('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
  });

test('tài khoản nhận tiền, đề nghị thanh toán có QR, phiếu thu', async ({ page, playwright }) => {
  const api = await Api.dangNhap(playwright, 'admin');
  const d = (await dongNo(api)).find((r) => r.con_lai > 10_000)!;
  await dangNhap(page);

  await page.goto('/settings/payment-account');
  await chon(page, 'Ngân hàng').selectOption({ index: 1 });
  await o(page, 'Số tài khoản').fill('0000123456789');
  await o(page, 'Chủ tài khoản').fill('CONG TY GIA LAP');
  await nut(page, 'Lưu tài khoản').click();
  await expect(page.getByText('Đã lưu tài khoản.')).toBeVisible();
  const tk = (await api.goi('GET', '/v1/settings/payment-account')).body;
  expect(tk).toMatchObject({ da_cai: true, so_tai_khoan: '0000123456789' });

  await page.goto(`/receivables/${d.id}`);
  await nut(page, 'Đề nghị thanh toán').click();
  const h = hop(page, 'Đề nghị thanh toán');
  await nut(h, 'Tạo mã QR').click();
  await expect(h.getByRole('img', { name: 'Mã QR chuyển khoản' })).toHaveAttribute(
    'src',
    /^data:image\/svg\+xml/,
  );
  await expect(h.getByRole('status')).toContainText('TT CONG NO');
  const pdf = page.waitForResponse((r) => r.url().endsWith(':payment-request-pdf'));
  await nut(h, 'Xem PDF đề nghị').click();
  expect((await pdf).status()).toBe(200);

  // Thu 1.000 đ rồi thấy phiếu ở tab Phiếu thu và trong file xuất.
  const thu = await api.goi('POST', '/v1/receivable-payments', {
    khach_hang_id: d.khach_hang_id,
    cong_no_ids: [d.id],
    so_tien: 1000,
    ghi_chu: 'PHIEU-K17',
  });
  expect(thu.status, JSON.stringify(thu.body)).toBeLessThan(300);
  await page.goto('/receipts');
  await o(page, 'Tìm phiếu, khách, ghi chú').fill('PHIEU-K17');
  await expect(page.getByLabel('Tổng của bộ lọc')).toContainText('1 phiếu');
  const bang = the(page, 'Danh sách phiếu thu');
  await expect(bang).toContainText(d.code);
  const tep = await xuat(page);
  expect(tep.sheets.get('Phiếu thu')).toHaveLength(3);
  await api.dong();
});

test('lập nhiều tháng và nhập nợ cũ: xem trước rồi ghi, nhập lại không nhân đôi', async ({
  page,
  playwright,
}) => {
  const api = await Api.dangNhap(playwright, 'admin');
  const khach = (await api.tatCa('/v1/customers'))[0]!;
  await dangNhap(page);
  await page.goto('/receivables');

  await nut(page, 'Lập nhiều tháng').click();
  let h = hop(page, 'Lập phí nhiều tháng');
  await h.getByLabel('Từ tháng lập phí').fill(ngayCach(-70).slice(0, 7));
  await nut(h, 'Xem trước').click();
  await expect(h.getByRole('status')).toContainText('Xem trước:');
  const lap = h.getByRole('button', { name: /^Lập thật/ });
  if (await lap.isEnabled()) {
    await lap.click();
    await expect(h.getByRole('status')).toContainText('Đã lập:');
  }
  await nut(h, 'Xem trước').click();
  await expect(h.getByRole('status')).toContainText('0 dòng');
  await h.getByRole('button', { name: 'Đóng' }).first().click();

  const bang = `Mã khách\tSố tiền\tKỳ\n${khach.code}\t7.654.321\t2023\nKHONG-CO\t1000\t2023\n`;
  await nut(page, 'Nhập nợ cũ').click();
  h = hop(page, 'Nhập nợ cũ');
  await h.getByLabel('Hoặc dán từ Excel').fill(bang);
  await nut(h, 'Xem trước').click();
  await expect(h.getByRole('status')).toContainText('1 dòng mới');
  await nut(h, 'Nhập 1 dòng').click();
  await expect(h.getByRole('status')).toContainText('Đã nhập 1 dòng nợ cũ');
  await nut(h, 'Xong').click();

  // Cùng dữ liệu từ file .xlsx: báo đã có, không nhập lại.
  const wb = new ExcelJS.Workbook();
  const s = wb.addWorksheet('No cu');
  s.addRow(['Mã khách', 'Số tiền', 'Kỳ']);
  s.addRow([khach.code, 7654321, '2023']);
  await nut(page, 'Nhập nợ cũ').click();
  h = hop(page, 'Nhập nợ cũ');
  await h.getByLabel('File Excel hoặc CSV').setInputFiles({
    name: 'no-cu.xlsx',
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    buffer: Buffer.from(await wb.xlsx.writeBuffer()),
  });
  await nut(h, 'Xem trước').click();
  await expect(h.getByRole('status')).toContainText('0 dòng mới');
  await expect(h.getByRole('button', { name: 'Nhập 0 dòng' })).toBeDisabled();
  await api.dong();
});

test('hóa đơn đầu ra: ghi số, bỏ số, nhập bảng kê', async ({ page, playwright }) => {
  const api = await Api.dangNhap(playwright, 'admin');
  const ds = async (q: string) =>
    (await api.goi('GET', `/v1/output-invoices?${q}`)).body.rows as {
      id: string;
      code: string;
      khach_hang_id: string;
      tong_tien: number;
      so_hd: string | null;
    }[];
  // Khoản công nợ chưa xuất của khách có MST, để bảng kê ghép được.
  let muc: Awaited<ReturnType<typeof ds>>[number] | undefined;
  let mst = '';
  for (const m of await ds('tt=chua&loai=CN')) {
    const k = (await api.goi('GET', `/v1/customers/${m.khach_hang_id}`)).body;
    if (k.khach_hang.mst) {
      muc = m;
      mst = k.khach_hang.mst;
      break;
    }
  }
  expect(muc).toBeDefined();
  await dangNhap(page);
  await page.goto('/output-invoices');
  await o(page, 'Tìm khách, mã, số hóa đơn').fill(muc!.code);
  await expect(page.getByLabel('Tổng của bộ lọc')).toContainText('1 mục');
  await page.getByRole('checkbox', { name: `Chọn ${muc!.code}` }).check();
  await nut(page, 'Ghi số hóa đơn (1)').click();
  let h = hop(page, 'Ghi số hóa đơn');
  await o(h, 'Số hóa đơn').fill('K17-001');
  await nut(h, 'Ghi cho 1 mục').click();
  await expect(h.getByRole('status')).toContainText('Đã ghi 1 mục');
  await nut(h, 'Xong').click();
  expect((await ds(`tt=da&q=${muc!.code}`))[0]?.so_hd).toBe('K17-001');

  await nut(page, 'Đã xuất').click();
  await expect(page.getByLabel('Tổng của bộ lọc')).toContainText('1 mục');
  await page.getByRole('checkbox', { name: `Chọn ${muc!.code}` }).check();
  await nut(page, 'Bỏ số hóa đơn').click();
  h = hop(page, 'Bỏ số hóa đơn');
  await nut(h, 'Bỏ số của 1 mục').click();
  await nut(h, 'Xong').click();
  expect(await ds(`tt=da&q=${muc!.code}`)).toHaveLength(0);

  await nut(page, 'Nhập bảng kê').click();
  h = hop(page, 'Nhập bảng kê hóa đơn đã xuất');
  await h
    .getByLabel('Hoặc dán từ Excel')
    .fill(
      `Số hóa đơn\tNgày lập\tMST người mua\tTổng tiền\n99017\t${ngayCach(0)}\t${mst}\t${muc!.tong_tien}\n`,
    );
  await nut(h, 'Xem trước').click();
  await expect(h.getByRole('status')).toContainText('1 khớp');
  await nut(h, 'Ghi 1 hóa đơn khớp').click();
  await expect(h.getByRole('status')).toContainText('Đã ghi 1 hóa đơn');
  expect((await ds('tt=da&q=99017')).length).toBeGreaterThan(0);
  await api.dong();
});

test('đối chiếu hàng loạt và email gia hạn (hộp thư giả)', async ({ page, playwright }) => {
  const api = await Api.dangNhap(playwright, 'admin');
  const truoc = (await api.tatCa('/v1/reconciliations?trang_thai=nhap')).length;
  await dangNhap(page);
  await page.goto('/reconciliations');
  await nut(page, 'Lập hàng loạt').click();
  let h = hop(page, 'Lập đối chiếu hàng loạt');
  const o1 = h.getByRole('checkbox');
  await o1.nth(0).check();
  await o1.nth(1).check();
  await nut(h, 'Lập 2 biên bản nháp').click();
  await expect(h.getByRole('status')).toContainText('Đã lập 2 biên bản nháp');
  expect((await api.tatCa('/v1/reconciliations?trang_thai=nhap')).length).toBe(truoc + 2);

  const khach = (await api.tatCa('/v1/customers'))[0]!;
  const serial = `K17${Date.now()}`;
  const cks = await api.goi('POST', '/v1/digital-signatures', {
    khach_hang_id: khach.id,
    nha_cung_cap: 'VNPT',
    so_serial: serial,
    goi_nam: 'nam_1',
    den_ngay: ngayCach(10),
  });
  expect(cks.status, JSON.stringify(cks.body)).toBe(201);
  await page.goto('/renewals');
  await page.getByRole('searchbox', { name: 'Tìm' }).fill(serial);
  await expect(page.getByText('1 mục.', { exact: true })).toBeVisible();
  await page.getByRole('checkbox', { name: `Chọn ${cks.body.code}` }).check();
  await nut(page, 'Gửi email (1)').click();
  h = hop(page, 'Gửi email nhắc gia hạn');
  await nut(h, 'Gửi email cho 1 mục').click();
  // Khách giả có thể không có email: kết quả từng dòng vẫn phải hiện.
  await expect(h.getByRole('status')).toContainText(/Đã xếp [01] thư/);
  await expect(h.getByRole('table')).toContainText(/Đã xếp hàng gửi|Không gửi|Lỗi/);
  await api.dong();
});

test('Nhân viên không thấy các nút ghi công nợ và cấu hình tài khoản', async ({ page }) => {
  await dangNhapBang(page, UNG_VIEN.NV[0]!);
  await page.goto('/settings/payment-account');
  await expect(page.getByRole('alert').first()).toContainText('không có quyền');
  await page.goto('/receivables');
  await expect(page.getByRole('heading', { level: 1, name: 'Công nợ' })).toBeVisible();
  await expect(nut(page, 'Lập nhiều tháng')).toHaveCount(0);
  await expect(nut(page, 'Nhập nợ cũ')).toHaveCount(0);
  await page.goto('/output-invoices');
  await expect(nut(page, 'Nhập bảng kê')).toHaveCount(0);
});
