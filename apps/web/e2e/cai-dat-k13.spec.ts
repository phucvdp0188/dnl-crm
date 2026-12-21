/**
 * K13 (S54): dịch vụ và giá, mẫu dự án, phân mảng, sửa ma trận quyền, nhật ký, tài khoản khách gắn doanh nghiệp.
 * Dữ liệu giả; mỗi test dọn lại những gì nó đổi (ma trận hoàn về như cũ).
 */
import { expect, test, type Page } from '@playwright/test';
import { chon, dangNhap, dangNhapBang, hop, nut, o, UNG_VIEN } from './ho-tro';

const h1 = (page: Page, ten: string) =>
  expect(page.getByRole('heading', { level: 1, name: ten })).toBeVisible();

test.describe.serial('K13 cài đặt', () => {
  test('dịch vụ và giá: thêm, trùng, sửa giá, ngừng, xóa', async ({ page }) => {
    await dangNhap(page);
    await page.goto('/settings/services');
    await h1(page, 'Dịch vụ và giá');
    await nut(page, 'Thêm dịch vụ').click();
    const them = hop(page, 'Thêm dịch vụ');
    await o(them, 'Mã dịch vụ').fill('ZE2E01');
    await o(them, 'Tên dịch vụ').fill('Dịch vụ giả e2e');
    await o(them, 'Đơn giá (₫)').fill('1500000');
    await chon(them, 'Nhóm dịch vụ').selectOption('khac');
    await nut(them, 'Lưu').click();
    await expect(them).toBeHidden();
    const dong = page.getByRole('row').filter({ hasText: 'ZE2E01' });
    await expect(dong).toContainText('Dịch vụ giả e2e');
    await expect(dong).toContainText('1.500.000');
    await expect(dong).toContainText('Đang bán');

    // Trùng mã, khách, lĩnh vực: 409.
    await nut(page, 'Thêm dịch vụ').click();
    await o(them, 'Mã dịch vụ').fill('ZE2E01');
    await o(them, 'Tên dịch vụ').fill('Trùng');
    await nut(them, 'Lưu').click();
    await expect(them.getByRole('alert')).toContainText('Đã có dòng dịch vụ');
    await nut(them, 'Đóng').click();

    // Số sai bị chặn ở web.
    await nut(dong, 'Sửa').click();
    const sua = hop(page, 'Sửa dịch vụ ZE2E01');
    await o(sua, 'Đơn giá (₫)').fill('1,5');
    await nut(sua, 'Lưu').click();
    await expect(sua.getByRole('alert')).toContainText('Đơn giá');
    await o(sua, 'Đơn giá (₫)').fill('2500000');
    await sua.getByRole('checkbox', { name: /Đang bán/ }).uncheck();
    await nut(sua, 'Lưu').click();
    await expect(sua).toBeHidden();
    await expect(dong).toContainText('2.500.000');
    await expect(dong).toContainText('Đã ngừng');

    await nut(dong, 'Xóa').click();
    await nut(hop(page, 'Xóa dịch vụ ZE2E01'), 'Xóa dịch vụ').click();
    await expect(dong).toHaveCount(0);
  });

  test('mẫu dự án: thêm loại, bước sau, tham chiếu sai, bước đang bị chờ', async ({ page }) => {
    const LOAI = 'Loại dự án e2e K13';
    await dangNhap(page);
    await page.goto('/settings/project-templates');
    await h1(page, 'Mẫu dự án');
    await nut(page, 'Thêm loại dự án').click();
    const moi = hop(page, 'Thêm loại dự án');
    await o(moi, 'Loại dự án').fill(LOAI);
    await o(moi, 'Tên việc').fill('Việc một');
    await nut(moi, 'Lưu').click();
    await expect(moi).toBeHidden();
    const nhom = page.getByRole('region', { name: LOAI, exact: true });
    await expect(nhom.getByRole('row').filter({ hasText: 'Việc một' })).toHaveCount(1);

    await nut(nhom, 'Thêm bước').click();
    const buoc = hop(page, `Thêm bước vào ${LOAI}`);
    await expect(o(buoc, 'Thứ tự bước')).toHaveValue('2');
    await o(buoc, 'Tên việc').fill('Việc hai');
    await o(buoc, 'Làm sau bước').fill('9');
    await nut(buoc, 'Lưu').click();
    await expect(buoc.getByRole('alert')).toContainText('Không có bước số 9');
    await o(buoc, 'Làm sau bước').fill('1');
    await nut(buoc, 'Lưu').click();
    await expect(buoc).toBeHidden();
    const hai = nhom.getByRole('row').filter({ hasText: 'Việc hai' });
    await expect(hai).toContainText('1');

    // Bước 1 đang được bước 2 chờ: chưa xóa được.
    await nut(nhom.getByRole('row').filter({ hasText: 'Việc một' }), 'Xóa').click();
    const xoa1 = hop(page, `Xóa ${LOAI} bước 1`);
    await expect(xoa1).toContainText('đang chờ bước này');
    await expect(nut(xoa1, 'Xóa bước')).toBeDisabled();
    await nut(xoa1, 'Đóng').click();

    // Xóa theo thứ tự ngược lại thì được.
    for (const [ten, so] of [
      ['Việc hai', 2],
      ['Việc một', 1],
    ] as const) {
      await nut(page.getByRole('row').filter({ hasText: ten }), 'Xóa').click();
      await nut(hop(page, `Xóa ${LOAI} bước ${so}`), 'Xóa bước').click();
      await expect(page.getByRole('row').filter({ hasText: ten })).toHaveCount(0);
    }
  });

  test('phân mảng: giá trị trùng hai mảng bị chặn, lưu ghi chú', async ({ page }) => {
    await dangNhap(page);
    await page.goto('/settings/business-areas');
    await h1(page, 'Phân mảng');
    const the = page.getByRole('region', { name: 'Loại báo cáo', exact: true });
    await o(the, 'Loại báo cáo: ghi chú').fill('Ghi chú e2e');
    await the.getByRole('textbox', { name: 'Loại báo cáo: mảng Kế toán' }).fill('Trùng e2e');
    await the.getByRole('textbox', { name: 'Loại báo cáo: mảng Pháp lý' }).fill('Trùng e2e');
    await nut(the, 'Lưu loại báo cáo').click();
    await expect(the.getByRole('alert')).toContainText('chỉ thuộc một mảng');
    await the.getByRole('textbox', { name: 'Loại báo cáo: mảng Pháp lý' }).fill('');
    await nut(the, 'Lưu loại báo cáo').click();
    await expect(the.getByRole('status')).toContainText('Đã lưu');
    await page.reload();
    await expect(
      page
        .getByRole('region', { name: 'Loại báo cáo', exact: true })
        .getByRole('textbox', { name: 'Loại báo cáo: ghi chú' }),
    ).toHaveValue('Ghi chú e2e');
  });

  test('ma trận quyền: cấp, xác nhận, nhật ký ghi lại, thu hồi', async ({ page }) => {
    await dangNhap(page);
    await page.goto('/settings/permissions');
    await page.getByRole('searchbox', { name: 'Tìm quyền' }).fill('KH_PHI');
    const o_ = page.getByRole('checkbox', { name: /^KH_PHI cho Trưởng nhóm/ });
    await expect(o_).not.toBeChecked();
    await o_.click();
    const xn = hop(page, 'Xác nhận đổi quyền');
    await expect(xn).toContainText('hiệu lực ngay');
    await nut(xn, 'Hủy').click();
    await expect(o_).not.toBeChecked();

    await o_.click();
    await nut(xn, 'Cấp quyền').click();
    await expect(xn).toBeHidden();
    await expect(o_).toBeChecked();
    await expect(page.getByText('khác mặc định').first()).toBeAttached();

    await page.goto('/settings/audit-log');
    await h1(page, 'Nhật ký');
    await nut(page.getByRole('group', { name: 'Loại thay đổi' }), 'Phân quyền').click();
    await expect(page.getByRole('row').filter({ hasText: 'role.quyen' }).first()).toBeVisible();
    await nut(page.getByRole('row').filter({ hasText: 'role.quyen' }).first(), 'Xem').click();
    await expect(page.getByRole('dialog')).toContainText('KH_PHI');
    await nut(page.getByRole('dialog'), 'Đóng').click();

    await page.goto('/settings/permissions');
    await page.getByRole('searchbox', { name: 'Tìm quyền' }).fill('KH_PHI');
    await page.getByRole('checkbox', { name: /^KH_PHI cho Trưởng nhóm/ }).click();
    await nut(hop(page, 'Xác nhận đổi quyền'), 'Thu quyền').click();
    await expect(page.getByRole('checkbox', { name: /^KH_PHI cho Trưởng nhóm/ })).not.toBeChecked();
  });

  test('tài khoản khách gắn một doanh nghiệp; lọc theo mảng; Quản lý không xem nhật ký', async ({
    page,
  }) => {
    await dangNhap(page);
    await page.goto('/users');
    await nut(page, 'Thêm người dùng').click();
    const form = hop(page, 'Thêm người dùng');
    await o(form, 'Tên đăng nhập').fill('thu.kh01');
    await o(form, 'Họ tên').fill('Khách thử K13');
    await chon(form, 'Vai trò').selectOption('KH');
    await expect(chon(form, 'Mảng')).toHaveCount(0);
    const dn = chon(form, 'Doanh nghiệp được thấy');
    await expect(dn.locator('option')).not.toHaveCount(1);
    await dn.selectOption({ index: 1 });
    await nut(form, 'Tạo tài khoản').click();
    await nut(hop(page, 'Mật khẩu tạm'), 'Đã chép, đóng').click();
    await expect(page.getByRole('heading', { level: 1, name: 'Khách thử K13' })).toBeVisible();
    await expect(page.getByText('Doanh nghiệp được thấy')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Mở hồ sơ khách' })).toBeVisible();

    await page.goto('/users');
    await chon(page, 'Mảng').selectOption('ke_toan');
    await expect(page.getByRole('table', { name: 'Danh sách người dùng' })).toBeVisible();
    await expect(page.getByRole('row').filter({ hasText: 'thu.kh01' })).toHaveCount(0);

    await nut(page, 'Đăng xuất').click();
    await dangNhapBang(page, UNG_VIEN.QL[0]!);
    await page.goto('/settings/audit-log');
    await expect(page.getByRole('main').getByRole('alert')).toContainText('không có quyền');
  });

  test('xem được trên màn điện thoại 390px', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await dangNhap(page);
    for (const [duong, ten] of [
      ['/settings/services', 'Dịch vụ và giá'],
      ['/settings/project-templates', 'Mẫu dự án'],
      ['/settings/business-areas', 'Phân mảng'],
      ['/settings/permissions', 'Ma trận quyền'],
      ['/settings/audit-log', 'Nhật ký'],
      ['/users', 'Người dùng'],
    ] as const) {
      await page.goto(duong);
      await h1(page, ten);
      await expect(page.getByText('Đang tải…')).toHaveCount(0);
      const rong = await page.evaluate(() => document.documentElement.scrollWidth);
      expect(rong, `${duong} tràn ngang`).toBeLessThanOrEqual(390);
    }
  });
});
