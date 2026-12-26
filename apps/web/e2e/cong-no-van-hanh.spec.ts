/**
 * Công nợ lát e (S7e-web) trên API thật + dữ liệu giả: đối chiếu và trang công khai, nhắc nợ, gia hạn,
 * rủi ro nợ phí, hiển thị theo vai trò. Số liệu kiểm bằng API sau mỗi thao tác trên giao diện.
 * Nhắc nợ TỰ ĐỘNG không kiểm ở đây: `jobs:daily` chưa có cổng gửi (test tích hợp của API đảm nhận).
 */
import { MA_TRAN_MAC_DINH, type MaVaiTro } from '@dnl/domain';
import { expect, test, type Browser, type Page } from '@playwright/test';
import { Api, dangNhap, dangNhapBang, hop, nut, o, the, UNG_VIEN, type Vai } from './ho-tro';

interface CN {
  id: string;
  khach_hang_id: string;
  con_lai: number;
  han_hieu_luc: string | null;
}

const dongNo = async (api: Api) =>
  (await api.tatCa('/v1/receivables?con_no=true&limit=200')) as unknown as CN[];

const ngayCong = (soNgay: number) =>
  new Date(Date.now() + soNgay * 86_400_000).toISOString().slice(0, 10);

/** Khách có nợ quá hạn lâu nhất trước: chắc chắn trong diện rủi ro và có khoản để nhắc. */
async function khachNoLau(api: Api): Promise<string[]> {
  const nhom = new Map<string, { han: string; tong: number }>();
  for (const r of await dongNo(api)) {
    if (!r.han_hieu_luc || r.han_hieu_luc >= ngayCong(-120)) continue;
    const g = nhom.get(r.khach_hang_id) ?? { han: r.han_hieu_luc, tong: 0 };
    nhom.set(r.khach_hang_id, {
      han: g.han < r.han_hieu_luc ? g.han : r.han_hieu_luc,
      tong: g.tong + r.con_lai,
    });
  }
  return [...nhom.entries()]
    .filter(([, g]) => g.tong >= 1_000_000)
    .sort((a, b) => a[1].han.localeCompare(b[1].han))
    .map(([id]) => id);
}

/** Trang công khai mở trong trình duyệt sạch: không cookie, không phiên. */
async function moCongKhai(browser: Browser, link: string): Promise<Page> {
  const ctx = await browser.newContext({ locale: 'vi-VN', timezoneId: 'Asia/Ho_Chi_Minh' });
  const trang = await ctx.newPage();
  await trang.goto(link);
  return trang;
}

async function guiBienBan(page: Page, nutGui: string, guiLai = false): Promise<string> {
  await nut(page, nutGui).click();
  const h = hop(page, 'Gửi biên bản cho khách');
  if (guiLai) await h.getByLabel('Biên bản đã chốt, đối chiếu lại từ đầu').check();
  await nut(h, 'Cấp link gửi khách').click();
  const o_ = o(h, 'Link xác nhận đối chiếu');
  await expect(o_).toHaveValue(/\/doi-chieu\//);
  const link = await o_.inputValue();
  await h.getByRole('button', { name: 'Đóng' }).click();
  return link;
}

test('đối chiếu: lập, gửi link, khách đồng ý, rồi báo chênh lệch và xử lý', async ({
  page,
  playwright,
  browser,
}) => {
  const api = await Api.dangNhap(playwright, 'admin');
  const khach = (await dongNo(api))[0]!.khach_hang_id;
  await dangNhap(page);
  await page.goto(`/customers/${khach}?tab=cong-no`);
  await nut(page, 'Lập biên bản đối chiếu').click();
  const h = hop(page, 'Lập biên bản đối chiếu');
  await nut(h, 'Xem trước').click();
  await expect(h.getByText('Số dư cuối kỳ')).toBeVisible();
  await nut(h, 'Lập biên bản').click();
  await expect(page).toHaveURL(/\/reconciliations\/[0-9a-f-]{36}$/);
  await expect(page.getByRole('heading', { level: 1, name: /^Đối chiếu / })).toBeVisible();
  const id = page.url().split('/').pop()!;

  const link1 = await guiBienBan(page, 'Gửi khách');
  const kh1 = await moCongKhai(browser, link1);
  await expect(
    kh1.getByRole('heading', { level: 1, name: /^Biên bản đối chiếu công nợ/ }),
  ).toBeVisible();
  await expect(kh1.getByText('Số dư cuối kỳ bằng chữ')).toBeVisible();
  await o(kh1, 'Họ tên người xác nhận').fill('Kế toán khách giả');
  await nut(kh1, 'Gửi xác nhận').click();
  await expect(kh1.getByRole('status')).toContainText('Khách đồng ý');
  expect((await api.goi('GET', `/v1/reconciliations/${id}`)).body.trang_thai).toBe('khach_dong_y');

  // Vòng hai: link cũ bị thu hồi, khách báo chênh lệch.
  await page.reload();
  const link2 = await guiBienBan(page, 'Gửi lại', true);
  expect(link2).not.toBe(link1);
  await kh1.reload();
  await expect(kh1.getByText('Link không đúng')).toBeVisible();
  const kh2 = await moCongKhai(browser, link2);
  await kh2.getByRole('radio', { name: 'Có chênh lệch' }).check();
  await expect(nut(kh2, 'Gửi xác nhận')).toBeDisabled();
  await o(kh2, 'Số dư theo sổ của quý khách (₫)').fill('1.000');
  await kh2.getByLabel('Nội dung chênh lệch').fill('Thiếu một lần chuyển khoản (giả)');
  await nut(kh2, 'Gửi xác nhận').click();
  await expect(kh2.getByRole('status')).toContainText('Có chênh lệch');

  await page.reload();
  await expect(the(page, 'Phản hồi của khách')).toContainText('Thiếu một lần chuyển khoản');
  await nut(page, 'Xử lý chênh lệch').click();
  const x = hop(page, 'Xử lý chênh lệch');
  await x.getByLabel('Cách xử lý').fill('Đã bổ sung phiếu thu và lập biên bản mới');
  await nut(x, 'Lưu cách xử lý').click();
  await expect(x).toBeHidden();
  expect((await api.goi('GET', `/v1/reconciliations/${id}`)).body).toMatchObject({
    trang_thai: 'da_xu_ly',
    kh_so_tien: 1000,
  });

  // Danh sách và thông báo của người lập dẫn về đúng biên bản.
  await page.goto('/reconciliations');
  await expect(page.getByRole('table')).toContainText('Đã xử lý');
  await page.getByRole('button', { name: /^Thông báo/ }).click();
  await page
    .getByRole('button', { name: /Khách báo chênh lệch/ })
    .first()
    .click();
  await expect(page).toHaveURL(new RegExp(`/reconciliations/${id}$`));
  await kh1.context().close();
  await kh2.context().close();
  await api.dong();
});

test('nhắc nợ: soạn thư, ghi hẹn trả, cấu hình mốc', async ({ page, playwright }) => {
  const api = await Api.dangNhap(playwright, 'admin');
  await dangNhap(page);
  await page.goto('/dunning');
  const bang = page.getByRole('table', { name: 'Khách cần đòi nợ' });
  const dong = bang.getByRole('row').nth(1);
  await expect(dong).toBeVisible();
  const khach = (await dong.getByRole('link').getAttribute('href'))!.split('/').pop()!;
  const nhatKy = async () =>
    (await api.goi('GET', `/v1/customers/${khach}/dunning-log`)).body.rows as {
      loai: string;
      hen_tra: string | null;
    }[];

  await nut(dong, 'Nhắc nợ').click();
  let h = hop(page, 'Soạn nhắc nợ');
  await nut(h, 'Soạn thư nhắc').click();
  await expect(h.getByRole('status')).toContainText('Đã ghi nhật ký');
  await expect(h.getByLabel('Nội dung mẫu')).toHaveValue(/Kính gửi/);
  await h.getByRole('button', { name: 'Đóng' }).click();
  expect((await nhatKy())[0]!.loai).toBe('gui_tay');

  await nut(dong, 'Ghi nhật ký').click();
  h = hop(page, 'Ghi nhật ký nhắc nợ');
  const hen = ngayCong(7);
  await h.getByLabel('Ngày khách hẹn trả').fill(hen);
  await h.getByLabel('Nội dung trao đổi').fill('Khách hẹn chuyển khoản (giả)');
  await nut(h, 'Lưu nhật ký').click();
  await expect(h).toBeHidden();
  expect((await nhatKy())[0]).toMatchObject({ loai: 'goi_dien', hen_tra: hen });

  await page.goto(`/customers/${khach}?tab=cong-no`);
  await expect(the(page, 'Nhật ký nhắc nợ')).toContainText('Khách hẹn chuyển khoản');

  await page.goto('/dunning');
  await nut(page, 'Nhắc tự động').click();
  h = hop(page, 'Cấu hình nhắc nợ tự động');
  await o(h, 'Mốc nhắc (số ngày quá hạn)').fill('30, 7, 15');
  await nut(h, 'Lưu cấu hình').click();
  await expect(h).toBeHidden();
  expect((await api.goi('GET', '/v1/settings/dunning')).body.moc).toEqual([7, 15, 30]);
  await api.dong();
});

test('gia hạn: nhân viên đề nghị, người khác duyệt, hạn công nợ đổi', async ({
  page,
  playwright,
  browser,
}) => {
  let ten = '';
  let dong: CN | undefined;
  for (const u of UNG_VIEN.NV) {
    const a = await Api.dangNhap(playwright, u);
    dong = (await dongNo(a))[0];
    await a.dong();
    if (dong) {
      ten = u;
      break;
    }
  }
  expect(dong, 'cần một NV có khách còn nợ').toBeTruthy();

  await dangNhapBang(page, ten);
  await page.goto(`/customers/${dong!.khach_hang_id}?tab=cong-no`);
  await nut(page, 'Đề nghị gia hạn').click();
  const h = hop(page, 'Đề nghị gia hạn thanh toán');
  await h.getByRole('checkbox').first().check();
  const hanMoi = ngayCong(20);
  await h.getByLabel('Hạn mới').fill(hanMoi);
  await h.getByLabel('Thỏa thuận với khách').fill('Khách xin trả chậm 20 ngày (giả)');
  await nut(h, 'Gửi đề nghị').click();
  await expect(page).toHaveURL(/\/payment-extensions\/[0-9a-f-]{36}$/);
  await expect(page.getByRole('heading', { level: 1, name: /^Gia hạn / })).toBeVisible();
  await expect(nut(page, 'Duyệt')).toHaveCount(0);
  const duong = new URL(page.url()).pathname;

  const ctx = await browser.newContext({ locale: 'vi-VN', timezoneId: 'Asia/Ho_Chi_Minh' });
  const admin = await ctx.newPage();
  await dangNhap(admin);
  await admin.goto(duong);
  await nut(admin, 'Duyệt').click();
  const d = hop(admin, 'Duyệt gia hạn');
  await nut(d, 'Xác nhận duyệt').click();
  await expect(d).toBeHidden();
  await expect(the(admin, 'Thông tin')).toContainText('Đã duyệt');

  const api = await Api.dangNhap(playwright, 'admin');
  const g = (await api.goi('GET', `/v1${duong}`)).body;
  const cn = (await api.goi('GET', `/v1/receivables/${g.cong_no[0].id}`)).body;
  expect(cn.han_hieu_luc).toBe(hanMoi);
  await api.dong();
  await ctx.close();
});

test('rủi ro nợ: tạm ngừng chặn lập phí, trả đủ thì khôi phục; hồ sơ khác tự đóng', async ({
  page,
  playwright,
}) => {
  const api = await Api.dangNhap(playwright, 'admin');
  const [khachA, khachB] = await khachNoLau(api);
  expect(khachB, 'cần hai khách nợ lâu').toBeTruthy();

  await dangNhap(page);
  await page.goto('/debt-risk');
  await nut(page, 'Cấu hình').click();
  let h = hop(page, 'Cấu hình rủi ro nợ phí');
  await h.getByRole('checkbox', { name: /Bật theo dõi/ }).check();
  await nut(h, 'Lưu cấu hình').click();
  await nut(hop(page, 'Xác nhận bật'), 'Xác nhận bật').click();
  await expect(h).toBeHidden();
  expect((await api.goi('GET', '/v1/settings/debt-risk')).body.bat).toBe(true);

  const moHoSo = async (khach: string) => {
    await page.goto(`/customers/${khach}?tab=cong-no`);
    await nut(page, 'Hồ sơ rủi ro nợ').click();
    await expect(page).toHaveURL(/\/debt-risk\/[0-9a-f-]{36}$/);
    await expect(page.getByRole('heading', { level: 1, name: /^Hồ sơ rủi ro / })).toBeVisible();
    return page.url().split('/').pop()!;
  };
  const hoSo = async (id: string) => (await api.goi('GET', `/v1/debt-risk/${id}`)).body;
  const thuHet = async () => {
    await nut(page, 'Thu tiền').click();
    const t = hop(page, 'Thu tiền công nợ');
    await nut(t, 'Ghi phiếu thu').click();
    await expect(t).toBeHidden();
  };

  const idA = await moHoSo(khachA!);
  await nut(page, 'Ghi kết quả').click();
  h = hop(page, 'Ghi kết quả gặp khách');
  await h.getByLabel('Ngày khách hẹn trả').fill(ngayCong(5));
  await h.getByLabel('Nội dung trao đổi').fill('Khách hẹn trả (giả)');
  await nut(h, 'Lưu kết quả').click();
  await expect(h).toBeHidden();
  await expect(the(page, 'Nhật ký hồ sơ')).toContainText('Khách hẹn trả');

  await nut(page, 'Thông báo nợ').click();
  h = hop(page, 'Soạn thông báo nợ');
  await nut(h, 'Soạn thông báo').click();
  await expect(h.getByLabel('Nội dung mẫu')).toHaveValue(/Kính gửi/);
  await h.getByRole('button', { name: 'Đóng' }).click();

  // Hồ sơ mức thấp thì trình; mức 3 đã chờ duyệt sẵn.
  if ((await hoSo(idA)).trang_thai === 'dang_xu_ly') {
    await nut(page, 'Trình tạm ngừng').click();
    h = hop(page, 'Trình tạm ngừng dịch vụ');
    await h.getByLabel('Lý do đề xuất').fill('Nợ kéo dài (giả)');
    await nut(h, 'Trình Giám đốc').click();
    await expect(h).toBeHidden();
  }
  await nut(page, 'Duyệt tạm ngừng').click();
  h = hop(page, 'Quyết định tạm ngừng dịch vụ');
  await nut(h, 'Xác nhận quyết định').click();
  await expect(h).toBeHidden();
  await expect(the(page, 'Hồ sơ')).toContainText('Đã tạm ngừng');

  const thangSau = ngayCong(32).slice(0, 7);
  const xemTruoc = await api.goi('POST', '/v1/receivables:generate', {
    ky: thangSau,
    khach_hang_id: khachA,
    xem_truoc: true,
  });
  expect(xemTruoc.status).toBe(200);
  expect(xemTruoc.body.so_dong).toBe(0);

  await thuHet();
  await expect(the(page, 'Hồ sơ')).toContainText('Khôi phục dịch vụ (khách đã trả)');
  await nut(page, 'Khôi phục').click();
  h = hop(page, 'Khôi phục dịch vụ');
  await nut(h, 'Xác nhận khôi phục').click();
  await expect(h).toBeHidden();
  expect((await hoSo(idA)).trang_thai).toBe('da_giai_quyet');

  const idB = await moHoSo(khachB!);
  await thuHet();
  await expect(the(page, 'Hồ sơ')).toContainText('Đã giải quyết');
  expect((await hoSo(idB)).trang_thai).toBe('da_giai_quyet');

  await page.goto('/debt-risk');
  await expect(page.getByLabel('Số hồ sơ theo mức')).toBeVisible();
  await api.dong();
});

const VAI: Vai[] = ['NV', 'TN', 'QL', 'AD'];
for (const vai of VAI) {
  test(`nút của lát e theo quyền của ${vai}`, async ({ page }) => {
    const q = (m: string) => (MA_TRAN_MAC_DINH[vai as MaVaiTro] as Set<string>).has(m);
    await dangNhapBang(page, UNG_VIEN[vai][0]!);
    if (!q('CN_XEM')) return;
    await page.goto('/dunning');
    await expect(page.getByRole('heading', { level: 1, name: 'Nhắc nợ' })).toBeVisible();
    await expect(page.getByRole('navigation', { name: 'Các trang công nợ' })).toBeVisible();
    await expect(nut(page, 'Nhắc tự động')).toHaveCount(q('CAIDAT') ? 1 : 0);
    await page.goto('/debt-risk');
    await expect(
      page.getByRole('heading', { level: 1, name: 'Khách rủi ro nợ phí' }),
    ).toBeVisible();
    await expect(nut(page, 'Cấu hình')).toHaveCount(q('CAIDAT') ? 1 : 0);
  });
}
