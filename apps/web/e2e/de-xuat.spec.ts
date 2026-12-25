/**
 * K24 (menu 18): đề xuất nội bộ trên API thật (dữ liệu giả). Lập theo loại, duyệt, trả về, chuyển tiếp,
 * từ chối, rút; chi, hoàn ứng trừ tạm ứng, đảo, hủy; chi hộ ghi công nợ; quyền; cài đặt loại.
 */
import { expect, test, type Browser, type Page, type PlaywrightWorkerArgs } from '@playwright/test';
import {
  Api,
  chon,
  dangNhapBang,
  hop,
  khop,
  kiemDienThoai,
  nut,
  o,
  the,
  UNG_VIEN,
  xuat,
} from './ho-tro';

const NV = UNG_VIEN.NV[0]!;
const DAU = `dx-e2e-${Date.now() % 1_000_000}`;

/** Người gửi (NV), quản lý trực tiếp, một người vai trò Quản lý, Admin. */
async function cacNguoi(playwright: PlaywrightWorkerArgs['playwright']) {
  const admin = await Api.dangNhap(playwright, 'admin');
  const nv = await Api.dangNhap(playwright, NV);
  const ds = (await admin.goi('GET', '/v1/users')).body.rows as {
    id: string;
    quan_ly_truc_tiep: string | null;
  }[];
  const idQl = ds.find((u) => u.id === nv.me.id)!.quan_ly_truc_tiep!;
  let quanLy: Api | undefined;
  for (const u of [...UNG_VIEN.TN, ...UNG_VIEN.QL]) {
    const a = await Api.dangNhap(playwright, u);
    if (a.me.id === idQl) {
      quanLy = a;
      break;
    }
    await a.dong();
  }
  expect(quanLy, 'dữ liệu giả: NV phải có quản lý trực tiếp').toBeTruthy();
  const giamDoc = await Api.dangNhap(playwright, UNG_VIEN.QL[0]!);
  const loai = (await nv.goi('GET', '/v1/request-types')).body.rows as {
    id: string;
    code: string;
  }[];
  return {
    admin,
    nv,
    quanLy: quanLy!,
    giamDoc,
    loaiId: (code: string) => loai.find((l) => l.code === code)!.id,
  };
}

async function moTrang(browser: Browser, username: string): Promise<Page> {
  const page = await (await browser.newContext()).newPage();
  await dangNhapBang(page, username);
  return page;
}

async function doc(api: Api, id: string) {
  return (await api.goi('GET', `/v1/requests/${id}`)).body;
}

async function duyet(api: Api, id: string) {
  const p = await doc(api, id);
  const r = await api.goi('POST', `/v1/requests/${id}:approve`, {}, khop(p.version));
  expect(r.status, JSON.stringify(r.body)).toBe(200);
}

async function gui(api: Api, loaiId: string, duLieu: Record<string, unknown>, tieuDe?: string) {
  const r = await api.goi('POST', '/v1/requests', {
    loai_id: loaiId,
    du_lieu: duLieu,
    tieu_de: tieuDe ?? null,
  });
  expect(r.status, JSON.stringify(r.body)).toBe(201);
  return r.body as { id: string; code: string };
}

/** Lập qua giao diện: chọn loại, điền, gửi; trả id phiếu vừa mở. */
async function lap(
  page: Page,
  tenLoai: RegExp,
  dien: (f: ReturnType<typeof hop>) => Promise<void>,
) {
  await page.goto('/requests');
  await nut(page, 'Lập đề xuất').click();
  const f = hop(page, 'Lập đề xuất');
  await f.getByRole('button', { name: tenLoai }).click();
  await dien(f);
  await nut(f, 'Gửi đề xuất').click();
  await expect(page).toHaveURL(/\/requests\/[0-9a-f-]{36}\?moi=1$/);
  await expect(page.getByRole('status').filter({ hasText: 'Đã gửi đề xuất' })).toBeVisible();
  return /requests\/([0-9a-f-]{36})/.exec(page.url())![1]!;
}

/** Bấm nút mở hộp thoại rồi bấm nút xác nhận trong đó. */
async function lenh(
  page: Page,
  mo: string,
  tieuDe: string,
  xacNhan: string,
  dien?: (f: ReturnType<typeof hop>) => Promise<void>,
) {
  await nut(page, mo).click();
  const f = hop(page, tieuDe);
  await dien?.(f);
  await nut(f, xacNhan).click();
  await expect(f).toHaveCount(0);
}

const soChinh = (page: Page) => page.getByLabel('Số chính');

test('tạm ứng, hoàn ứng: lập, đính chứng từ, duyệt, chi, đảo, hủy', async ({
  browser,
  playwright,
}, info) => {
  const x = await cacNguoi(playwright);
  const trangNv = await moTrang(browser, NV);

  // Lập tạm ứng.
  const id = await lap(trangNv, /Tạm ứng$/, async (f) => {
    await kiemDienThoai(trangNv, info, 'de-xuat-form');
    await o(f, 'Số tiền tạm ứng (đ)').fill('12.5');
    await o(f, 'Mục đích').fill(`Đi nộp hồ sơ ${DAU}`);
    await chon(f, 'Hình thức nhận').selectOption('Tiền mặt');
    await nut(f, 'Gửi đề xuất').click();
    await expect(f.getByRole('alert')).toContainText('nguyên đồng');
    await o(f, 'Số tiền tạm ứng (đ)').fill('2.000.000');
  });
  const ma = (await doc(x.nv, id)).code as string;
  await expect(soChinh(trangNv)).toContainText('Chờ duyệt');

  await the(trangNv, 'Chứng từ đính kèm')
    .getByLabel('Tải file cho “Chứng từ”')
    .setInputFiles({
      name: 'bao-gia-gia.pdf',
      mimeType: 'application/pdf',
      buffer: Buffer.from('%PDF-1.4 gia'),
    });
  await expect(nut(the(trangNv, 'Chứng từ đính kèm'), 'bao-gia-gia.pdf')).toBeVisible();
  const traoDoi = the(trangNv, 'Trao đổi');
  await o(traoDoi, 'Nội dung trao đổi').fill('Xin duyệt sớm ạ');
  await nut(traoDoi, 'Gửi trao đổi').click();
  await expect(traoDoi).toContainText('Xin duyệt sớm ạ');

  // Hai cấp duyệt, người gửi không có nút duyệt.
  await expect(nut(trangNv, 'Duyệt')).toHaveCount(0);
  const trangQl = await moTrang(browser, x.quanLy.me.username);
  await trangQl.goto('/requests');
  await trangQl.getByRole('button', { name: /^Chờ tôi duyệt \(/ }).click();
  await trangQl.getByRole('link', { name: ma, exact: true }).click();
  await lenh(trangQl, 'Duyệt', `Duyệt ${ma}`, 'Xác nhận duyệt');
  const trangGd = await moTrang(browser, x.giamDoc.me.username);
  await trangGd.goto(`/requests/${id}`);
  await lenh(trangGd, 'Duyệt', `Duyệt ${ma}`, 'Xác nhận duyệt');
  await expect(soChinh(trangGd)).toContainText('Đã duyệt');

  // Người khác xác nhận chi.
  const trangAd = await moTrang(browser, 'admin');
  await trangAd.goto(`/requests/${id}`);
  await lenh(trangAd, 'Xác nhận đã chi', `Chi ${ma}`, 'Xác nhận đã chi');
  await expect(soChinh(trangAd)).toContainText('Đã chi');
  await expect(the(trangAd, 'Chi tiền và công nợ')).toContainText('Phiếu chi');
  await kiemDienThoai(trangAd, info, 'de-xuat-chi-tiet');

  // Hoàn ứng trừ vào tạm ứng vừa chi, quyết toán hết.
  const idHu = await lap(trangNv, /hoàn ứng chi phí$/, async (f) => {
    await o(f, 'Số tiền (đ)').fill('1.500.000');
    await o(f, 'Nội dung chi').fill(`Lệ phí ${DAU}`);
    await chon(f, 'Hình thức nhận').selectOption('Trừ vào tạm ứng');
    const tamUng = chon(f, 'Phiếu tạm ứng');
    await expect(tamUng.locator('option', { hasText: ma })).toHaveCount(1);
    await tamUng.selectOption(id);
  });
  await duyet(x.quanLy, idHu);
  await duyet(x.giamDoc, idHu);
  const maHu = (await doc(x.nv, idHu)).code as string;
  await trangAd.goto(`/requests/${idHu}`);
  await lenh(trangAd, 'Xác nhận đã chi', `Chi ${maHu}`, 'Xác nhận đã chi', async (f) => {
    await f.getByRole('checkbox').check();
    await expect(f.getByRole('status')).toContainText('thu lại 500.000');
  });
  await expect(the(trangAd, 'Chi tiền và công nợ')).toContainText('Phiếu thu hoàn ứng');

  // Đảo khoản chi rồi hủy đề xuất đã duyệt.
  await lenh(trangAd, 'Đảo khoản chi', `Đảo khoản chi ${maHu}`, 'Xác nhận đảo', async (f) => {
    await o(f, 'Lý do đảo').fill('nhập nhầm');
  });
  await expect(soChinh(trangAd)).toContainText('Đã duyệt');
  await lenh(trangAd, 'Hủy đề xuất', `Hủy ${maHu}`, 'Xác nhận hủy', async (f) => {
    await o(f, 'Lý do hủy').fill('không chi nữa');
  });
  await expect(soChinh(trangAd)).toContainText('Đã hủy');

  for (const p of [trangNv, trangQl, trangGd, trangAd]) await p.context().close();
  for (const a of [x.admin, x.nv, x.quanLy, x.giamDoc]) await a.dong();
});

test('trả về, gửi lại, chuyển tiếp, từ chối, rút; chi hộ ghi công nợ; quyền', async ({
  browser,
  playwright,
}, info) => {
  const x = await cacNguoi(playwright);
  const trangNv = await moTrang(browser, NV);
  const trangQl = await moTrang(browser, x.quanLy.me.username);
  const trangAd = await moTrang(browser, 'admin');

  const p = await gui(x.nv, x.loaiId('LDX007'), { NoiDung: `Góp ý ${DAU}` }, `Góp ý ${DAU}`);
  await trangQl.goto(`/requests/${p.id}`);
  await lenh(trangQl, 'Trả về', `Trả về ${p.code}`, 'Xác nhận trả về', async (f) => {
    await o(f, 'Nội dung cần bổ sung').fill('Ghi rõ hơn');
  });
  await expect(soChinh(trangQl)).toContainText('Cần bổ sung');

  await trangNv.goto(`/requests/${p.id}`);
  await lenh(trangNv, 'Bổ sung và gửi lại', `Bổ sung ${p.code}`, 'Gửi lại', async (f) => {
    await expect(o(f, 'Tiêu đề')).toHaveValue(`Góp ý ${DAU}`);
    await o(f, 'Nội dung đề xuất').fill(`Góp ý đã bổ sung ${DAU}`);
  });
  await expect(soChinh(trangNv)).toContainText('Chờ duyệt');
  await expect(the(trangNv, 'Nội dung')).toContainText('đã bổ sung');

  // Quản lý chuyển cho Admin; Admin từ chối.
  await trangQl.reload();
  await lenh(trangQl, 'Chuyển tiếp', `Chuyển tiếp ${p.code}`, 'Chuyển tiếp', async (f) => {
    const nguoi = await x.quanLy.goi('GET', `/v1/requests/${p.id}/forward-targets`);
    const ad = (nguoi.body.rows as { id: string }[]).find((u) => u.id === x.admin.me.id)!;
    await chon(f, 'Người nhận').selectOption(ad.id);
  });
  await expect(the(trangQl, 'Cấp duyệt')).toContainText('Chuyển tiếp:');
  await trangAd.goto(`/requests/${p.id}`);
  await lenh(trangAd, 'Từ chối', `Từ chối ${p.code}`, 'Xác nhận từ chối', async (f) => {
    await o(f, 'Lý do từ chối').fill('Chưa cần');
  });
  await expect(soChinh(trangAd)).toContainText('Từ chối');

  const r = await gui(x.nv, x.loaiId('LDX007'), { NoiDung: `Sẽ rút ${DAU}` });
  await trangNv.goto(`/requests/${r.id}`);
  await lenh(trangNv, 'Rút đề xuất', `Rút ${r.code}`, 'Xác nhận rút');
  await expect(soChinh(trangNv)).toContainText('Đã hủy');

  // Chi hộ: chọn khách, duyệt, chi → công nợ; phiếu chi ở sổ thu chi trỏ về đề xuất.
  const khach = (await x.nv.tatCa('/v1/customers'))[0]!;
  const idCh = await lap(trangNv, /chi hộ lệ phí cho khách$/, async (f) => {
    await chon(f, 'Khách hàng').selectOption(khach.id);
    await chon(f, 'Loại lệ phí').selectOption('Lệ phí môn bài');
    await o(f, 'Số tiền (đ)').fill('300.000');
    await o(f, 'Nội dung / số hồ sơ').fill(DAU);
    await chon(f, 'Thu lại của khách').selectOption('Có');
  });
  await duyet(x.quanLy, idCh);
  const ch = await doc(x.nv, idCh);
  await trangAd.goto(`/requests/${idCh}`);
  await lenh(trangAd, 'Xác nhận đã chi', `Chi ${ch.code}`, 'Xác nhận đã chi');
  await expect(the(trangAd, 'Chi tiền và công nợ')).toContainText('Công nợ chi hộ');
  const phieu = (await doc(x.admin, idCh)).phieu_chi.code as string;
  await trangAd.goto('/cash-entries');
  await trangAd.getByRole('searchbox', { name: 'Tìm phiếu' }).fill(phieu);
  await trangAd.getByRole('table').getByRole('button', { name: phieu }).click();
  await expect(trangAd.getByRole('dialog').getByRole('link', { name: ch.code })).toBeVisible();

  // Danh sách: Admin thấy "Tất cả", lọc, xuất; NV không thấy "Chờ chi", "Tất cả".
  await trangAd.goto('/requests');
  await trangAd.getByRole('button', { name: /^Tất cả \(/ }).click();
  await trangAd.getByRole('searchbox', { name: 'Tìm đề xuất' }).fill(DAU);
  await expect(trangAd.getByRole('table')).toContainText(p.code);
  const tep = await xuat(trangAd);
  expect(tep.sheets.get('Đề xuất')!.length).toBeGreaterThan(1);
  await kiemDienThoai(trangAd, info, 'de-xuat-danh-sach');

  await trangNv.goto('/requests');
  const hopNv = trangNv.getByRole('group', { name: 'Hộp đề xuất' });
  await expect(hopNv.getByRole('button', { name: /^Tôi gửi \(/ })).toBeVisible();
  await expect(hopNv.getByRole('button', { name: /^(Chờ chi|Tất cả)/ })).toHaveCount(0);

  // Người không liên quan không mở được phiếu.
  const trangKhac = await moTrang(browser, UNG_VIEN.NV[1]!);
  await trangKhac.goto(`/requests/${p.id}`);
  await expect(trangKhac.getByRole('alert').filter({ hasText: /./ })).toBeVisible();
  await expect(trangKhac.getByText(`Góp ý đã bổ sung ${DAU}`)).toHaveCount(0);

  for (const t of [trangNv, trangQl, trangAd, trangKhac]) await t.context().close();
  for (const a of [x.admin, x.nv, x.quanLy, x.giamDoc]) await a.dong();
});

test('cài đặt loại đề xuất: thêm, lập phiếu theo loại mới, ngừng dùng', async ({
  browser,
}, info) => {
  const ten = `Xin thiết bị ${DAU}`;
  const trangAd = await moTrang(browser, 'admin');
  await trangAd.goto('/settings/request-types');
  await nut(trangAd, 'Thêm loại').click();
  const f = hop(trangAd, 'Thêm loại đề xuất');
  await o(f, 'Tên loại').fill(ten);
  await nut(f, 'Thêm trường').click();
  await o(f, 'Nhãn trường').fill('Tên thiết bị');
  await expect(o(f, 'Mã trường')).toHaveValue('TenThietBi');
  await nut(f, 'Thêm trường').click();
  await o(f.getByRole('group', { name: 'Trường 2' }), 'Nhãn trường').fill('Người dùng chính');
  await chon(f.getByRole('group', { name: 'Trường 2' }), 'Kiểu').selectOption('user');
  await chon(f, 'Người duyệt').selectOption('ROLE');
  await chon(f, 'Vai trò').selectOption('AD');
  await kiemDienThoai(trangAd, info, 'loai-de-xuat-form');
  await nut(f, 'Thêm loại đề xuất').click();
  await expect(f).toHaveCount(0);
  await expect(trangAd.getByRole('table')).toContainText(ten);

  const trangNv = await moTrang(browser, NV);
  await lap(trangNv, new RegExp(`${ten}$`), async (form) => {
    await o(form, 'Tên thiết bị').fill('Máy quét giả');
    await chon(form, 'Người dùng chính').selectOption({ index: 1 });
  });
  await expect(the(trangNv, 'Nội dung')).toContainText('Máy quét giả');
  await trangNv.goto('/settings/request-types');
  await expect(trangNv.getByRole('alert').filter({ hasText: /quyền/ })).toBeVisible();

  await nut(trangAd, ten).click();
  const fs = hop(trangAd, `Sửa loại: ${ten}`);
  await fs.getByRole('checkbox', { name: 'Đang dùng' }).uncheck();
  await nut(fs, 'Lưu loại đề xuất').click();
  await expect(fs).toHaveCount(0);
  await expect(trangAd.getByRole('row').filter({ hasText: ten })).toContainText('Đã ngừng');

  await trangNv.goto('/requests');
  await nut(trangNv, 'Lập đề xuất').click();
  const chonLoai = hop(trangNv, 'Lập đề xuất');
  await expect(chonLoai.getByRole('button', { name: /Đề xuất khác$/ })).toBeVisible();
  await expect(chonLoai.getByRole('button', { name: new RegExp(`${ten}$`) })).toHaveCount(0);

  for (const t of [trangAd, trangNv]) await t.context().close();
});
