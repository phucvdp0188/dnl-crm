import { expect, test, type Page } from '@playwright/test';
import { Api, chon, dangNhap, dangNhapBang, hop, nut, o, the, UNG_VIEN } from './ho-tro';

// K02: trường khách theo loại, dịch vụ, người liên hệ, quyền KH_PHI cấp riêng, lọc, cơ hội.

async function dangXuat(page: Page) {
  await nut(page, 'Đăng xuất').click();
  await expect(page).toHaveURL(/\/login/);
}

const hau = () => Date.now().toString().slice(-6);

test('khách cá nhân: ô theo loại; gắn, sửa, gỡ người liên hệ', async ({ page }) => {
  const ten = `Khách cá nhân ${hau()}`;
  await dangNhap(page);
  await page.goto('/customers');
  await nut(page, 'Thêm khách hàng').click();
  const form = hop(page, 'Thêm khách hàng');
  await expect(o(form, 'Số CCCD')).toHaveCount(0);
  await expect(o(form, 'Chức vụ')).toBeVisible();
  await chon(form, 'Loại khách').selectOption('ca_nhan');
  await expect(o(form, 'Chức vụ')).toHaveCount(0);
  await o(form, 'Họ và tên khách').fill(ten);
  await o(form, 'Số CCCD').fill('001099000123');
  await chon(form, 'Nguồn khách').selectOption('website');
  await chon(form, 'Có lao động').selectOption('false');
  await expect(chon(form, 'Đóng kinh phí công đoàn')).toHaveCount(0);
  await nut(form, 'Lưu').click();
  await expect(page.getByRole('heading', { level: 1, name: ten })).toBeVisible();
  const hoSo = the(page, 'Hồ sơ');
  await expect(hoSo.getByText('001099000123')).toBeVisible();
  await expect(hoSo.getByText('Website')).toBeVisible();

  const lienHe = the(page, 'Người liên hệ');
  const nguoi = `Người liên hệ ${hau()}`;
  await nut(lienHe, 'Gắn người liên hệ').click();
  const gan = hop(page, 'Gắn người liên hệ');
  await o(gan, 'Họ tên người mới').fill(nguoi);
  await o(gan, 'Số điện thoại').fill(`0955${hau()}`);
  await chon(gan, 'Vai trò').fill('Kế toán');
  await nut(gan, 'Lưu').click();
  await expect(gan).toBeHidden();
  const dong = lienHe.getByRole('row', { name: new RegExp(nguoi) });
  await expect(dong).toContainText('Kế toán');
  await expect(dong).toContainText('Đầu mối chính');

  await nut(dong, 'Sửa quan hệ').click();
  const sua = hop(page, `Sửa quan hệ với ${nguoi}`);
  await sua.getByLabel('Nhận thông báo').check();
  await chon(sua, 'Kênh nhận tin').selectOption('Chỉ Email');
  await nut(sua, 'Lưu').click();
  await expect(sua).toBeHidden();
  await expect(dong).toContainText('Chỉ Email');

  await nut(dong, 'Gỡ').click();
  const go = hop(page, `Gỡ ${nguoi}`);
  await nut(go, 'Gỡ').click();
  await expect(lienHe.getByText(nguoi)).toHaveCount(0);
});

test('dịch vụ khách và quyền KH_PHI cấp, thu hồi theo tài khoản', async ({ page, playwright }) => {
  const admin = await Api.dangNhap(playwright, 'admin');
  // Trưởng nhóm có KH_SUA nhưng không có KH_PHI. Chọn người nhìn thấy được dịch vụ của khách mình (mảng của dữ liệu giả là ngẫu nhiên).
  const dichVu = (await admin.goi('GET', '/v1/services')).body.rows as { ma_dv: string }[];
  let nv: Api | undefined;
  let khachId = '';
  let maDv = '';
  for (const ten of UNG_VIEN.TN) {
    const a = await Api.dangNhap(playwright, ten);
    const kh = await admin.goi('POST', '/v1/customers', {
      ten_dn: `Công ty phí ${ten} ${hau()}`,
      nv_phu_trach: a.me.id,
    });
    if (kh.status !== 201) continue;
    for (const d of dichVu) {
      const them = await admin.goi('POST', `/v1/customers/${kh.body.id}/services`, {
        ma_dv: d.ma_dv,
      });
      if (them.status !== 201) continue;
      const thay = (await a.goi('GET', `/v1/customers/${kh.body.id}`)).body.dich_vu ?? [];
      if (thay.length) {
        nv = a;
        khachId = kh.body.id;
        maDv = d.ma_dv;
        break;
      }
    }
    if (nv) break;
  }
  expect(nv, 'cần một trưởng nhóm thấy được dịch vụ').toBeDefined();
  expect(nv!.me.permissions).not.toContain('KH_PHI');

  const moSua = async () => {
    await page.goto(`/customers/${khachId}?tab=dich-vu`);
    await nut(the(page, 'Dịch vụ đang dùng'), 'Sửa').first().click();
    return hop(page, `Sửa dịch vụ ${maDv}`);
  };

  await dangNhapBang(page, nv!.me.username);
  let f = await moSua();
  await expect(o(f, 'Mức phí riêng (₫)')).toBeDisabled();
  await expect(chon(f, 'Chu kỳ thu phí')).toBeDisabled();
  await o(f, 'Ghi chú').fill('ghi chú của trưởng nhóm');
  await nut(f, 'Lưu').click();
  await expect(f).toBeHidden();
  await expect(page.getByText('ghi chú của trưởng nhóm')).toBeVisible();
  await expect(page.getByRole('region', { name: 'Quyền cấp riêng' })).toHaveCount(0);
  await dangXuat(page);

  await dangNhap(page);
  await page.goto(`/users/${nv!.me.id}`);
  const quyen = the(page, 'Quyền cấp riêng');
  await chon(quyen, 'Quyền KH_PHI').selectOption('cap');
  await expect(quyen.getByText('Đang có quyền')).toBeVisible();
  await dangXuat(page);

  await dangNhapBang(page, nv!.me.username);
  f = await moSua();
  await o(f, 'Mức phí riêng (₫)').fill('1.000.000');
  await chon(f, 'Chu kỳ thu phí').selectOption('quy');
  await nut(f, 'Lưu').click();
  await expect(f).toBeHidden();
  const the_dv = the(page, 'Dịch vụ đang dùng');
  await expect(the_dv.getByText('1.000.000 ₫')).toBeVisible();
  await dangXuat(page);

  await dangNhap(page);
  await page.goto(`/users/${nv!.me.id}`);
  await chon(quyen, 'Quyền KH_PHI').selectOption('');
  await expect(quyen.getByText('Không có quyền')).toBeVisible();

  // Kết thúc dịch vụ
  await page.goto(`/customers/${khachId}?tab=dich-vu`);
  await nut(the_dv, 'Kết thúc').first().click();
  await nut(hop(page, `Kết thúc dịch vụ ${maDv}`), 'Kết thúc dịch vụ').click();
  await expect(the_dv.getByRole('cell', { name: 'Kết thúc', exact: true })).toBeVisible();
});

test('lọc khách và tạo cơ hội cho doanh nghiệp có sẵn', async ({ page, playwright }) => {
  const admin = await Api.dangNhap(playwright, 'admin');
  const ten = `Công ty lọc ${hau()}`;
  const kh = await admin.goi('POST', '/v1/customers', {
    ten_dn: ten,
    linh_vuc: 'van_tai',
    nguon_khach: 'zalo',
    trang_thai: 'tam_dung',
  });
  expect(kh.status).toBe(201);

  await dangNhap(page);
  await page.goto('/customers');
  await page.getByRole('searchbox', { name: 'Tìm', exact: true }).fill(ten);
  await chon(page, 'Lĩnh vực').selectOption('van_tai');
  await chon(page, 'Nguồn khách').selectOption('zalo');
  await expect(page.getByRole('link', { name: ten })).toBeVisible();
  await chon(page, 'Lĩnh vực').selectOption('_trong');
  await expect(page.getByRole('link', { name: ten })).toHaveCount(0);

  await page.goto('/leads');
  await nut(page, 'Thêm cơ hội').click();
  const f = hop(page, 'Thêm cơ hội');
  await page.waitForLoadState('networkidle');
  await f.getByRole('searchbox', { name: 'Tìm khách hàng' }).fill(ten);
  await chon(f, 'Khách hàng').selectOption(kh.body.id);
  await expect(o(f, 'Tên doanh nghiệp mới')).toHaveCount(0);
  await f.getByRole('group', { name: 'Dịch vụ quan tâm' }).getByRole('checkbox').first().check();
  await nut(f, 'Tạo cơ hội').click();
  await expect(page.getByRole('link', { name: ten }).first()).toBeVisible();
});
