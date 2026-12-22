/** S44: cài đặt Zalo, hộp chờ gán, mã liên kết và theo dõi tin đi, trên Zalo giả và hộp thư giả. */
import { expect, test, type Page } from '@playwright/test';
import { Api, API_URL, chon, dangNhap, hop, kiemDienThoai, nut, o, sqlE2e } from './ho-tro';

async function giaLapCapQuyen(page: Page) {
  // Trang cấp quyền của Zalo được thay bằng trang gọi thẳng callback của API.
  await page.route('https://oauth.zaloapp.com/**', async (route) => {
    const state = new URL(route.request().url()).searchParams.get('state')!;
    const dich = `${API_URL}/v1/integrations/zalo/oauth/callback?code=ma-gia&oa_id=1000000000000000001&state=${state}`;
    await route.fulfill({
      contentType: 'text/html',
      body: `<script>location.replace(${JSON.stringify(dich)})</script>`,
    });
  });
}

test('Zalo: kết nối OA giả, gán người nhắn, đổi mã, gỡ liên kết', async ({
  page,
  playwright,
}, info) => {
  const admin = await Api.dangNhap(playwright, 'admin');
  let khach: { id: string; code: string } | undefined;
  let nguoi: { lien_he_id: string; ho_ten: string } | undefined;
  for (const k of await admin.tatCa('/v1/customers')) {
    const d = (await admin.goi('GET', `/v1/customers/${k.id}`)).body;
    if (d.lien_he.length) {
      [khach, nguoi] = [k, d.lien_he[0]];
      break;
    }
  }
  await admin.dong();
  expect(khach, 'dữ liệu giả cần một khách có người liên hệ').toBeTruthy();

  await dangNhap(page);

  await giaLapCapQuyen(page);
  await page.goto('/settings/zalo');
  await expect(page.getByText('Chưa kết nối', { exact: true })).toBeVisible();
  await nut(page, 'Kết nối Zalo OA').click();
  await expect(page).toHaveURL(/\/settings\/zalo\?ket-qua=thanh-cong$/);
  await expect(page.getByText('Đã kết nối Zalo OA.')).toBeVisible();
  await expect(page.getByText('Đã kết nối', { exact: true })).toBeVisible();
  await nut(page, 'Thử kết nối').click();
  await expect(page.getByText('Kết nối được: OA giả.')).toBeVisible();
  await kiemDienThoai(page, info, 'cai-dat-zalo');

  // Khách nhắn vào OA: ghi thẳng sự kiện đã xử lý (webhook và vòng xử lý có test tích hợp ở API).
  await sqlE2e(
    `insert into crm.zalo_su_kien (code, ma_ngoai, nguon, uid, loai, noi_dung, luc_gui, trang_thai)
     values ('ZS900001', 'z:e2e-1', 'webhook', $1, 'user_send_text', 'Tin thử e2e', now(), 'chua_lien_ket')`,
    [String(Date.now())],
  );
  const dong = page.getByRole('row').filter({ hasText: 'Tin thử e2e' });
  await page.goto('/zalo-inbox');
  await expect(dong).toBeVisible();
  await kiemDienThoai(page, info, 'hop-zalo');

  await nut(dong, 'Gán').click();
  const hopGan = page.getByRole('dialog');
  await hopGan.getByRole('searchbox', { name: 'Tìm khách hàng' }).fill(khach!.code);
  await expect(chon(hopGan, 'Khách hàng').locator(`option[value="${khach!.id}"]`)).toBeAttached();
  await chon(hopGan, 'Khách hàng').selectOption(khach!.id);
  await chon(hopGan, 'Người liên hệ').selectOption(nguoi!.lien_he_id);
  await kiemDienThoai(page, info, 'gan-zalo');
  await nut(hopGan, 'Gán').click();
  await expect(page.getByText(/Đã gán, chuyển 1 tin/)).toBeVisible();
  await expect(dong).toHaveCount(0);

  // Trạng thái, đổi mã và gỡ trên hồ sơ khách.
  await page.goto(`/customers/${khach!.id}`);
  await page
    .getByRole('row')
    .filter({ hasText: nguoi!.ho_ten })
    .getByRole('button', { name: 'Zalo', exact: true })
    .click();
  const hopZalo = hop(page, `Zalo của ${nguoi!.ho_ten}`);
  await expect(hopZalo.getByText('Đã liên kết', { exact: true })).toBeVisible();
  await expect(hopZalo.getByText(/Đang mở, còn \d+ giờ/)).toBeVisible();
  const ma = o(hopZalo, 'Mã liên kết');
  const maCu = await ma.inputValue();
  expect(maCu).toMatch(/-LH-\d{6}$/);
  await nut(hopZalo, 'Đổi mã').click();
  await nut(hopZalo, 'Cấp mã mới').click();
  await expect(ma).not.toHaveValue(maCu);
  await kiemDienThoai(page, info, 'ma-zalo');
  await nut(hopZalo, 'Gỡ Zalo').click();
  await nut(hopZalo, 'Gỡ liên kết').click();
  await expect(hopZalo.getByText('Chưa liên kết', { exact: true })).toBeVisible();

  // Cùng khối đó ở trang người liên hệ.
  await page.goto(`/contacts/${nguoi!.lien_he_id}`);
  await expect(o(page, 'Mã liên kết')).toHaveValue(/-LH-\d{6}$/);
});

/** Chèn tin lỗi: luồng thật không tạo được lỗi với hộp thư giả. */
async function chenTin(tin: [code: string, kenh: string, trangThai: string][]) {
  for (const [code, kenh, trangThai] of tin) {
    await sqlE2e(
      `insert into sys.tin_di (code, kenh, loai, den, noi_dung, trang_thai, so_lan, lan_cuoi, ket_qua_ma)
       values ($1, $2, 'thu_he_thong', 'khach@vi-du.test', $3, $4, 1, now(), 'smtp_550')`,
      [code, kenh, JSON.stringify({ tieu_de: `Thư ${code}`, text: 'Nội dung giả' }), trangThai],
    );
  }
}

test('Tin đi: lọc và gửi lại tin lỗi, tin không rõ', async ({ page }, info) => {
  await chenTin([
    ['TD900001', 'email', 'loi'],
    ['TD900002', 'email', 'khong_ro'],
    ['TD900003', 'zalo_tu_van', 'loi'],
  ]);
  await dangNhap(page);
  await page.goto('/settings/outbox');
  const dong = (code: string) => page.getByRole('row').filter({ hasText: code });
  await expect(dong('TD900001')).toBeVisible();

  const loc = page.getByRole('group', { name: 'Trạng thái', exact: true });
  await nut(loc, 'Lỗi').click();
  await expect(dong('TD900002')).toHaveCount(0);
  await expect(dong('TD900001')).toBeVisible();
  await expect(nut(dong('TD900003'), 'Gửi lại')).toBeVisible();
  await chon(page, 'Kênh').selectOption('zalo_tu_van');
  await expect(dong('TD900001')).toHaveCount(0);
  await chon(page, 'Kênh').selectOption('');

  await nut(loc, 'Không rõ đã gửi').click();
  await kiemDienThoai(page, info, 'tin-di');
  await nut(dong('TD900002'), 'Gửi lại').click();
  const h = hop(page, 'Gửi lại TD900002');
  await expect(h.getByText(/hai tin/)).toBeVisible();
  await nut(h, 'Xác nhận gửi lại').click();
  await expect(dong('TD900002')).toHaveCount(0);
  await nut(loc, 'Tất cả').click();
  await expect(dong('TD900002')).toContainText(/Chờ gửi|Đang gửi|Đã gửi/);
});

test('Tin đi: gửi lại tin Zalo, người nhận không còn thì bị từ chối', async ({
  page,
  playwright,
}, info) => {
  const admin = await Api.dangNhap(playwright, 'admin');
  let dich: { khachId: string; lienHeId: string } | undefined;
  for (const k of await admin.tatCa('/v1/customers')) {
    const d = (await admin.goi('GET', `/v1/customers/${k.id}`)).body;
    if (d.lien_he.length) {
      dich = { khachId: k.id, lienHeId: d.lien_he[0].lien_he_id };
      break;
    }
  }
  expect(dich, 'dữ liệu giả cần một khách có người liên hệ').toBeTruthy();

  await dangNhap(page);
  // Test chạy riêng cũng được: chưa kết nối thì kết nối OA giả.
  if (!(await admin.goi('GET', '/v1/integrations/zalo')).body.da_ket_noi) {
    await giaLapCapQuyen(page);
    await page.goto('/settings/zalo');
    await nut(page, 'Kết nối Zalo OA').click();
    await expect(page.getByText('Đã kết nối Zalo OA.')).toBeVisible();
  }
  await admin.dong();

  // Người liên hệ đang mở cửa sổ tư vấn.
  const uid = `77${Date.now()}`;
  await sqlE2e(
    `update crm.lien_he set zalo_uid = $1, zalo_tuong_tac_cuoi = now(), zalo_uu_tien_email = false where id = $2`,
    [uid, dich!.lienHeId],
  );
  // Người liên hệ chọn "Chỉ Email" thì không gửi lại được qua Zalo.
  await sqlE2e(
    `update crm.kh_lien_he set kenh_tin = null where khach_hang_id = $1 and lien_he_id = $2`,
    [dich!.khachId, dich!.lienHeId],
  );
  for (const [code, den] of [
    ['TD900011', uid],
    ['TD900012', `${uid}9`],
  ]) {
    await sqlE2e(
      `insert into sys.tin_di (code, kenh, loai, den, noi_dung, trang_thai, so_lan, lan_cuoi, ket_qua_ma,
                               khach_hang_id, lien_he_id)
       values ($1, 'zalo_tu_van', 'chungTu', $2, $3, 'loi', 1, now(), 'zalo_n213', $4, $5)`,
      [code, den, JSON.stringify({ text: 'Tin giả' }), dich!.khachId, dich!.lienHeId],
    );
  }

  await page.goto('/settings/outbox');
  const dong = (code: string) => page.getByRole('row').filter({ hasText: code });

  await nut(dong('TD900012'), 'Gửi lại').click();
  const tuChoi = hop(page, 'Gửi lại TD900012');
  await nut(tuChoi, 'Xác nhận gửi lại').click();
  await expect(tuChoi.getByRole('alert')).toContainText('Người nhận không còn thuộc khách này');
  await kiemDienThoai(page, info, 'gui-lai-zalo-tu-choi');
  await nut(tuChoi, 'Hủy').click();
  await expect(dong('TD900012')).toContainText('Lỗi');

  await nut(dong('TD900011'), 'Gửi lại').click();
  await nut(hop(page, 'Gửi lại TD900011'), 'Xác nhận gửi lại').click();
  await expect(dong('TD900011')).toContainText('Chờ gửi');
});
