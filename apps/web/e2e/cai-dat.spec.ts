/**
 * Màn Cài đặt (S15, việc 1.3): ngày nghỉ, quy trình duyệt, cột Bảng việc, ma trận quyền; nhân viên chỉ xem.
 * Nhắc gia hạn (S29).
 * Dữ liệu đặt ở năm sau hoặc xa hơn và được xóa lại, để không làm đổi hạn của các bài khác.
 */
import { expect, test } from '@playwright/test';
import { chon, dangNhap, dangNhapBang, hop, nut, o, UNG_VIEN } from './ho-tro';

const namSau = new Date().getFullYear() + 1;
const NGAY = `${namSau}-07-14`;
const HIEN = `14/07/${namSau}`;
const LOAI = 'Báo cáo giả e2e';
const THANG = '2029-01';

test.describe.serial('cài đặt', () => {
  test('ngày nghỉ: thêm, trùng ngày báo lỗi, sửa, xóa', async ({ page }) => {
    await dangNhap(page);
    await page.getByRole('link', { name: 'Cài đặt', exact: true }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Ngày nghỉ' })).toBeVisible();
    await chon(page, 'Năm').selectOption(String(namSau));

    await nut(page, 'Thêm ngày nghỉ').click();
    const them = hop(page, 'Thêm ngày nghỉ');
    await them.getByLabel('Ngày nghỉ').fill(NGAY);
    await o(them, 'Mô tả').fill('Nghỉ giả');
    await nut(them, 'Lưu').click();
    await expect(them).toBeHidden();
    const dong = page.getByRole('row').filter({ hasText: HIEN });
    await expect(dong).toContainText('Nghỉ giả');

    await nut(page, 'Thêm ngày nghỉ').click();
    await them.getByLabel('Ngày nghỉ').fill(NGAY);
    await nut(them, 'Lưu').click();
    await expect(them.getByRole('alert')).toContainText('đã có trong danh sách');
    await nut(them, 'Đóng').click();

    await nut(dong, 'Sửa').click();
    const sua = hop(page, `Sửa ngày nghỉ ${HIEN}`);
    await o(sua, 'Mô tả').fill('Nghỉ giả đã sửa');
    await nut(sua, 'Lưu').click();
    await expect(sua).toBeHidden();
    await expect(dong).toContainText('Nghỉ giả đã sửa');

    await nut(dong, 'Xóa').click();
    await nut(hop(page, `Xóa ngày nghỉ ${HIEN}`), 'Xóa ngày nghỉ').click();
    await expect(dong).toHaveCount(0);
  });

  test('quy trình duyệt: thêm, ràng buộc ô, trùng, sửa, xóa', async ({ page }) => {
    await dangNhap(page);
    await page.goto('/settings/approval-workflows');
    await nut(page, 'Thêm quy trình').click();
    const them = hop(page, 'Thêm quy trình');
    const tick = (g: typeof them, ten: string) => g.getByRole('checkbox', { name: ten });
    await them.getByLabel('Loại báo cáo').fill(LOAI);
    await expect(tick(them, 'Trưởng nhóm duyệt')).toBeChecked();
    await expect(tick(them, 'Trưởng nhóm duyệt')).toBeDisabled();
    await tick(them, 'Nộp cơ quan').check();
    await tick(them, 'Chờ cơ quan chấp nhận').check();
    await tick(them, 'Nộp cơ quan').uncheck();
    await expect(tick(them, 'Chờ cơ quan chấp nhận')).not.toBeChecked();
    await expect(tick(them, 'Chờ cơ quan chấp nhận')).toBeDisabled();
    await nut(them, 'Lưu').click();
    await expect(them).toBeHidden();
    const dong = page.getByRole('row').filter({ hasText: LOAI });
    await expect(dong).toContainText('Trưởng nhóm duyệt');

    await nut(page, 'Thêm quy trình').click();
    await them.getByLabel('Loại báo cáo').fill(LOAI);
    await nut(them, 'Lưu').click();
    await expect(them.getByRole('alert')).toBeVisible();
    await nut(them, 'Đóng').click();

    const ten = `${LOAI} (Tất cả)`;
    await nut(dong, 'Sửa').click();
    const sua = hop(page, `Sửa quy trình ${ten}`);
    await tick(sua, 'Giám đốc duyệt').check();
    await nut(sua, 'Lưu').click();
    await expect(sua).toBeHidden();
    await expect(dong).toContainText('Giám đốc duyệt');

    await nut(dong, 'Xóa').click();
    await nut(hop(page, `Xóa quy trình ${ten}`), 'Xóa quy trình').click();
    await expect(dong).toHaveCount(0);
  });

  test('cột Bảng việc: tổng khác 100 và cột thiếu mẫu bị từ chối, lưu được bản mới', async ({
    page,
  }) => {
    await dangNhap(page);
    await page.goto('/settings/work-board');
    await page.getByLabel('Tháng', { exact: true }).fill(THANG);
    await expect(page.getByRole('heading', { name: 'Áp dụng từ tháng 01/2029' })).toBeVisible();

    const nhom = page.getByRole('group', { name: 'Nhóm Thuế', exact: true });
    await expect(nut(nhom, 'Xóa nhóm')).toHaveCount(0);
    const trongSo = o(nhom, 'Trọng số (%)');
    const cu = await trongSo.inputValue();
    const luu = nut(page, 'Lưu cấu hình từ tháng 01/2029');

    await trongSo.fill(String(Number(cu) - 1));
    await expect(page.getByText('Tổng trọng số 99%')).toBeVisible();
    await luu.click();
    await expect(page.getByRole('main').getByRole('alert')).toContainText('cần đúng 100%');
    await trongSo.fill(cu);
    await expect(page.getByText('Tổng trọng số 100%')).toBeVisible();

    await nut(page, 'Thêm cột').click();
    const moi = page.getByRole('group', { name: /^Cột c\d+$/ });
    await o(moi, 'Tên cột').fill('Cột giả');
    await luu.click();
    await expect(page.getByRole('main').getByRole('alert')).toContainText('ít nhất một mẫu việc');
    await nut(page.getByRole('group', { name: 'Cột Cột giả', exact: true }), 'Xóa cột').click();

    const ct = page.getByRole('group', { name: 'Cột Chứng từ', exact: true });
    await expect(nut(ct, 'Xóa cột')).toHaveCount(0);
    await o(ct, 'Tên cột').fill('Chứng từ (e2e)');
    await luu.click();
    await expect(page.getByText('Đã lưu cấu hình.')).toBeVisible();
    await expect(page.getByRole('table', { name: 'Các bản cấu hình đã lưu' })).toContainText(
      '01/2029',
    );

    await page.reload();
    await page.getByLabel('Tháng', { exact: true }).fill(THANG);
    await expect(
      page.getByRole('group', { name: 'Cột Chứng từ (e2e)', exact: true }),
    ).toBeVisible();
  });

  test('nhắc gia hạn: kiểm giá trị, lưu được, tải lại ra bản đã chuẩn hóa', async ({ page }) => {
    await dangNhap(page);
    await page.goto('/settings/renewals');
    const moc = o(page, 'Mốc nhắc (ngày trước hạn)');
    const nguong = o(page, 'Ngưỡng tạo việc (ngày)');
    const luu = nut(page, 'Lưu cấu hình');
    const daLuu = page.getByRole('status').filter({ hasText: 'Đã lưu cấu hình.' });
    await expect(moc).toHaveValue('60, 30, 15, 7, 0');
    await expect(nguong).toHaveValue('30');
    await expect(page.getByText('Ngưỡng chỉ quyết khi nào tạo việc gia hạn')).toBeVisible();

    await moc.fill('366');
    await expect(luu).toBeDisabled();
    await moc.fill('0, 30, 30, 90');
    await nguong.fill('0');
    await expect(luu).toBeDisabled();
    await nguong.fill('45');
    await luu.click();
    await expect(daLuu).toBeVisible();
    await expect(moc).toHaveValue('90, 30, 0');

    await page.reload();
    await expect(moc).toHaveValue('90, 30, 0');
    await expect(nguong).toHaveValue('45');

    // Trả về mặc định để không đổi cách tạo việc của các bài khác.
    await moc.fill('60, 30, 15, 7, 0');
    await expect(daLuu).toHaveCount(0);
    await nguong.fill('30');
    await luu.click();
    await expect(daLuu).toBeVisible();
  });

  test('thông tin công ty: kiểm giá trị, lưu, tải logo, tải lại còn giữ', async ({ page }) => {
    await dangNhap(page);
    await page.goto('/settings/company');
    const luu = nut(page, 'Lưu thông tin');
    const daLuu = page.getByRole('status').filter({ hasText: 'Đã lưu thông tin công ty.' });
    const diaDanh = o(page, 'Địa danh ký văn bản');
    await expect(luu).toBeDisabled();
    const cu = await diaDanh.inputValue();

    await o(page, 'Mã số thuế').fill('12');
    await expect(page.getByText('Mã số thuế gồm 10 số hoặc 10-3 số.')).toBeVisible();
    await expect(luu).toBeDisabled();
    await o(page, 'Mã số thuế').fill('0000000000');
    await diaDanh.fill('Đà Nẵng (e2e)');
    // PNG 2×2 điểm ảnh.
    await page.getByLabel('Logo', { exact: true }).setInputFiles({
      name: 'logo.png',
      mimeType: 'image/png',
      buffer: Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAD0lEQVR4nGNgKNwDQhAKAB4KBLUsUNttAAAAAElFTkSuQmCC',
        'base64',
      ),
    });
    await expect(page.getByRole('img', { name: 'Logo đang dùng' })).toBeVisible();
    await luu.click();
    await expect(daLuu).toBeVisible();

    await page.reload();
    await expect(diaDanh).toHaveValue('Đà Nẵng (e2e)');
    await expect(page.getByRole('img', { name: 'Logo đang dùng' })).toBeVisible();

    // Trả lại để không đổi văn bản của các bài khác.
    await diaDanh.fill(cu);
    await nut(page, 'Xóa logo').click();
    await luu.click();
    await expect(daLuu).toBeVisible();
  });

  test('ma trận quyền: Admin thấy ô sửa; nhân viên không thấy tab và nút của CAIDAT', async ({
    page,
  }) => {
    await dangNhap(page);
    await page.goto('/settings/permissions');
    const bang = page.getByRole('table', { name: 'Quyền của từng vai trò' });
    await expect(bang).toBeVisible();
    await page.getByRole('searchbox', { name: 'Tìm quyền' }).fill('CAIDAT');
    await expect(bang.getByRole('rowheader')).toHaveCount(1);
    // Admin sửa được: mỗi ô là một hộp chọn; ô khóa cứng bị vô hiệu.
    await expect(bang.getByRole('checkbox', { name: /^CAIDAT cho Admin/ })).toBeDisabled();
    await expect(bang.getByRole('checkbox', { name: /^CAIDAT cho Nhà cung cấp/ })).toBeDisabled();

    await nut(page, 'Đăng xuất').click();
    await dangNhapBang(page, UNG_VIEN.NV[0]!);
    await page.goto('/settings');
    await expect(page).toHaveURL(/\/settings\/holidays$/);
    const tab = page.getByRole('navigation', { name: 'Các trang cài đặt' });
    await expect(tab.getByRole('link')).toHaveText(['Ngày nghỉ', 'Quy trình duyệt']);
    await expect(nut(page, 'Thêm ngày nghỉ')).toHaveCount(0);
    await tab.getByRole('link', { name: 'Quy trình duyệt' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Quy trình duyệt' })).toBeVisible();
    await expect(nut(page, 'Thêm quy trình')).toHaveCount(0);
    for (const duong of [
      '/settings/work-board',
      '/settings/permissions',
      '/settings/renewals',
      '/settings/company',
      '/settings/services',
      '/settings/project-templates',
      '/settings/business-areas',
      '/settings/audit-log',
    ]) {
      await page.goto(duong);
      await expect(page.getByRole('main').getByRole('alert')).toContainText('không có quyền');
    }
  });
});
