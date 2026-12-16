/** Lead → Báo giá → Khách duyệt → Chấp nhận → Thu tiền → Dự án hoàn thành, trên API thật. */
import { nhan_enum, type TenEnum } from '@dnl/domain';
import { expect, test } from '@playwright/test';
import {
  chon,
  dangNhap,
  DICH_VU_DINH_KY,
  dienBaoGia,
  guiKhach,
  hop,
  LOAI_DU_AN,
  nut,
  o,
  the,
} from './ho-tro';

const nhan = (ten: TenEnum, ma: string) => nhan_enum(ten, ma)!;
/** Tên các bước mẫu theo đúng thứ tự phụ thuộc. */
const BUOC = [
  'Nhận hồ sơ',
  'Soạn hồ sơ',
  'Ký hồ sơ',
  'Nộp cơ quan',
  'Nhận kết quả',
  'Bàn giao khách',
];

test('từ cơ hội đến dự án hoàn thành', async ({ page, browser }) => {
  const dau = Date.now().toString().slice(-7);
  const tenCoHoi = `E2E thành lập công ty ${dau}`;
  const tenKhach = `Công ty TNHH Thử ${dau}`;
  await dangNhap(page);

  await test.step('tạo cơ hội', async () => {
    await page.getByRole('link', { name: 'Cơ hội', exact: true }).click();
    await nut(page, 'Thêm cơ hội').click();
    const h = hop(page, 'Thêm cơ hội');
    await o(h, 'Tên cơ hội').fill(tenCoHoi);
    await o(h, 'Tên doanh nghiệp mới').fill(tenKhach);
    await o(h, 'Họ tên liên hệ mới').fill('Nguyễn Văn Thử');
    await o(h, 'Số điện thoại liên hệ mới').fill(`09${dau}1`);
    await nut(h, 'Tạo cơ hội').click();
    await expect(page.getByRole('heading', { level: 1, name: tenCoHoi })).toBeVisible();
  });

  await test.step('kéo thẻ sang Tư vấn', async () => {
    await page.getByRole('link', { name: 'Cơ hội', exact: true }).click();
    const cot = (gd: string) => the(page, `Cột ${nhan('GD_CH', gd)}`);
    const theCoHoi = (gd: string) => cot(gd).getByRole('listitem').filter({ hasText: tenCoHoi });
    // Thả ở đầu cột: thả giữa cột dài thì Playwright cuộn trang lúc đang giữ chuột và nhấc nhầm thẻ.
    await theCoHoi('moi').dragTo(cot('tu_van'), { targetPosition: { x: 20, y: 20 } });
    await expect(theCoHoi('tu_van')).toBeVisible();
    // Tải lại: phiên giữ bằng cookie refresh, giai đoạn đã lưu ở máy chủ.
    await page.reload();
    await expect(theCoHoi('tu_van')).toBeVisible();
    await theCoHoi('tu_van').getByRole('link', { name: tenCoHoi }).click();
  });

  const linkKhach = await test.step('soạn và gửi báo giá', async () => {
    await page.getByRole('link', { name: 'Tạo báo giá' }).click();
    await expect(o(page, 'Tên khách trên báo giá')).toHaveValue(tenKhach);
    await dienBaoGia(page);
    return guiKhach(page);
  });
  const baoGiaUrl = page.url();

  await test.step('xem PDF', async () => {
    // `requestfinished`: web đã nhận hết nội dung, không chỉ là máy chủ đã trả lời.
    const [yeuCau] = await Promise.all([
      page.waitForEvent('requestfinished', (r) => r.url().endsWith('/pdf') && r.method() === 'GET'),
      nut(page, 'Xem PDF').click(),
    ]);
    const phanHoi = (await yeuCau.response())!;
    expect(phanHoi.status()).toBe(200);
    expect(phanHoi.headers()['content-type']).toContain('application/pdf');
    await expect(page.getByRole('alert').filter({ hasText: 'PDF' })).toHaveCount(0);
    for (const p of page.context().pages()) if (p !== page) await p.close();

    // Bị ngắt giữa chừng (như trình tải file giành lấy): báo bằng tiếng Việt.
    await page.route('**/pdf', (r) => r.abort());
    await nut(page, 'Xem PDF').click();
    await expect(
      page.getByRole('alert').filter({ hasText: 'Không nhận được file PDF' }),
    ).toBeVisible();
    await page.unroute('**/pdf');
  });

  await test.step('khách đồng ý trên trang công khai', async () => {
    const khach = await browser.newContext();
    const trang = await khach.newPage();
    await trang.goto(linkKhach);
    await expect(trang.getByRole('heading', { name: /Báo giá/ })).toBeVisible();
    await o(trang, 'Họ tên người phản hồi').fill('Nguyễn Văn Thử');
    await nut(trang, 'Gửi phản hồi').click();
    await expect(trang.getByText('Đã ghi nhận phản hồi')).toBeVisible();
    await khach.close();
  });

  await test.step('chấp nhận báo giá', async () => {
    await page.goto(baoGiaUrl);
    await expect(page.getByText(nhan('TT_BG', 'khach_dong_y'), { exact: true })).toBeVisible();
    await nut(page, 'Chấp nhận').click();
    await nut(hop(page, 'Chấp nhận báo giá'), 'Xác nhận chấp nhận').click();
    await page.getByRole('link', { name: /^Đơn hàng DH/ }).click();
    await expect(page.getByRole('heading', { level: 1, name: /^Đơn hàng DH/ })).toBeVisible();
  });
  const donUrl = page.url();

  await test.step('soạn báo giá cho khách đã có: thông tin điền sẵn', async () => {
    await page.getByRole('link', { name: tenKhach }).click();
    await page.getByRole('link', { name: 'Tạo báo giá' }).click();
    await expect(chon(page, 'Khách hàng').locator('option:checked')).toContainText(tenKhach);
    await expect(o(page, 'Tên khách trên báo giá')).toHaveValue(tenKhach);
    await expect(o(page, 'Số điện thoại')).not.toHaveValue('');
    await page.goto(donUrl);
  });

  await test.step('thu đủ tiền', async () => {
    await nut(page, 'Ghi nhận thu tiền').click();
    await nut(hop(page, 'Ghi nhận thu tiền'), 'Ghi phiếu thu').click();
    await expect(page.getByText(nhan('TT_TT_DON', 'da_thanh_toan'), { exact: true })).toBeVisible();
    await expect(the(page, 'Phiếu thu, chi').getByRole('row')).toHaveCount(2);
  });

  await test.step('tạo dự án từ đơn, việc sinh theo mẫu', async () => {
    await nut(page, 'Tạo dự án').click();
    const h = hop(page, 'Tạo dự án');
    await chon(h, 'Loại dự án').selectOption(LOAI_DU_AN);
    await nut(h, 'Tạo dự án').click();
    await expect(page).toHaveURL(/\/projects\/[0-9a-f-]{36}$/);
    // Mỗi việc có hai link: trong bảng và trong dòng thời gian.
    const bang = page.getByRole('table');
    for (const ten of BUOC) await expect(bang.getByRole('link', { name: ten })).toBeVisible();
  });
  const duAnUrl = page.url();

  await test.step('làm xong từng việc theo thứ tự bước', async () => {
    for (const ten of BUOC) {
      await page.goto(duAnUrl);
      await page.getByRole('table').getByRole('link', { name: ten }).click();
      await expect(page.getByRole('heading', { level: 1, name: ten })).toBeVisible();
      const dauMuc = the(page, 'Đầu mục kiểm tra').getByRole('checkbox');
      await expect(dauMuc.first()).toBeVisible();
      for (const muc of await dauMuc.all()) {
        // Ô chỉ đổi sau khi máy chủ ghi xong nên không dùng `check()`.
        await muc.click();
        await expect(muc).toBeChecked();
        await expect(muc).toBeEnabled();
      }
      await chon(page, 'Trạng thái mới').selectOption('hoan_thanh');
      await nut(page, 'Cập nhật trạng thái').click();
      await expect(
        the(page, 'Thông tin')
          .locator('.nhan')
          .getByText(nhan('TT_CV', 'hoan_thanh'), { exact: true }),
      ).toBeVisible();
    }
  });

  await test.step('hoàn thành dự án, đơn hoàn thành theo', async () => {
    await page.goto(duAnUrl);
    await expect(page.getByText(`${BUOC.length}/${BUOC.length} việc (100%)`)).toBeVisible();
    await chon(page, 'Trạng thái mới').selectOption('hoan_thanh');
    await nut(page, 'Cập nhật trạng thái').click();
    await expect(
      the(page, 'Thông tin')
        .locator('.nhan')
        .getByText(nhan('TT_DA', 'hoan_thanh'), { exact: true }),
    ).toBeVisible();
    await page.goto(donUrl);
    await expect(
      the(page, 'Thông tin')
        .locator('.nhan')
        .getByText(nhan('TT_DON', 'hoan_thanh'), { exact: true }),
    ).toBeVisible();
  });

  await test.step('chuông thông báo mở được', async () => {
    await page.getByRole('button', { name: /^Thông báo, \d+ chưa đọc$/ }).click();
    await expect(page.getByRole('heading', { name: 'Thông báo' })).toBeVisible();
  });
});

test('báo giá đổi sau khi khách mở trang thì khách phải xem lại', async ({ page, browser }) => {
  await dangNhap(page);
  await page.goto('/quotes/new');
  await o(page, 'Tên khách trên báo giá').fill('Khách thử bản cũ');
  await dienBaoGia(page);
  const link = await guiKhach(page);

  const khach = await browser.newContext();
  const trang = await khach.newPage();
  await trang.goto(link);
  await o(trang, 'Họ tên người phản hồi').fill('Trần Thị Thử');

  await nut(page, 'Sửa').click();
  const h = hop(page, 'Sửa báo giá');
  await o(h, 'Lời mở đầu').fill('Giá đã điều chỉnh');
  await nut(h, 'Lưu báo giá').click();
  await expect(h).toBeHidden();

  await nut(trang, 'Gửi phản hồi').click();
  await expect(trang.getByRole('alert').filter({ hasText: 'vừa được cập nhật' })).toBeVisible();
  await expect(trang.getByText('Giá đã điều chỉnh')).toBeVisible();
  await nut(trang, 'Gửi phản hồi').click();
  await expect(trang.getByText('Đã ghi nhận phản hồi')).toBeVisible();
  await khach.close();
});

test('chỉ có dịch vụ định kỳ thì chấp nhận không tạo đơn và web nói rõ', async ({ page }) => {
  await dangNhap(page);
  await page.goto('/quotes/new');
  await o(page, 'Tên khách trên báo giá').fill(`Khách thử định kỳ ${Date.now()}`);
  // Danh mục giả để mã này là NCC thu mà chưa có NCC: chọn công ty bán ('').
  await dienBaoGia(page, DICH_VU_DINH_KY, '');
  await nut(page, 'Chấp nhận').click();
  await nut(hop(page, 'Chấp nhận báo giá'), 'Xác nhận chấp nhận').click();
  await expect(page.getByRole('note')).toContainText('không có đơn hàng đi kèm');
  await expect(page.getByRole('link', { name: /^Đơn hàng DH/ })).toHaveCount(0);
});
