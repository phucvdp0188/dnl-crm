/** S64: Email khách theo công việc trên hộp thư giả (`EMAIL_CHE_DO=gia`), không gửi gì ra ngoài. */
import { expect, test } from '@playwright/test';
import { Api, chon, dangNhap, hop, kiemDienThoai, nut, o, the } from './ho-tro';

test('Email khách: gửi tay, gửi hàng loạt, cài đặt, mẫu việc, Tin đi', async ({
  page,
  playwright,
}, info) => {
  const api = await Api.dangNhap(playwright, 'admin');
  const ten = `E2E email khách ${Date.now()}`;
  const mau = await api.goi('POST', '/v1/task-templates', {
    ten_viec: ten,
    chu_ky: 'su_vu',
    han_ngay: 3,
    checklist: ['Gửi hóa đơn đầu vào'],
    email_kh_che_do: 'nhan_vien',
    email_kh_tieu_de: 'Nhắc hồ sơ – {{TenKH}}',
    email_kh_noi_dung: 'Kính gửi {{TenKH}},\nCòn thiếu:\n{{ChecklistConLai}}',
  });
  expect(mau.status, JSON.stringify(mau.body)).toBe(201);
  const khach = (await api.tatCa('/v1/customers')).slice(0, 2);
  const viec: { id: string; code: string }[] = [];
  for (const k of khach) {
    const r = await api.goi('POST', '/v1/tasks', { khach_hang_id: k.id, mau_id: mau.body.id });
    expect(r.status, JSON.stringify(r.body)).toBe(201);
    viec.push(r.body);
  }

  await dangNhap(page);

  // Gửi tay, lần hai phải xác nhận.
  await page.goto(`/tasks/${viec[0]!.id}`);
  const email = the(page, 'Email khách');
  await expect(o(email, 'Tiêu đề email')).toHaveValue(/^Nhắc hồ sơ – /);
  await expect(o(email, 'Nội dung email')).toHaveValue(/- Gửi hóa đơn đầu vào/);
  await nut(email, 'Gửi email').click();
  await expect(email.getByRole('status')).toContainText('Đã xếp thư lần 1');
  await expect(email.getByText('Đã gửi 1/3 lần trong tháng')).toBeVisible();
  await expect(o(email, 'Tiêu đề email')).toHaveValue(/^Nhắc lại \(lần 2\): /);
  await nut(email, 'Gửi email').click();
  const xacNhan = hop(page, 'Gửi lại email cho khách');
  await expect(xacNhan).toContainText('mới gửi hôm nay');
  await nut(xacNhan, 'Gửi lần 2').click();
  await expect(email.getByRole('status')).toContainText('Đã xếp thư lần 2');
  await expect(email.getByRole('listitem')).toHaveCount(2);
  await kiemDienThoai(page, info, 'viec-email-khach');

  // Hàng loạt: việc đã gửi bị bỏ qua khi không tick "gửi lại".
  await page.goto('/tasks');
  await page.getByRole('link', { name: 'Gửi email hàng loạt' }).click();
  await chon(page, 'Mẫu việc').selectOption(mau.body.id);
  await page.getByRole('checkbox', { name: `Chọn ${viec[0]!.code}` }).check();
  await page.getByRole('checkbox', { name: `Chọn ${viec[1]!.code}` }).check();
  await nut(page, 'Gửi email (2)').click();
  const loat = hop(page, 'Gửi email hàng loạt');
  await expect(loat).toContainText('1 việc đó được bỏ qua');
  await nut(loat, 'Gửi cho 2 việc').click();
  await expect(loat.getByRole('status')).toContainText('Đã xếp 1 thư vào hàng đợi, bỏ qua 1');
  await expect(loat).toContainText('Tháng này đã gửi 2 lần.');
  await nut(loat, 'Xong').click();
  await expect(nut(page, 'Gửi email (2)')).toHaveCount(0);
  await kiemDienThoai(page, info, 'email-hang-loat');

  // Cài đặt: sửa rồi trả lại vì database dùng chung.
  await page.goto('/settings/task-emails');
  const cho = o(page, 'Số ngày nên chờ giữa hai lần');
  const cu = await cho.inputValue();
  await cho.fill('40');
  await nut(page, 'Lưu cài đặt').click();
  await expect(page.getByRole('alert').filter({ hasText: 'khoảng cho phép' })).toBeVisible();
  await cho.fill('5');
  await nut(page, 'Lưu cài đặt').click();
  await expect(page.getByText('Đã lưu cài đặt.')).toBeVisible();
  await page.reload();
  await expect(cho).toHaveValue('5');
  await cho.fill(cu);
  await nut(page, 'Lưu cài đặt').click();
  await expect(page.getByText('Đã lưu cài đặt.')).toBeVisible();
  await kiemDienThoai(page, info, 'cai-dat-email-khach');

  // Sửa mẫu việc: chèn biến, lưu.
  await page.goto('/task-templates');
  await page.getByRole('row').filter({ hasText: ten }).getByRole('button', { name: 'Sửa' }).click();
  const suaMau = page.getByRole('dialog', { name: /^Sửa mẫu / });
  await chon(suaMau, 'Chèn biến vào nội dung').selectOption('MST');
  await expect(o(suaMau, 'Nội dung email')).toHaveValue(/\{\{MST\}\}/);
  await nut(suaMau, 'Lưu mẫu việc').click();
  await expect(suaMau).toHaveCount(0);
  const sau = (await api.goi('GET', '/v1/task-templates')).body.rows.find(
    (m: { id: string }) => m.id === mau.body.id,
  );
  expect(sau.email_kh_noi_dung).toContain('{{MST}}');

  await page.goto('/settings/outbox');
  await expect(page.getByRole('cell', { name: 'Email khách theo công việc' })).toHaveCount(3);

  // Tắt mẫu để spec khác không thấy.
  await api.goi(
    'PATCH',
    `/v1/task-templates/${mau.body.id}`,
    { kich_hoat: false },
    { 'If-Match': `"${sau.version}"` },
  );
  await api.dong();
});
