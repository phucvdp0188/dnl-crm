/**
 * Việc định kỳ (S7-M2-g1): lịch nghĩa vụ, mẫu việc, xem trước rồi sinh việc, chứng từ theo kỳ.
 * Ngày chạy đặt cố định ở 2027 nên không phụ thuộc hôm nay và không đụng việc có sẵn của dữ liệu giả.
 */
import { expect, test } from '@playwright/test';
import { Api, chon, dangNhap, dangNhapBang, hop, nut, o, UNG_VIEN } from './ho-tro';

const LICH = 'E2E nghĩa vụ ngày 5';
const MAU = 'E2E đối soát tháng';
const NGAY_CHAY = '2027-03-05';
const KY = '2027-02';

const ngayThang = (v: string) => `${v.slice(8, 10)}/${v.slice(5, 7)}`;

test.describe.serial('việc định kỳ', () => {
  let khach: { id: string; code: string };

  test('lịch nghĩa vụ: hạn đã lùi ngày nghỉ, dấu rà soát', async ({ page, playwright }) => {
    await dangNhap(page);
    await page.getByRole('link', { name: 'Việc định kỳ' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Lịch nghĩa vụ năm' })).toBeVisible();

    await nut(page, 'Thêm việc vào lịch').click();
    const h = hop(page, 'Thêm việc vào lịch');
    await o(h, 'Tên việc').fill(LICH);
    await chon(h, 'Loại').selectOption('quan_ly_dnl');
    await o(h, 'Ngày hạn').fill('5');
    await nut(h, 'Lưu').click();
    await expect(h).toBeHidden();

    const admin = await Api.dangNhap(playwright, 'admin');
    const nam = (await admin.goi('GET', '/v1/compliance-calendar')).body;
    await admin.dong();
    const api = nam.rows.find((r: { ten_viec: string }) => r.ten_viec === LICH);
    // Mười hai ngày 5 trong năm luôn có ít nhất một ngày rơi vào cuối tuần.
    const lui = api.han.find((x: { lui: boolean }) => x.lui);
    expect(lui).toBeTruthy();

    const dong = page.getByRole('row').filter({ hasText: LICH });
    await expect(dong).toContainText(`${ngayThang(lui.han)} (lùi từ ${ngayThang(lui.goc)})`);
    await expect(dong).toContainText('Chưa rà soát');
    await nut(dong, 'Đã rà soát').click();
    await expect(dong).toContainText(/Đã rà \d{2}\/\d{2}\/\d{4}/);
    await nut(dong, 'Bỏ rà soát').click();
    await expect(dong).toContainText('Chưa rà soát');
  });

  test('mẫu việc: thêm, cảnh báo lệch lịch, PATCH chỉ trường đã đổi', async ({ page }) => {
    // Client gửi bản `Request` đã clone nên Playwright không đọc được body: ghi lại ngay trong trang.
    await page.addInitScript(() => {
      const goc = window.fetch.bind(window);
      const daGui: string[] = [];
      Object.assign(window, { daGui });
      window.fetch = async (input, init) => {
        if (input instanceof Request && input.method === 'PATCH') {
          daGui.push(await input.clone().text());
        }
        return goc(input, init);
      };
    });
    await dangNhap(page);
    await page.goto('/task-templates');
    await nut(page, 'Thêm mẫu việc').click();
    const h = hop(page, 'Thêm mẫu việc');
    await o(h, 'Tên việc').fill(MAU);
    await h.getByRole('spinbutton', { name: 'Ngày hạn' }).fill('20');
    const lich = chon(h, 'Dòng lịch nghĩa vụ');
    const giaTri = await lich.locator('option', { hasText: LICH }).getAttribute('value');
    await lich.selectOption(giaTri!);
    await h.getByRole('checkbox', { name: /^Sinh kèm hồ sơ chứng từ/ }).check();
    await nut(h, 'Lưu mẫu việc').click();
    await expect(h).toBeHidden();

    const dong = page.getByRole('row').filter({ hasText: MAU });
    await expect(dong).toContainText(/Lệch lịch: mẫu \d{2}\/\d{2}, lịch \d{2}\/\d{2}/);
    await expect(dong).toContainText('Sinh hồ sơ chứng từ');

    await nut(dong, 'Sửa').click();
    const sua = page.getByRole('dialog', { name: /^Sửa mẫu / });
    await sua.getByRole('spinbutton', { name: 'Ngày hạn' }).fill('25');
    const gui = page.waitForRequest((r) => r.method() === 'PATCH');
    await nut(sua, 'Lưu mẫu việc').click();
    const r = await gui;
    expect(r.headers()['if-match']).toMatch(/^"\d+"$/);
    await expect(sua).toBeHidden();
    const body = await page.evaluate(() => (window as unknown as { daGui: string[] }).daGui);
    expect(body.map((x) => JSON.parse(x) as unknown)).toEqual([{ han_ngay: 25 }]);
    await expect(dong).toContainText('ngày 25');
  });

  test('sinh việc: xem trước rồi sinh, chạy lại không thêm', async ({ page, playwright }) => {
    const admin = await Api.dangNhap(playwright, 'admin');
    const ds = await admin.tatCa('/v1/customers');
    await admin.dong();
    const k = ds.find((x) => x.trang_thai === 'dang_hop_tac')!;
    khach = { id: k.id, code: k.code };

    await dangNhap(page);
    await page.goto('/recurring-tasks');
    const sinh = nut(page, 'Sinh việc');
    await expect(sinh).toBeDisabled();
    await page.getByLabel('Ngày chạy').fill(NGAY_CHAY);
    await page.getByRole('checkbox', { name: new RegExp(MAU) }).check();
    await page.getByRole('searchbox', { name: 'Tìm khách hàng' }).fill(khach.code);
    const them = chon(page, 'Thêm khách');
    const id = await them.locator('option', { hasText: `${khach.code} ·` }).getAttribute('value');
    await them.selectOption(id!);

    await nut(page, 'Xem trước').click();
    const xemTruoc = page.getByRole('region', { name: 'Xem trước' });
    await expect(xemTruoc).toBeVisible();
    await expect(page.getByRole('region', { name: 'Việc sẽ sinh' })).toContainText(
      `${MAU} – ${KY}`,
    );
    await expect(sinh).toBeEnabled();

    // Đổi tham số thì bản xem trước bị bỏ.
    await page.getByRole('checkbox', { name: 'Bỏ qua ngày sinh việc trong tháng' }).check();
    await expect(xemTruoc).toBeHidden();
    await expect(sinh).toBeDisabled();

    await nut(page, 'Xem trước').click();
    await expect(sinh).toBeEnabled();
    await sinh.click();
    const h = hop(page, 'Sinh việc định kỳ');
    await expect(h).toContainText('Tạo 1 việc');
    await nut(h, 'Xác nhận sinh').click();
    await expect(page.getByRole('status').filter({ hasText: 'Đã sinh 1 việc' })).toBeVisible();
    // Xác nhận sinh không được gửi kèm một lượt xem trước.
    await expect(page.getByRole('region', { name: 'Xem trước' })).toHaveCount(0);
    await expect(
      page
        .getByRole('region', { name: 'Việc vừa sinh' })
        .getByRole('link', { name: new RegExp(MAU) }),
    ).toBeVisible();

    await nut(page, 'Xem trước').click();
    await expect(page.getByRole('region', { name: 'Xem trước' })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Việc sẽ sinh' })).toBeHidden();
    await expect(sinh).toBeDisabled();
  });

  test('chứng từ: đã nhận, cập nhật, thêm mục', async ({ page }) => {
    await dangNhap(page);
    await page.goto(`/customers/${khach.id}`);
    await page.getByRole('link', { name: 'Chứng từ theo kỳ' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Chứng từ theo kỳ' })).toBeVisible();
    await page.getByLabel('Kỳ', { exact: true }).fill(KY);

    const dong = page
      .getByRole('row')
      .filter({ hasText: KY })
      .filter({ hasText: 'Hóa đơn đầu vào' });
    await expect(dong).toContainText('Chưa nhận');
    await nut(dong, 'Đã nhận').click();
    await expect(dong).toContainText(/Đã nhận.*\d{2}\/\d{2}\/\d{4}/);

    await nut(dong, 'Cập nhật').click();
    const sua = page.getByRole('dialog', { name: /^Hóa đơn đầu vào/ });
    await o(sua, 'Link file (mỗi dòng một link)').fill('ftp://sai');
    await nut(sua, 'Lưu').click();
    await expect(sua.getByRole('alert')).toContainText('http');
    await o(sua, 'Link file (mỗi dòng một link)').fill('https://example.com/hoa-don.pdf');
    await o(sua, 'Ghi chú').fill('Khách gửi qua email (giả)');
    await nut(sua, 'Lưu').click();
    await expect(sua).toBeHidden();
    await expect(dong.getByRole('link', { name: 'File 1' })).toBeVisible();
    await expect(dong).toContainText('Khách gửi qua email (giả)');

    await nut(page, 'Thêm mục chứng từ').click();
    const them = hop(page, 'Thêm mục chứng từ');
    await them.getByLabel('Kỳ').fill('2027-04');
    await them.getByLabel('Loại chứng từ').fill('Bảng lương');
    await nut(them, 'Thêm mục').click();
    await expect(them).toBeHidden();
    await page.getByLabel('Kỳ', { exact: true }).fill('2027-04');
    await expect(page.getByRole('row').filter({ hasText: 'Bảng lương' })).toContainText('2027-04');
  });

  test('theo vai trò: nhân viên không thấy nút cấu hình và tab sinh việc', async ({
    page,
    playwright,
  }) => {
    const nv = await Api.dangNhap(playwright, UNG_VIEN.NV[0]!);
    expect(nv.me.permissions).not.toContain('CAIDAT');
    expect(nv.me.permissions).not.toContain('LICH_SUA');
    const chay = await nv.goi('POST', '/v1/recurring-tasks:preview', {});
    expect(chay.status).toBe(403);
    await nv.dong();

    await dangNhapBang(page, UNG_VIEN.NV[0]!);
    await page.goto('/compliance-calendar');
    await expect(page.getByRole('row').filter({ hasText: LICH })).toBeVisible();
    await expect(nut(page, 'Thêm việc vào lịch')).toHaveCount(0);
    await expect(nut(page, 'Đã rà soát')).toHaveCount(0);
    const tab = page.getByRole('navigation', { name: 'Các trang việc định kỳ' });
    await expect(tab.getByRole('link', { name: 'Sinh việc' })).toHaveCount(0);

    await page.goto('/task-templates');
    await expect(page.getByRole('row').filter({ hasText: MAU })).toBeVisible();
    await expect(nut(page, 'Thêm mẫu việc')).toHaveCount(0);
    await expect(nut(page, 'Sửa')).toHaveCount(0);

    await page.goto('/recurring-tasks');
    await expect(page.getByRole('main').getByRole('alert')).toContainText('không có quyền');
  });
});
