/**
 * Công nợ (S7d) trên API thật + dữ liệu giả: lập phí, hóa đơn tháng, thu nhanh, giảm trừ, bậc thang,
 * và hiển thị theo vai trò. Số liệu kiểm bằng API sau mỗi thao tác trên giao diện.
 */
import { MA_TRAN_MAC_DINH, type MaVaiTro } from '@dnl/domain';
import { expect, test, type Locator } from '@playwright/test';
import { Api, dangNhap, dangNhapBang, hop, nut, o, UNG_VIEN, type Vai } from './ho-tro';

interface CN {
  id: string;
  khach_hang_id: string;
  con_lai: number;
  da_thu: number;
  giam_tru: number;
  luu_tru: boolean;
  trang_thai: string;
}
/** Nút “Đóng” của chính form (nút ✕ của hộp thoại cũng có tên “Đóng”). */
const dongHop = (h: Locator) => h.getByRole('button', { name: 'Đóng', exact: true }).last();

async function dongNo(api: Api): Promise<CN[]> {
  return (await api.tatCa('/v1/receivables?con_no=true&limit=200')) as unknown as CN[];
}

test('Admin: lập phí xem trước rồi lập thật, chạy lại không thêm dòng', async ({ page }) => {
  await dangNhap(page);
  await page.goto('/receivables');
  await expect(page.getByRole('heading', { level: 1, name: 'Công nợ' })).toBeVisible();
  await expect(page.getByLabel('Tổng của bộ lọc')).toBeVisible();

  await nut(page, 'Lập phí tháng').click();
  const h = hop(page, 'Lập phí tháng');
  await nut(h, 'Xem trước').click();
  await expect(h.getByRole('status').first()).toContainText('Xem trước:');
  const lapThat = h.getByRole('button', { name: /^Lập thật/ });
  if (await lapThat.isEnabled().catch(() => false)) {
    await lapThat.click();
    await expect(h.getByRole('status').first()).toContainText('Đã lập:');
  }
  await dongHop(h).click();

  await nut(page, 'Lập phí tháng').click();
  await nut(hop(page, 'Lập phí tháng'), 'Xem trước').click();
  await expect(hop(page, 'Lập phí tháng').getByRole('status').first()).toContainText('0 dòng');
});

test('Admin: thu nhanh một phần rồi hết, và giảm trừ', async ({ page, playwright }) => {
  const api = await Api.dangNhap(playwright, 'admin');
  const rows = await dongNo(api);
  const theoKhach = new Map<string, CN[]>();
  for (const r of rows)
    theoKhach.set(r.khach_hang_id, [...(theoKhach.get(r.khach_hang_id) ?? []), r]);
  const [khachThu, dongThu] = [...theoKhach.entries()].find(([, v]) =>
    v.some((r) => r.con_lai > 1000),
  )!;
  const khachGiam = [...theoKhach.keys()].find((k) => k !== khachThu)!;
  const dongGiam = theoKhach.get(khachGiam)![0]!;

  await dangNhap(page);
  // Thu một phần 1.000 đ rồi thu hết phần còn lại.
  await page.goto(`/customers/${khachThu}?tab=cong-no`);
  await nut(page, 'Thu nhanh').click();
  let h = hop(page, 'Thu nhanh công nợ');
  await o(h, 'Số tiền (₫)').fill('1000');
  await nut(h, 'Ghi phiếu thu').click();
  await expect(h).toBeHidden();
  const tong = (xs: CN[]) => xs.reduce((t, r) => t + r.con_lai, 0);
  const sau1 = (await dongNo(api)).filter((r) => r.khach_hang_id === khachThu);
  expect(tong(sau1)).toBe(tong(dongThu) - 1000);

  await nut(page, 'Thu nhanh').click();
  h = hop(page, 'Thu nhanh công nợ');
  await nut(h, 'Ghi phiếu thu').click();
  await expect(h).toBeHidden();
  expect((await dongNo(api)).filter((r) => r.khach_hang_id === khachThu)).toHaveLength(0);

  // Giảm trừ.
  await page.goto(`/receivables/${dongGiam.id}`);
  await nut(page, 'Giảm trừ').click();
  h = hop(page, 'Giảm trừ công nợ');
  await o(h, 'Tổng giảm trừ (₫)').fill('1000');
  await h.getByLabel('Lý do').fill('Khách được giảm theo thỏa thuận');
  await nut(h, 'Lưu giảm trừ').click();
  await expect(h).toBeHidden();
  const ct = await api.goi('GET', `/v1/receivables/${dongGiam.id}`);
  expect(ct.body.giam_tru).toBe(1000);
  await api.dong();
});

test('Admin: nhập hóa đơn tháng, không phát sinh, sửa', async ({ page, playwright }) => {
  const api = await Api.dangNhap(playwright, 'admin');
  const khach = (await api.tatCa('/v1/customers'))[0]!;
  await dangNhap(page);
  await page.goto(`/customers/${khach.id}?tab=dich-vu`);

  await nut(page, 'Nhập hóa đơn tháng').click();
  let h = hop(page, 'Nhập hóa đơn tháng');
  await h.getByLabel(/^Tháng( \*)?$/).fill('2019-05');
  await o(h, 'Số hóa đơn đầu ra').fill('7');
  await nut(h, 'Lưu và tính lại công nợ').click();
  await expect(h.getByRole('status')).toContainText('Đã lưu hóa đơn tháng 2019-05');
  await dongHop(h).click();
  // Tháng cũ nằm cuối bảng, sau nút "Xem thêm".
  await page.getByRole('button', { name: /^Xem thêm/ }).click();
  await expect(page.getByRole('table', { name: 'Hóa đơn phát sinh theo tháng' })).toContainText(
    '2019-05',
  );

  await nut(page, 'Không phát sinh').click();
  h = hop(page, 'Tháng không phát sinh hóa đơn');
  await h.getByLabel(/^Tháng( \*)?$/).fill('2019-06');
  await nut(h, 'Lưu và tính lại công nợ').click();
  await expect(h.getByRole('status')).toContainText('Đã lưu hóa đơn tháng 2019-06');
  await dongHop(h).click();

  // Sửa bản 2019-05: chỉ trường đã đổi được gửi (API không báo xung đột).
  await page
    .getByRole('row', { name: /2019-05/ })
    .getByRole('button', { name: 'Sửa hóa đơn' })
    .click();
  h = hop(page, 'Sửa hóa đơn tháng 2019-05');
  await o(h, 'Số hóa đơn đầu ra').fill('9');
  await nut(h, 'Lưu và tính lại công nợ').click();
  await expect(h.getByRole('status')).toContainText('Đã lưu hóa đơn tháng 2019-05');
  const ds = await api.goi('GET', `/v1/monthly-invoices?khach_hang_id=${khach.id}&ky=2019-05`);
  expect(ds.body.rows[0].so_hd_dau_ra).toBe(9);

  // Trùng khách + tháng khi nhập mới → báo lỗi tiếng Việt.
  await dongHop(h).click();
  await nut(page, 'Nhập hóa đơn tháng').click();
  h = hop(page, 'Nhập hóa đơn tháng');
  await h.getByLabel(/^Tháng( \*)?$/).fill('2019-05');
  await nut(h, 'Lưu và tính lại công nợ').click();
  await expect(h.getByRole('alert')).toBeVisible();
  await api.dong();
});

test('Admin: bậc thang xem, kiểm lỗi nhập, lưu lại', async ({ page }) => {
  await dangNhap(page);
  await page.goto('/fee-tiers');
  await expect(page.getByRole('heading', { level: 1, name: 'Bậc thang phí' })).toBeVisible();
  await expect(nut(page, 'Lưu bậc thang')).toBeVisible();
  await nut(page, 'Thêm bậc').click();
  await expect(page.getByRole('alert').filter({ hasText: 'mức phí' })).toBeVisible(); // bậc trống chưa hợp lệ
  await expect(nut(page, 'Lưu bậc thang')).toBeDisabled();
});

const VAI: Vai[] = ['NV', 'TN', 'QL', 'AD'];
for (const vai of VAI) {
  test(`công nợ theo quyền của ${vai}`, async ({ page, playwright }) => {
    const q = (m: string) => (MA_TRAN_MAC_DINH[vai as MaVaiTro] as Set<string>).has(m);
    const ten = UNG_VIEN[vai][0]!;
    await dangNhapBang(page, ten);
    const menu = page.getByRole('navigation', { name: 'Menu chính' });
    await expect(menu.getByRole('link', { name: 'Công nợ' })).toHaveCount(q('CN_XEM') ? 1 : 0);
    if (!q('CN_XEM')) return;
    await page.goto('/receivables');
    await expect(page.getByRole('heading', { level: 1, name: 'Công nợ' })).toBeVisible();
    await expect(nut(page, 'Lập phí tháng')).toHaveCount(q('CN_LAP') ? 1 : 0);
    const api = await Api.dangNhap(playwright, ten);
    const r = (await dongNo(api))[0];
    if (r) {
      await page.goto(`/receivables/${r.id}`);
      await expect(page.getByRole('heading', { level: 1, name: /^Công nợ / })).toBeVisible();
      await expect(nut(page, 'Giảm trừ')).toHaveCount(q('CN_GIAMTRU') ? 1 : 0);
      await expect(nut(page, 'Thu tiền')).toHaveCount(q('CN_THU') ? 1 : 0);
    }
    await api.dong();
  });
}
