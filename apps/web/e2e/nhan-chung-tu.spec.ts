/**
 * Nhận chứng từ nhanh trên khổ điện thoại (menu 05): chụp và chọn tệp, tệp sai loại, quá 20 MB, quá 10
 * tệp, mất mạng khi tải và khi lưu, không tạo trùng, báo khách và báo lại khi thư lỗi (hộp thư giả, không
 * gửi gì). Cần S3 giả của `pnpm db:up`.
 */
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { Api, chon, dangNhap, nut, sqlE2e, TAI_KHOAN } from './ho-tro';

const KY = '2034-01';
const laKho = (url: URL) => url.port === (process.env.S3_PORT ?? '7070');
const tep = (name: string, mimeType: string, size = 100) => ({
  name,
  mimeType,
  buffer: Buffer.alloc(size, 'a'),
});
const pdf = (name: string) => tep(name, 'application/pdf');

test.describe('nhận chứng từ', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });
  let api: Api;
  let khach: string;
  let loai: string;

  test.beforeAll(async ({ playwright }) => {
    api = await Api.dangNhap(playwright, TAI_KHOAN.username);
    const co = await api.goi('GET', '/v1/document-checklists?limit=1');
    loai = co.body.rows[0].loai_chung_tu;
    khach = (await api.tatCa('/v1/customers'))[2]!.id;
    const r = await api.goi('POST', '/v1/document-checklists', {
      khach_hang_id: khach,
      ky: KY,
      loai_chung_tu: loai,
    });
    // 409: beforeAll chạy lại sau một ca hỏng, mục đã có sẵn.
    expect([201, 409], JSON.stringify(r.body)).toContain(r.status);
  });
  test.afterAll(() => api.dong());

  const cacLan = async () =>
    (await api.goi('GET', `/v1/document-receipts?khach_hang_id=${khach}&ky=${KY}`)).body.rows;

  /** Lỗi trong khối nhận (trang còn một `alert` ẩn của Next). */
  const canhBao = (page: Page) =>
    page.getByRole('region', { name: /^Nhận chứng từ kỳ/ }).getByRole('alert');

  async function mo(page: Page) {
    await page.goto(`/document-receipts?khach_hang_id=${khach}`);
    await page.getByLabel('Kỳ', { exact: true }).fill(KY);
    return page.getByRole('group', { name: loai, exact: true });
  }

  test('từ chối tệp sai, quá cỡ, quá số lượng; chụp ảnh mở camera sau', async ({ page }) => {
    await dangNhap(page);
    const muc = await mo(page);
    await expect(muc.getByLabel('Chụp ảnh')).toHaveAttribute('capture', 'environment');
    const chonTep = muc.getByLabel('Chọn tệp');

    await chonTep.setInputFiles(tep('cai-dat.exe', 'application/octet-stream'));
    await expect(canhBao(page)).toContainText('cai-dat.exe: Không nhận loại file này');
    await chonTep.setInputFiles(tep('to-qua.pdf', 'application/pdf', 20 * 1024 * 1024 + 1));
    await expect(canhBao(page)).toContainText('to-qua.pdf: File tối đa 20 MB');
    await chonTep.setInputFiles(Array.from({ length: 11 }, (_, i) => pdf(`so-${i + 1}.pdf`)));
    await expect(canhBao(page)).toContainText('so-11.pdf: mỗi lần nhận tối đa 10 tệp');
    await expect(page.getByText('Đã chọn 10/10 tệp')).toBeVisible();
    await expect(muc.getByText('Đã tải lên', { exact: true })).toHaveCount(10);
    expect(await cacLan()).toHaveLength(0);
  });

  test('mất mạng khi tải và khi lưu; thử lại chỉ có một lần nhận; báo khách', async ({ page }) => {
    await dangNhap(page);
    const muc = await mo(page);
    await page.route(laKho, (r) => r.abort('internetdisconnected'));
    await muc.getByLabel('Chụp ảnh').setInputFiles(tep('anh-chup.jpg', 'image/jpeg'));
    await expect(muc.getByRole('alert')).toContainText('Mất kết nối khi đang tải file lên');
    await expect(nut(page, 'Lưu lần nhận')).toBeDisabled();
    await page.unroute(laKho);
    await nut(muc, 'Thử lại').click();
    await expect(muc.getByText('Đã tải lên', { exact: true })).toBeVisible();
    await expect(chon(muc, `Lần này: ${loai}`)).toHaveValue('da_nhan');
    await page.getByRole('checkbox', { name: 'Báo khách đã nhận (email)' }).check();

    // Máy chủ lưu xong nhưng điện thoại mất mạng trước khi nhận phản hồi.
    const duong = '**/v1/document-receipts';
    await page.route(duong, async (r) => {
      if (r.request().method() !== 'POST') return r.fallback();
      await r.fetch();
      await r.abort('internetdisconnected');
    });
    await nut(page, 'Lưu lần nhận').click();
    await expect(canhBao(page)).toContainText('Không kết nối được máy chủ');
    await page.unroute(duong);
    await nut(page, 'Lưu lần nhận').click();
    await expect(page.getByRole('status').filter({ hasText: 'Đã lưu lần nhận' })).toContainText(
      'Đang chờ gửi',
    );
    const lan = await cacLan();
    expect(lan).toHaveLength(1);
    expect(lan[0].muc[0].tep).toHaveLength(1);

    const dong = page.getByRole('listitem').filter({ hasText: lan[0].code });
    await expect(dong).toContainText('Đang chờ gửi');
    await expect(nut(dong, 'Báo lại')).toHaveCount(0);
    // Thư gửi lỗi thì được báo lại.
    await sqlE2e("update sys.tin_di set trang_thai = 'loi' where loai = 'nhan_chung_tu'");
    await mo(page);
    await expect(dong).toContainText('Gửi lỗi');
    await expect(nut(dong, 'anh-chup.jpg')).toBeVisible();
    const bao = page.waitForResponse((r) => r.url().endsWith(':notify'));
    await nut(dong, 'Báo lại').click();
    expect((await bao).status()).toBe(200);

    await expect
      .poll(() => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth))
      .toBeLessThanOrEqual(0);
    const kq = await new AxeBuilder({ page }).analyze();
    expect(kq.violations.filter((v) => ['serious', 'critical'].includes(v.impact ?? ''))).toEqual(
      [],
    );
    await page.screenshot({ path: 'test-results/nhan-chung-tu-390.png', fullPage: true });
  });
});
