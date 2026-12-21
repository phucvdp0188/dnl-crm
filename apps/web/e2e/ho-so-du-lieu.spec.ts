/** S49 (K09): màn Hồ sơ & dữ liệu trên API thật, dữ liệu giả. */
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page, type TestInfo } from '@playwright/test';
import {
  Api,
  dangNhap,
  dangNhapBang,
  hop,
  nut,
  o,
  the,
  xuat,
  chon,
  sqlE2e,
  UNG_VIEN,
  type Dong,
} from './ho-tro';

async function kiemDienThoai(page: Page, info: TestInfo, ten: string) {
  const goc = page.viewportSize()!;
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByText('Đang tải…')).toHaveCount(0);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
    `tràn ngang: ${ten}`,
  ).toBeLessThanOrEqual(390);
  await page.screenshot({ path: info.outputPath(`${ten}.png`), fullPage: true });
  const kq = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  expect(
    kq.violations
      .filter((v) => v.impact === 'serious' || v.impact === 'critical')
      .map((v) => `${v.id}: ${v.nodes[0]?.target.join(' ')}`),
    `a11y ${ten}`,
  ).toEqual([]);
  await page.setViewportSize(goc);
}

const heading = (page: Page) => page.getByRole('heading', { level: 1, name: 'Hồ sơ & dữ liệu' });
const ky = () => `${2030 + Math.floor(Math.random() * 60)}`;

test('nợ thuế: thêm, sửa, nhập CSV có dòng trùng và dòng lỗi, xuất, cột trong danh sách khách', async ({
  page,
  playwright,
}, info) => {
  const admin = await Api.dangNhap(playwright, 'admin');
  const khach = (await admin.tatCa('/v1/customers'))[0]!;
  await admin.dong();
  const kyMoi = ky();
  await dangNhap(page);
  await page.getByRole('link', { name: 'Hồ sơ & dữ liệu' }).first().click();
  await expect(heading(page)).toBeVisible();
  await page.getByRole('link', { name: 'Nợ thuế', exact: true }).click();

  // Thêm
  await nut(page, 'Thêm nợ thuế').click();
  const them = hop(page, 'Thêm nợ thuế');
  await them.getByRole('searchbox', { name: 'Tìm khách hàng' }).fill(khach.code);
  await expect(chon(them, 'Khách hàng').locator(`option[value="${khach.id}"]`)).toHaveCount(1);
  await chon(them, 'Khách hàng').selectOption(khach.id);
  await chon(them, 'Loại thuế').selectOption('tndn');
  await o(them, 'Kỳ').fill(kyMoi);
  await o(them, 'Số phải nộp (₫)').fill('12.000.000');
  await o(them, 'Số đã nộp (₫)').fill('2000000');
  await nut(them, 'Lưu nợ thuế').click();
  await expect(them).toHaveCount(0);

  const bang = the(page, 'Nợ thuế');
  await o(page, 'Kỳ').fill(kyMoi);
  const dong = bang.getByRole('row').filter({ hasText: khach.code });
  await expect(dong).toHaveCount(1);
  await expect(dong).toContainText('10.000.000');

  // Lọc "đã nộp đủ" không còn thấy dòng này
  // Sửa: nộp thêm cho đủ
  await dong.getByRole('button', { name: 'Sửa' }).click();
  const sua = hop(page, `Sửa nợ thuế ${kyMoi}`);
  await o(sua, 'Số đã nộp (₫)').fill('12000000');
  await nut(sua, 'Lưu thay đổi').click();
  await expect(sua).toHaveCount(0);
  await expect(dong).toContainText('Đã nộp đủ');

  // Nhập CSV: một dòng mới, một dòng trùng (khách + loại + kỳ vừa tạo), một mã khách không có
  const kyKhac = `${Number(kyMoi) + 100}`;
  const csv = [
    'ma_khach,loai_thue,ky,so_phai_nop,so_da_nop',
    `${khach.code},gtgt,${kyKhac},5000000,0`,
    `${khach.code},tndn,${kyMoi},1000,0`,
    'KHONGCO999,gtgt,2031,1000,0',
  ].join('\n');
  await nut(page, 'Nhập CSV').click();
  const nhap = hop(page, 'Nhập nợ thuế từ CSV');
  await nhap.getByLabel('File CSV (UTF-8)').setInputFiles({
    name: 'no-thue.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from(csv, 'utf8'),
  });
  await expect(nhap).toContainText('3 dòng: 2 hợp lệ, 1 có lỗi');
  await expect(nhap).toContainText('KHONGCO999');
  await nut(nhap, 'Nhập 2 dòng').click();
  await expect(nhap).toContainText('Đã nhập 1 dòng, 1 dòng trùng bỏ qua, 1 dòng lỗi');
  await nhap.getByRole('button', { name: 'Đóng', exact: true }).last().click();

  // Xuất đúng bộ lọc kỳ
  await o(page, 'Kỳ').fill(kyMoi);
  await expect(bang.getByRole('row').filter({ hasText: khach.code })).toHaveCount(1);
  const { sheets } = await xuat(page);
  const s = sheets.get('Nợ thuế')!;
  expect(s[0]).toContain('Còn nợ');
  expect(s.slice(1).map((r) => r[3])).toEqual([kyMoi]);

  await kiemDienThoai(page, info, 'no-thue');

  // Cột nợ trong danh sách khách
  await page.getByRole('link', { name: 'Khách hàng', exact: true }).first().click();
  // Khoản nợ thuế 5.000.000 vừa nhập hiện dưới công nợ của khách.
  await page.getByRole('searchbox', { name: 'Tìm', exact: true }).fill(khach.code);
  await expect(page.getByRole('row').filter({ hasText: khach.code }).first()).toContainText('Thuế');
});

test('nợ BHXH, gói hóa đơn, cơ quan quản lý: thêm và xuất; a11y khổ điện thoại', async ({
  page,
  playwright,
}, info) => {
  const admin = await Api.dangNhap(playwright, 'admin');
  const khach = (await admin.tatCa('/v1/customers'))[0]!;
  await admin.dong();
  await dangNhap(page);
  await page.goto('/records?tab=bao-hiem');
  await expect(heading(page)).toBeVisible();
  await nut(page, 'Thêm nợ BHXH, KPCĐ').click();
  const bh = hop(page, 'Thêm nợ BHXH, KPCĐ');
  await bh.getByRole('searchbox', { name: 'Tìm khách hàng' }).fill(khach.code);
  await expect(chon(bh, 'Khách hàng').locator(`option[value="${khach.id}"]`)).toHaveCount(1);
  await chon(bh, 'Khách hàng').selectOption(khach.id);
  await o(bh, 'Kỳ').fill('2019-05');
  await chon(bh, 'Khoản').selectOption('kinh_phi_cong_doan');
  await o(bh, 'Số phải nộp (₫)').fill('300000');
  await nut(bh, 'Lưu nợ BHXH').click();
  await expect(bh).toHaveCount(0);
  await expect(the(page, 'Nợ BHXH và KPCĐ')).toContainText('Kinh phí công đoàn');
  await kiemDienThoai(page, info, 'no-bhxh');

  await page.goto('/records?tab=goi-hddt');
  await nut(page, 'Thêm gói hóa đơn').click();
  const g = hop(page, 'Thêm gói hóa đơn điện tử');
  await g.getByRole('searchbox', { name: 'Tìm khách hàng' }).fill(khach.code);
  await expect(chon(g, 'Khách hàng').locator(`option[value="${khach.id}"]`)).toHaveCount(1);
  await chon(g, 'Khách hàng').selectOption(khach.id);
  await o(g, 'Nhà cung cấp').fill('NCC e2e');
  await o(g, 'Số hóa đơn trong gói').fill('40');
  await g.getByLabel('Ngày mua').fill('2026-01-10');
  await nut(g, 'Lưu gói').click();
  await expect(g).toHaveCount(0);
  const hang = the(page, 'Gói hóa đơn điện tử').getByRole('row').filter({ hasText: 'NCC e2e' });
  await expect(hang.first()).toContainText('Dưới 50 số');
  const { sheets } = await xuat(page);
  expect([...sheets.values()][0]!.some((r) => r.includes('NCC e2e'))).toBe(true);
  await kiemDienThoai(page, info, 'goi-hddt');

  await page.goto('/records?tab=co-quan');
  await the(page, 'Cơ quan quản lý của khách')
    .getByRole('searchbox', { name: 'Tìm khách hàng' })
    .fill(khach.code);
  await chon(page, 'Khách hàng').selectOption(khach.id);
  await nut(page, 'Thêm cơ quan').click();
  const cq = hop(page, 'Thêm cơ quan quản lý');
  await o(cq, 'Tên cơ quan').fill('Chi cục Thuế e2e');
  await o(cq, 'Cú pháp nộp tiền').fill('MST NOP THUE');
  await nut(cq, 'Lưu').click();
  await expect(cq).toHaveCount(0);
  await expect(page.getByRole('row').filter({ hasText: 'Chi cục Thuế e2e' })).toContainText(
    'MST NOP THUE',
  );
  await kiemDienThoai(page, info, 'co-quan');
});

test('hóa đơn tháng: danh sách khách chưa nhập và đánh dấu không phát sinh hàng loạt', async ({
  page,
  playwright,
}, info) => {
  const admin = await Api.dangNhap(playwright, 'admin');
  // Dữ liệu giả chưa có dịch vụ tính phí bậc thang: tạm đổi cách tính của một mã dịch vụ khách đang dùng.
  const dung = (await admin.tatCa('/v1/customers')).find(
    (k) => k.trang_thai === 'dang_hop_tac' && (k as Dong & { dich_vu?: string[] }).dich_vu?.length,
  ) as (Dong & { dich_vu: string[] }) | undefined;
  expect(dung, 'cần khách đang hợp tác có dịch vụ').toBeTruthy();
  const ma = dung!.dich_vu[0]!;
  await sqlE2e(
    'create table public.e2e_cach_cu as select id, cach_tinh_phi from sales.dich_vu where ma_dv = $1',
    [ma],
  );
  try {
    await sqlE2e("update sales.dich_vu set cach_tinh_phi = 'bac_thang' where ma_dv = $1", [ma]);
    let thang = '';
    let thieu: { khach_hang_id: string; khach_hang_code: string }[] = [];
    for (let i = 1; i <= 24 && !thieu.length; i++) {
      const d = new Date(Date.UTC(2026, 11 - i, 1));
      thang = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
      thieu = (await admin.goi('GET', `/v1/monthly-invoices/missing?ky=${thang}`)).body.rows;
    }
    expect(thieu.length, 'cần khách thiếu hóa đơn tháng').toBeGreaterThan(0);
    await dangNhap(page);
    await page.goto('/records?tab=hoa-don');
    await expect(heading(page)).toBeVisible();
    await o(page, 'Tháng').fill(thang);
    const bang = the(page, 'Khách chưa nhập hóa đơn tháng');
    await expect(bang).toContainText(`khách chưa có số liệu hóa đơn tháng ${thang}`);
    const dau = thieu[0]!;
    await bang.getByRole('checkbox', { name: `Chọn ${dau.khach_hang_code}` }).check();
    await nut(page, 'Đánh dấu không phát sinh (1)').click();
    const xn = hop(page, 'Đánh dấu không phát sinh');
    await nut(xn, 'Ghi cho 1 khách').click();
    await expect(xn).toContainText(`Đã ghi “không phát sinh” tháng ${thang} cho 1 khách`);
    await xn.getByRole('button', { name: 'Đóng', exact: true }).last().click();
    const sau = (await admin.goi('GET', `/v1/monthly-invoices/missing?ky=${thang}`)).body
      .rows as typeof thieu;
    expect(sau.map((r) => r.khach_hang_id)).not.toContain(dau.khach_hang_id);
    await kiemDienThoai(page, info, 'hoa-don-thang');
  } finally {
    await sqlE2e(
      'update sales.dich_vu d set cach_tinh_phi = c.cach_tinh_phi from public.e2e_cach_cu c where c.id = d.id',
    );
    await sqlE2e('drop table public.e2e_cach_cu');
    await admin.dong();
  }
});

test('mảng Pháp lý không thấy menu Hồ sơ & dữ liệu', async ({ page, playwright }) => {
  let ten = '';
  for (const u of [...UNG_VIEN.QL, ...UNG_VIEN.TN, ...UNG_VIEN.NV]) {
    const a = await Api.dangNhap(playwright, u);
    const mang = (a.me as { mang?: string }).mang;
    await a.dong();
    if (mang === 'phap_ly') {
      ten = u;
      break;
    }
  }
  test.skip(!ten, 'dữ liệu giả không có tài khoản mảng Pháp lý');
  await dangNhapBang(page, ten);
  await expect(page.getByRole('link', { name: 'Hồ sơ & dữ liệu' })).toHaveCount(0);
  await page.goto('/records');
  await expect(page.getByText('thuộc mảng Kế toán')).toBeVisible();
});
