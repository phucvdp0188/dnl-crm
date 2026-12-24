/**
 * K19: đối tác, người giới thiệu, hoa hồng, khách gửi đối tác trên API thật (dữ liệu giả).
 * Luồng tiền: chi trả đối tác; khách trả đơn, NCC xác nhận, nhận hoa hồng NCC; chốt và chi hoa hồng
 * người giới thiệu.
 */
import { expect, test } from '@playwright/test';
import {
  Api,
  chon,
  DICH_VU,
  dangNhap,
  dangNhapBang,
  hop,
  kiemDienThoai,
  nut,
  o,
  the,
  UNG_VIEN,
} from './ho-tro';

const h1 = (page: import('@playwright/test').Page) => page.getByRole('heading', { level: 1 });

test('đối tác, người giới thiệu, hoa hồng', async ({ page, playwright }, info) => {
  const admin = await Api.dangNhap(playwright, 'admin');
  await dangNhap(page);
  const dau = Date.now() % 1_000_000;
  const tenDt = `NCC e2e ${dau}`;
  const tenNgt = `Giới thiệu e2e ${dau}`;

  // Đối tác: tạo, chi trả.
  await page.goto('/partners');
  await nut(page, 'Thêm đối tác').click();
  const fDt = hop(page, 'Thêm đối tác');
  await o(fDt, 'Tên đối tác *').or(o(fDt, 'Tên đối tác')).fill(tenDt);
  await nut(fDt, 'Thêm đối tác').click();
  await expect(h1(page)).toHaveText(tenDt);
  const duongDt = new URL(page.url()).pathname;
  const idDt = duongDt.split('/').pop()!;
  const maDt = (await admin.goi('GET', `/v1/partners/${idDt}`)).body.code as string;

  await nut(page, 'Chi trả').click();
  const fChi = hop(page, 'Phiếu chi trả đối tác');
  await fChi.getByLabel('Số tiền (₫)').fill('150.000');
  await nut(fChi, 'Lập phiếu').click();
  await expect(fChi).toBeHidden();
  await expect(the(page, 'Phiếu chi trả')).toContainText('150.000');

  // Người giới thiệu: tạo với tỷ lệ 10%.
  await page.goto('/referrers');
  await nut(page, 'Thêm người giới thiệu').click();
  const fNgt = hop(page, 'Thêm người giới thiệu');
  await o(fNgt, 'Họ tên *').or(o(fNgt, 'Họ tên')).fill(tenNgt);
  await o(fNgt, 'Số điện thoại').fill(`0911${String(dau).padStart(6, '0')}`);
  await o(fNgt, 'Tỷ lệ hoa hồng (%)').fill('10');
  await nut(fNgt, 'Thêm người giới thiệu').click();
  await expect(h1(page)).toHaveText(tenNgt);
  const duongNgt = new URL(page.url()).pathname;
  const maNgt = (await admin.goi('GET', `/v1/referrers/${duongNgt.split('/').pop()}`)).body
    .code as string;

  // Đơn có người giới thiệu: một dòng công ty bán, một dòng NCC thu trực tiếp.
  const khach = (await admin.tatCa('/v1/customers'))[0]!;
  const r = await admin.goi('POST', '/v1/orders', {
    khach_hang_id: khach.id,
    ngt_code: maNgt,
    dong: [
      { ma_dv: DICH_VU, so_luong: 1, don_gia: 1_000_000 },
      {
        ma_dv: DICH_VU,
        so_luong: 1,
        don_gia: 500_000,
        cach_ban: 'gioi_thieu_ncc_thu',
        doi_tac_code: maDt,
        hhncc_muc: '100000',
      },
    ],
  });
  expect(r.status, JSON.stringify(r.body)).toBe(201);
  const don = r.body as { id: string; code: string };
  const thu = await admin.goi('POST', `/v1/orders/${don.id}/payments`, {});
  expect(thu.status, JSON.stringify(thu.body)).toBe(201);

  await page.goto(`/orders/${don.id}`);
  await expect(the(page, 'Thông tin')).toContainText(`${tenNgt} (${maNgt})`);
  await nut(page, 'Khách đã trả NCC').click();
  const fXn = hop(page, 'Khách đã trả nhà cung cấp');
  await nut(fXn, 'Xác nhận').click();
  await expect(fXn).toBeHidden();
  await expect(the(page, 'Dịch vụ')).toContainText('Đã trả');

  // Nhận hoa hồng NCC.
  await page.goto(duongDt);
  await nut(page, 'Nhận hoa hồng').click();
  const fNhan = hop(page, 'Nhận hoa hồng đối tác trả');
  await fNhan.getByLabel('Số tiền (₫)').fill('100.000');
  await nut(fNhan, 'Ghi nhận').click();
  await expect(fNhan).toBeHidden();
  await expect(the(page, 'Phiếu hoa hồng')).toContainText(don.code);
  await kiemDienThoai(page, info, 'doi-tac-chi-tiet');

  // Chốt kỳ cho đúng người, rồi chi.
  await page.goto(duongNgt);
  await nut(page, 'Chốt hoa hồng').click();
  const fChot = hop(page, `Chốt hoa hồng ${tenNgt}`);
  await nut(fChot, 'Chốt hoa hồng').click();
  await expect(fChot).toBeHidden();
  const bang = the(page, 'Bảng hoa hồng đã chốt');
  await expect(bang).toContainText('Chưa chi');
  await kiemDienThoai(page, info, 'nguoi-gioi-thieu-chi-tiet');

  await page.goto(`/commissions?ngt_code=${maNgt}`);
  await nut(page, 'Chi').click();
  const fTra = page.getByRole('dialog');
  await nut(fTra, 'Lập phiếu chi').click();
  await expect(fTra).toBeHidden();
  await expect(page.getByRole('table')).toContainText('Đã chi');
  await kiemDienThoai(page, info, 'hoa-hong');

  // Chốt lại: không còn khoản.
  await nut(page, 'Chốt kỳ').click();
  const fLai = hop(page, 'Chốt hoa hồng');
  await chon(fLai, 'Người giới thiệu').selectOption(maNgt);
  await nut(fLai, 'Chốt hoa hồng').click();
  await expect(fLai.getByRole('alert')).toContainText(/khoản/);

  // Thêm nhanh từ form khách.
  await page.goto(`/customers/${khach.id}`);
  await nut(page, 'Sửa').click();
  const fKh = page.getByRole('dialog');
  await nut(fKh, 'Thêm người giới thiệu mới').click();
  await o(fKh, 'Họ tên người giới thiệu').fill(`Nhanh ${dau}`);
  await o(fKh, 'SĐT người giới thiệu').fill(`0912${String(dau).padStart(6, '0')}`);
  await nut(fKh, 'Thêm').click();
  await expect(chon(fKh, 'Người giới thiệu').locator('option:checked')).toContainText(
    `Nhanh ${dau}`,
  );

  await page.goto('/partner-referrals');
  await expect(h1(page)).toHaveText('Khách gửi đối tác');
  await kiemDienThoai(page, info, 'khach-gui-doi-tac');
  await page.goto('/partners');
  await kiemDienThoai(page, info, 'doi-tac');
  await page.goto('/referrers');
  await kiemDienThoai(page, info, 'nguoi-gioi-thieu');
  await admin.dong();
});

test('nhân viên không có quyền: không có menu, trang báo lỗi', async ({ page }) => {
  await dangNhapBang(page, UNG_VIEN.NV[0]!);
  const menu = page.getByRole('navigation', { name: 'Menu chính' });
  for (const ten of ['Đối tác', 'Người giới thiệu', 'Hoa hồng']) {
    await expect(menu.getByRole('link', { name: ten, exact: true })).toHaveCount(0);
  }
  await page.goto('/partners');
  await expect(page.getByRole('alert').filter({ hasText: /quyền/ })).toBeVisible();
});
