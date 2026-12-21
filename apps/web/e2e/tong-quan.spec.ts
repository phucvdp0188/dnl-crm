/** Tổng quan (menu 01, K11): bộ lọc trên URL, thẻ mở danh sách đúng số, khối thiếu quyền ẩn, đề xuất, tìm toàn hệ thống. */
import { expect, test, type Page } from '@playwright/test';
import { Api, chon, dangNhap, dangNhapBang, hop, nut, the } from './ho-tro';

const tran = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
const doiTai = async (page: Page) => {
  await expect(page.getByText('Đang tải…')).toHaveCount(0);
};

test.describe('Tổng quan', () => {
  test('bộ lọc ghi lên URL và giữ sau khi tải lại', async ({ page }) => {
    await dangNhap(page);
    await chon(page, 'Kỳ').selectOption('q0');
    await chon(page, 'Trạng thái khách').selectOption('tat_ca');
    await expect(page).toHaveURL(/ky=q0/);
    await expect(page).toHaveURL(/khach_tt=tat_ca/);
    await page.reload();
    await expect(chon(page, 'Kỳ')).toHaveValue('q0');
    await expect(chon(page, 'Trạng thái khách')).toHaveValue('tat_ca');
    await chon(page, 'Kỳ').selectOption('tuy');
    await expect(page.getByLabel('Từ ngày')).toBeVisible();
    await expect(the(page, 'Kết quả theo kỳ')).toBeVisible();
  });

  test('thẻ "Việc quá hạn" mở danh sách việc có đúng số dòng', async ({ page, playwright }) => {
    const admin = await Api.dangNhap(playwright, 'admin');
    const ov = (await admin.goi('GET', '/v1/overview')).body;
    const quaHan = ov.the.viec_qua_han;
    expect(quaHan).toBeTruthy();
    await dangNhap(page);
    await doiTai(page);
    await page.getByRole('link', { name: /Việc quá hạn/ }).click();
    await expect(page).toHaveURL(/\/tasks\?/);
    await expect(page).toHaveURL(/qua_han=true/);
    await expect(page.getByRole('heading', { level: 1, name: 'Công việc' })).toBeVisible();
    const khop = await admin.tatCa(`/v1/tasks?${new URLSearchParams(quaHan.query)}`);
    expect(khop).toHaveLength(quaHan.so);
    if (quaHan.so > 0) {
      await expect(page.locator('table.bang tbody tr')).toHaveCount(Math.min(50, quaHan.so));
    }
  });

  test('thẻ "Nợ quá hạn" mở công nợ đúng bộ lọc', async ({ page, playwright }) => {
    const admin = await Api.dangNhap(playwright, 'admin');
    const ov = (await admin.goi('GET', '/v1/overview')).body;
    const the_ = ov.the.cong_no_qua_han;
    await dangNhap(page);
    await doiTai(page);
    await page.getByRole('link', { name: /Nợ quá hạn/ }).click();
    await expect(page).toHaveURL(/\/receivables\?.*qua_han=true/);
    await expect(page.getByRole('heading', { level: 1, name: 'Công nợ' })).toBeVisible();
    const khop = await admin.tatCa(`/v1/receivables?${new URLSearchParams(the_.query)}`);
    expect(khop).toHaveLength(the_.so_dong);
  });

  test('bấm tên nhân viên lọc, bấm lại bỏ lọc', async ({ page }) => {
    await dangNhap(page);
    await doiTai(page);
    const nv = the(page, 'Khách hàng tôi quản lý').locator('button.nut-chu').first();
    await expect(nv).toBeVisible();
    await nv.click();
    await expect(page).toHaveURL(/nv=[0-9a-f-]{36}/);
    await expect(page.getByText(/Đang xem: /)).toBeVisible();
    await the(page, 'Khách hàng tôi quản lý')
      .locator('button.nut-chu[aria-pressed="true"]')
      .first()
      .click();
    await expect(page).not.toHaveURL(/nv=/);
    await expect(page.getByText(/Đang xem: /)).toHaveCount(0);
  });

  test('nhân viên chỉ xem "của tôi": không có bộ lọc nhân viên, không báo lỗi', async ({
    page,
    playwright,
  }) => {
    const nv = await Api.dangNhap(playwright, 'nv007');
    // nv ngoài phạm vi (tài khoản khác) bị API từ chối hoặc bỏ qua, không làm màn hình hỏng.
    const ov = (await nv.goi('GET', '/v1/overview')).body;
    expect(ov.theo_nhan_vien).toEqual([]);
    await dangNhapBang(page, 'nv007');
    await doiTai(page);
    await expect(chon(page, 'Nhân viên')).toHaveCount(0);
    await expect(page.locator('.bao.loi')).toHaveCount(0);
    await expect(the(page, 'Công việc')).toBeVisible();
  });

  test('khối thiếu quyền ẩn: thẻ nào API không trả thì màn hình không hiện', async ({
    page,
    playwright,
  }) => {
    const nv = await Api.dangNhap(playwright, 'nv007');
    const ov = (await nv.goi('GET', '/v1/overview')).body;
    await dangNhapBang(page, 'nv007');
    await doiTai(page);
    for (const [khoa, ten] of [
      ['cong_no_con_lai', 'Còn phải thu'],
      ['no_thue', 'Nợ thuế của khách'],
      ['hd_sap_het_han', 'Hợp đồng sắp hết hạn'],
    ] as const) {
      const co = ov.the[khoa] !== undefined;
      await expect(page.getByRole('link', { name: new RegExp(ten) })).toHaveCount(co ? 1 : 0);
    }
    await expect(page.locator('.bao.loi')).toHaveCount(0);
  });

  test('đề xuất hoàn thành dịch vụ: mở hộp thoại, duyệt khi có khách đủ điều kiện', async ({
    page,
    playwright,
  }) => {
    const admin = await Api.dangNhap(playwright, 'admin');
    const ds = (await admin.goi('GET', '/v1/overview/service-completion-proposals')).body;
    await dangNhap(page);
    await doiTai(page);
    await nut(page, 'Xem & duyệt').click();
    const h = hop(page, 'Duyệt hoàn thành dịch vụ');
    await expect(h).toBeVisible();
    if (!ds.rows.length) {
      await expect(h.getByText('Không có khách nào đủ điều kiện.')).toBeVisible();
      return;
    }
    await h.getByRole('checkbox', { name: `Chọn ${ds.rows[0].ma_khach_hang}` }).check();
    await nut(h, 'Duyệt 1 khách').click();
    await expect(h.getByText('Đã chuyển 1 khách.')).toBeVisible();
  });

  test('tìm toàn hệ thống từ Tổng quan', async ({ page, playwright }) => {
    const admin = await Api.dangNhap(playwright, 'admin');
    const khach = (await admin.tatCa('/v1/customers'))[0]!;
    await dangNhap(page);
    await doiTai(page);
    const o = the(page, 'Tìm toàn hệ thống').getByRole('searchbox');
    await o.fill(String(khach.code));
    await expect(
      the(page, 'Tìm toàn hệ thống')
        .getByRole('button', { name: new RegExp(String(khach.code)) })
        .first(),
    ).toBeVisible();
  });

  test('điện thoại 390px không tràn ngang', async ({ page }) => {
    await dangNhap(page);
    await page.setViewportSize({ width: 390, height: 800 });
    await page.goto('/');
    await doiTai(page);
    await expect(page.getByRole('heading', { level: 1, name: 'Tổng quan' })).toBeVisible();
    expect(await tran(page)).toBeLessThanOrEqual(0);
  });
});
