/** S102 (K31): hướng dẫn trong app (menu 35), sức khỏe hệ thống và cảnh báo sao lưu (menu 36, 33). */
import { expect, test } from '@playwright/test';
import { Api, dangNhap, dangNhapBang, hop, kiemDienThoai, nut, o, sqlE2e, the } from './ho-tro';

test('Hướng dẫn: nút ? mở bài của màn đang xem; Admin sửa, ẩn, khôi phục, đăng tin', async ({
  page,
}, info) => {
  await dangNhap(page);

  const hoi = nut(page, 'Hướng dẫn màn này');
  for (const [duong, bai] of [
    ['/', 'Tổng quan'],
    ['/customers', 'Khách hàng'],
    ['/system-health', 'Sức khỏe hệ thống'],
    // Trang con không có bài riêng lấy bài của nhóm.
    ['/dunning', 'Công nợ'],
  ] as const) {
    await page.goto(duong);
    await hoi.click();
    await expect(hop(page, bai)).toBeVisible();
    await hop(page, bai).getByRole('button', { name: 'Đóng' }).click();
  }

  await page.goto('/help');
  const bai = page.locator('details').filter({
    has: page.locator('summary').getByText('Người liên hệ', { exact: true }),
  });
  await bai.locator('summary').click();
  await nut(bai, 'Sửa bài').click();
  const sua = hop(page, 'Sửa bài: Người liên hệ');
  await o(sua, 'Nội dung').fill('## Thử e2e\n- Bấm `Lưu` **ngay** <b>không phải HTML</b>');
  await nut(sua, 'Lưu bài').click();
  await expect(sua).toBeHidden();
  await expect(bai.getByRole('heading', { name: 'Thử e2e' })).toBeVisible();
  await expect(bai.getByText('<b>không phải HTML</b>')).toBeVisible();
  await expect(bai.getByText('Đã sửa', { exact: true })).toBeVisible();

  // Sửa lần hai (đã có version: gửi If-Match) rồi ẩn: nút ? coi như chưa có bài.
  await nut(bai, 'Sửa bài').click();
  await sua.getByRole('checkbox', { name: 'Ẩn bài này' }).check();
  await nut(sua, 'Lưu bài').click();
  await expect(sua).toBeHidden();
  await expect(bai.getByText('Đang ẩn', { exact: true })).toBeVisible();
  await page.goto('/contacts');
  await hoi.click();
  await expect(page.getByText('Chưa có hướng dẫn cho màn này.')).toBeVisible();

  await page.goto('/help');
  await bai.locator('summary').click();
  await nut(bai, 'Về bài mặc định').click();
  await nut(hop(page, 'Về bài mặc định'), 'Đồng ý').click();
  await expect(bai.getByText('Đã sửa', { exact: true })).toHaveCount(0);
  await expect(bai.getByRole('heading', { name: 'Thử e2e' })).toHaveCount(0);

  const tinMoi = the(page, 'Có gì mới');
  const noiDung = `Tin thử e2e ${Date.now()}`;
  await nut(tinMoi, 'Thêm tin').click();
  await o(hop(page, 'Thêm tin'), 'Nội dung tin').fill(noiDung);
  await nut(hop(page, 'Thêm tin'), 'Đăng tin').click();
  const tin = tinMoi.getByRole('listitem').filter({ hasText: noiDung });
  await expect(tin).toBeVisible();
  await nut(tin, 'Gỡ tin').click();
  await nut(hop(page, 'Gỡ tin'), 'Đồng ý').click();
  await expect(tin).toHaveCount(0);

  await kiemDienThoai(page, info, 'huong-dan');
});

test('Hướng dẫn và sức khỏe: nhân viên chỉ đọc bài của mình', async ({ page }) => {
  await dangNhapBang(page, 'nv007');
  await page.goto('/help');
  await expect(the(page, 'Bài hướng dẫn').locator('summary').first()).toBeVisible();
  await expect(page.locator('summary').getByText('Sức khỏe hệ thống')).toHaveCount(0);
  await expect(nut(page, 'Thêm bài')).toHaveCount(0);
  await expect(nut(page, 'Thêm tin')).toHaveCount(0);
  await expect(
    page.getByRole('navigation', { name: 'Menu chính' }).getByRole('link', {
      name: 'Sức khỏe hệ thống',
    }),
  ).toHaveCount(0);
  await page.goto('/system-health');
  await expect(page.getByText('Bạn không có quyền xem sức khỏe hệ thống.')).toBeVisible();
});

test('Sức khỏe: sao lưu lỗi, kiểm dữ liệu, đối chiếu tệp', async ({ page, playwright }, info) => {
  const api = await Api.dangNhap(playwright, 'admin');
  const [khach] = await api.tatCa('/v1/customers');
  const cu = (await api.goi('GET', `/v1/customers/${khach!.id}`)).body.cccd as string | null;
  // Dữ liệu giả lỗi: bản ghi sao lưu do script ghi, và một CCCD mất số 0 đầu.
  const lau = '2020-01-01T00:00:00.000Z';
  await sqlE2e('insert into sys.cai_dat (code, ten, gia_tri) values ($1, $1, $2)', [
    'SaoLuuDb',
    JSON.stringify({ lan_cuoi: lau, ket_qua: 'loi', thanh_cong_cuoi: null }),
  ]);
  await sqlE2e('update crm.khach_hang set cccd = $1 where id = $2', ['12345678901', khach!.id]);
  try {
    await dangNhap(page);
    await page.goto('/system-health');
    const saoLuu = the(page, 'Sao lưu');
    await expect(saoLuu.getByRole('alert')).toContainText('cơ sở dữ liệu');
    await expect(saoLuu.getByRole('row').filter({ hasText: 'Cơ sở dữ liệu' })).toContainText('Lỗi');
    await expect(saoLuu.getByRole('row').filter({ hasText: 'Tệp đính kèm' })).toContainText(
      'Chưa ghi nhận',
    );
    await expect(the(page, 'Máy chủ')).toContainText('Giả lập (không gửi thật)');

    const kiem = the(page, 'Kiểm dữ liệu');
    await nut(kiem, 'Kiểm dữ liệu').click();
    const nhom = kiem.locator('details').filter({ hasText: 'CCCD mất số 0 đầu' });
    await nhom.locator('summary').click();
    await expect(nhom.locator(`a[href="/customers/${khach!.id}"]`)).toBeVisible();
    // Không hiện giá trị CCCD.
    await expect(kiem).not.toContainText('12345678901');

    const tep = the(page, 'Đối chiếu tệp với kho');
    await nut(tep, 'Đối chiếu tệp').click();
    await expect(tep.getByRole('status')).toHaveText(/^Đã kiểm \d+ tệp, \d+ tệp lỗi\.$/);

    await kiemDienThoai(page, info, 'suc-khoe');
  } finally {
    await sqlE2e("delete from sys.cai_dat where code = 'SaoLuuDb'");
    await sqlE2e('update crm.khach_hang set cccd = $1 where id = $2', [cu, khach!.id]);
    await api.dong();
  }
});
