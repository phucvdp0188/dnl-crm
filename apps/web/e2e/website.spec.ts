/** S66: Cài đặt → Website. Yêu cầu của plugin được ký giả tại đây, chỉ gửi tới API trên máy. */
import { createHmac, randomBytes } from 'node:crypto';
import { expect, test, type APIRequestContext } from '@playwright/test';
import { chon, dangNhap, kiemDienThoai, nut, o, the } from './ho-tro';

// Cùng khóa giả với api-server.mjs.
const KHOA = 'khoa-web-gia-chi-de-e2e-khong-dung-that';
const DICH = 'http://localhost:3001/v1/integrations/wordpress';

let lan = 0;
async function goiPlugin(request: APIRequestContext, noiDung: Record<string, unknown>) {
  // Lùi mỗi lần một giây: hai yêu cầu giống hệt nhau bị coi là gửi lặp.
  const ts = Math.floor(Date.now() / 1000) - lan++;
  const payload = JSON.stringify(noiDung);
  const sig = createHmac('sha256', KHOA).update(`${ts}.${payload}`).digest('hex');
  const res = await request.post(DICH, { data: { ts, payload, sig } });
  return (await res.json()) as { ok: boolean; error?: string };
}

test('Website: trạng thái, lead, người nhận, bật tắt', async ({ page, request }, info) => {
  await dangNhap(page);
  await page.goto('/settings/website');
  const ketNoi = the(page, 'Kết nối website');
  const so = (ten: string) =>
    ketNoi.locator('dt').filter({ hasText: ten }).locator('xpath=following-sibling::dd[1]');

  await expect(o(page, 'Địa chỉ app')).toHaveValue(
    'http://localhost:3000/v1/integrations/wordpress',
  );
  await expect(so('Khóa kết nối')).toHaveText('Đã cấu hình trên máy chủ');
  expect(await page.content()).not.toContain(KHOA);

  const tong = Number(await so('Tổng từ website').innerText());
  expect(await goiPlugin(request, { action: 'ping' })).toMatchObject({ ok: true });
  expect(
    await goiPlugin(request, {
      action: 'lead',
      ref: `e2e-${randomBytes(6).toString('hex')}`,
      nguon: 'e2e',
      ten: 'Khách Thử Website',
      sdt: '0900000099',
      noiDung: 'Dữ liệu giả',
      ip: '203.0.113.10',
    }),
  ).toMatchObject({ ok: true });
  await page.reload();
  await expect(so('Tổng từ website')).toHaveText(String(tong + 1));
  await expect(so('Lần gọi cuối')).toHaveText(/\d{2}\/\d{2}\/\d{4}/);

  // Đổi người nhận và tắt, rồi trả lại: database dùng chung cho mọi spec.
  const nhanKhach = the(page, 'Nhận khách');
  const nguoi = chon(page, 'Người nhận khách');
  const bat = nhanKhach.getByRole('checkbox', { name: 'Nhận khách từ website' });
  const luu = nut(page, 'Lưu');
  await expect(luu).toBeDisabled();
  await expect.poll(() => nguoi.locator('option').count()).toBeGreaterThan(2);
  const cu = await nguoi.inputValue();
  const khac = nguoi.locator('option').nth(2);
  const ten = await khac.innerText();
  const id = (await khac.getAttribute('value'))!;
  await nguoi.selectOption(id === cu ? { index: 1 } : id);
  await bat.uncheck();
  await luu.click();
  await expect(nhanKhach.getByRole('status')).toHaveText('Đã lưu.');
  await expect(so('Trạng thái')).toHaveText('Đang tắt');
  if (id !== cu) await expect(nhanKhach.getByText(`Khách mới đang về: ${ten}.`)).toBeVisible();
  expect(await goiPlugin(request, { action: 'ping' })).toMatchObject({
    ok: false,
    error: expect.stringContaining('tắt'),
  });

  await nguoi.selectOption(cu);
  await bat.check();
  await luu.click();
  await expect(so('Trạng thái')).toHaveText('Đang nhận khách');
  await page.reload();
  await expect(nguoi).toHaveValue(cu);
  await expect(bat).toBeChecked();
  await kiemDienThoai(page, info, 'cai-dat-website');
});
