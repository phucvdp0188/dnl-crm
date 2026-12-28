/** S125 (K35c): chiến dịch ZNS (menu 07) trên Zalo giả. Vòng gửi tắt khi `NODE_ENV=test`: không tin nào đi. */
import { expect, test, type Page } from '@playwright/test';
import {
  Api,
  API_URL,
  chon,
  dangNhap,
  dangNhapBang,
  hop,
  kiemDienThoai,
  nut,
  o,
  the,
} from './ho-tro';

async function noiZalo(page: Page, admin: Api) {
  if ((await admin.goi('GET', '/v1/integrations/zalo')).body.da_ket_noi) return;
  await page.route('https://oauth.zaloapp.com/**', async (route) => {
    const state = new URL(route.request().url()).searchParams.get('state')!;
    const dich = `${API_URL}/v1/integrations/zalo/oauth/callback?code=ma-gia&oa_id=1000000000000000001&state=${state}`;
    await route.fulfill({
      contentType: 'text/html',
      body: `<script>location.replace(${JSON.stringify(dich)})</script>`,
    });
  });
  await page.goto('/settings/zalo');
  await nut(page, 'Kết nối Zalo OA').click();
  await expect(page.getByText('Đã kết nối Zalo OA.')).toBeVisible();
}

test('ZNS: cài đặt, soạn, duyệt chéo, dừng, gửi thử, báo cáo, khách từ chối', async ({
  page,
  browser,
  playwright,
}, info) => {
  const hau = String(Date.now()).slice(-7);
  const admin = await Api.dangNhap(playwright, 'admin');
  const cu = (await admin.goi('GET', '/v1/zns/settings')).body;
  const maMau = `E2E${hau}`;
  const tenCd = `Chiến dịch e2e ${hau}`;
  await dangNhap(page);
  await noiZalo(page, admin);

  try {
    // Cài đặt: nới ngân sách và giờ gửi, thêm mẫu có đơn giá.
    await page.goto('/settings/zns');
    await o(page, 'Ngân sách tháng (đ)').fill('100000000');
    await o(page, 'Phần cho chiến dịch (đ)').fill('50000000');
    await o(page, 'Trần chi mỗi ngày (đ)').fill('50000000');
    await page.getByLabel('Gửi từ giờ').fill('00:00');
    await page.getByLabel('Gửi đến giờ').fill('23:59');
    await nut(page, 'Lưu cài đặt ZNS').click();
    await expect(page.getByText('Đã lưu cài đặt ZNS.')).toBeVisible();
    // Bật vòng gửi phải hỏi lại; bấm Thôi thì không lưu.
    await page.getByRole('checkbox', { name: /Bật vòng gửi/ }).check();
    await nut(page, 'Lưu cài đặt ZNS').click();
    await expect(hop(page, 'Xác nhận bật')).toContainText('có phí');
    await nut(hop(page, 'Xác nhận bật'), 'Thôi').click();
    expect((await admin.goi('GET', '/v1/zns/settings')).body.vong_gui).toBe(cu.vong_gui);

    await nut(page, 'Thêm mẫu tay').click();
    const them = hop(page, 'Thêm mẫu ZNS');
    await o(them, 'Mã mẫu (template_id)').fill(maMau);
    await o(them, 'Tên mẫu').fill(`Mẫu e2e ${hau}`);
    await o(them, 'Đơn giá (đ/tin)').fill('250');
    await nut(them, 'Thêm mẫu').click();
    await expect(page.getByRole('row').filter({ hasText: maMau })).toContainText('250');
    // Mẫu thêm tay chưa có tham số: khai ở hộp sửa mẫu.
    await nut(page.getByRole('row').filter({ hasText: maMau }), 'Sửa').click();
    const suaMau = page.getByRole('dialog');
    await o(suaMau, 'Tham số mới').fill('loi_chuc');
    await nut(suaMau, 'Thêm tham số').click();
    await nut(suaMau, 'Lưu mẫu').click();
    await expect(suaMau).toBeHidden();
    await kiemDienThoai(page, info, 'cai-dat-zns');

    // Quản lý soạn: phải xem trước mới lưu được.
    const ngoai = await browser.newContext();
    const ql = await ngoai.newPage();
    await dangNhapBang(ql, 'nv002');
    await ql.goto('/zns/new');
    await o(ql, 'Tên chiến dịch').fill(tenCd);
    await chon(ql, 'Mẫu ZNS').selectOption(maMau);
    await o(ql, 'Tham số loi_chuc').fill('Chúc mừng năm mới');
    await expect(nut(ql, 'Lưu nháp')).toBeDisabled();
    await nut(ql, 'Xem trước người nhận và chi phí').click();
    const xem = the(ql, 'Xem trước');
    await expect(xem).toContainText('Nhận ZNS có phí');
    await expect(xem).toContainText('Loại khách đã từ chối tin quảng bá ZNS');
    await expect(xem).toContainText('Chúc mừng năm mới');
    await expect(xem).toContainText('Hạn mức Zalo hôm nay');
    await expect(xem).toContainText('còn 480 / 500 tin');
    await kiemDienThoai(ql, info, 'zns-soan');
    await nut(ql, 'Lưu nháp').click();
    await expect(ql.getByRole('heading', { level: 1, name: tenCd })).toBeVisible();
    const duong = new URL(ql.url()).pathname;
    await nut(ql, 'Gửi duyệt').click();
    const hopGui = ql.getByRole('dialog');
    await expect(hopGui).toContainText('tin ZNS có phí');
    await nut(hopGui, 'Gửi cho người duyệt').click();
    await expect(ql.getByText('Chờ duyệt', { exact: true })).toBeVisible();
    await expect(nut(ql, 'Duyệt')).toHaveCount(0);
    await ngoai.close();

    // Admin: thông báo mở danh sách, rồi duyệt, dừng, tiếp tục.
    await page.goto('/');
    await page.getByRole('button', { name: /^Thông báo, / }).click();
    await page
      .getByRole('button', { name: new RegExp(`Duyệt chiến dịch ZNS: ${tenCd}`) })
      .first()
      .click();
    await expect(page.getByRole('heading', { level: 1, name: 'Chiến dịch ZNS' })).toBeVisible();
    await expect(page.getByRole('row').filter({ hasText: tenCd })).toContainText('Chờ duyệt');
    await kiemDienThoai(page, info, 'zns-danh-sach');
    await page.goto(duong);
    await nut(page, 'Duyệt').click();
    const hopDuyet = page.getByRole('dialog');
    await expect(hopDuyet).toContainText('tin ZNS có phí');
    await expect(hopDuyet).toContainText('Vòng gửi chiến dịch đang tắt');
    await expect(hopDuyet).toContainText('Hạn mức Zalo hôm nay: Đủ (còn 480 / 500 tin)');
    await nut(hopDuyet, 'Duyệt và cho gửi').click();
    await expect(page.getByText('Đã duyệt', { exact: true })).toBeVisible();
    await nut(page, 'Dừng gửi').click();
    await nut(page.getByRole('dialog'), 'Dừng và hủy tin chưa gửi').click();
    await expect(page.getByText('Dừng', { exact: true })).toBeVisible();
    await nut(page, 'Tiếp tục').click();
    const hopTiep = page.getByRole('dialog');
    await expect(hopTiep).toContainText('tin ZNS có phí');
    await nut(hopTiep, 'Tiếp tục gửi').click();
    await expect(page.getByText('Đang gửi', { exact: true })).toBeVisible();
    await nut(page, 'Dừng gửi').click();
    await nut(page.getByRole('dialog'), 'Dừng và hủy tin chưa gửi').click();
    await expect(page.getByText('Dừng', { exact: true })).toBeVisible();
    await kiemDienThoai(page, info, 'zns-chi-tiet');

    // Gửi thử: phải nhập số; tin chỉ vào hàng đợi.
    await nut(page, 'Gửi thử').click();
    const thu = page.getByRole('dialog');
    await expect(thu).toContainText('250 đ');
    await expect(nut(thu, 'Gửi thử một tin')).toBeDisabled();
    await o(thu, 'Số điện thoại nhận tin thử').fill('0900000001');
    await nut(thu, 'Gửi thử một tin').click();
    await expect(thu).toContainText('Đã xếp hàng gửi tin thử, chi phí 250 đ');
    await nut(thu, 'Đóng').click();
    // Nhật ký từng tin: có tin thử, không có số điện thoại.
    const nhatKy = the(page, 'Nhật ký gửi');
    await expect(nhatKy.getByRole('row').filter({ hasText: 'Gửi thử' })).toContainText('250 đ');
    await expect(nhatKy).not.toContainText('0900000001');
    await kiemDienThoai(page, info, 'zns-nhat-ky');

    await page.goto('/zns/report');
    await expect(page.getByRole('row').filter({ hasText: tenCd })).toContainText('250 đ');
    await kiemDienThoai(page, info, 'zns-bao-cao');

    // Khách từ chối trên hồ sơ thì số bị loại của chiến dịch tăng một.
    const biLoai = async () =>
      (await admin.goi('POST', '/v1/zns/campaigns:preview', { template_id: maMau })).body.thong_ke
        .loai_tru as number;
    const taoKhach = await admin.goi('POST', '/v1/customers', {
      ten_dn: `Khách ZNS ${hau}`,
      trang_thai: 'dang_hop_tac',
    });
    expect(taoKhach.status, JSON.stringify(taoKhach.body)).toBe(201);
    const truoc = await biLoai();
    await page.goto(`/customers/${taoKhach.body.id}`);
    await nut(page, 'Sửa').first().click();
    const sua = hop(page, 'Sửa khách hàng');
    await chon(sua, 'Từ chối tin quảng bá ZNS').selectOption('true');
    await nut(sua, 'Lưu').click();
    await expect(page.getByText('Khách từ chối nhận')).toBeVisible();
    expect(await biLoai()).toBe(truoc + 1);
  } finally {
    // Trả cài đặt về như cũ cho các spec sau.
    const { ngan_sach, chien_dich, tran_ngay, gio_tu, gio_den } = cu;
    await admin.goi('PATCH', '/v1/zns/settings', {
      ngan_sach,
      chien_dich,
      tran_ngay,
      gio_tu,
      gio_den,
    });
    await admin.dong();
  }
});
