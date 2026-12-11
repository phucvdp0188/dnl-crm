/**
 * Tải và xem file thật (S12, kịch bản U03): đúng khách và kỳ, lỗi rõ, mạng rớt rồi thử lại không tạo
 * file hay báo đã nhận hai lần; giữ từng phiên bản; link Drive cũ vẫn dùng được. Cần S3 giả của
 * `pnpm db:up`.
 */
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { Api, chon, dangNhap, hop, nut, o, taoHopDongNhap, TAI_KHOAN, the } from './ho-tro';

const O_CHUNG_TU = 'Link file (mỗi dòng một link)';
const DRIVE = 'https://drive.example/file-cu';
const pdf = (name: string, noiDung: string) => ({
  name,
  mimeType: 'application/pdf',
  buffer: Buffer.from(`%PDF-1.4 du lieu gia: ${noiDung}`),
});
const BAN_1 = pdf('Tờ khai tháng 1.pdf', 'ban 1');
const BAN_2 = pdf('Tờ khai sửa.pdf', 'ban 2, dai hon');

const oTai = (g: Locator, ten: string) => g.getByLabel(`Tải file cho “${ten}”`);
const laKho = (url: URL) => url.port === (process.env.S3_PORT ?? '7070');

interface Muc {
  id: string;
  ky: string;
  khach: { id: string; code: string };
}

/** Bấm tên file: mở tab mới bằng URL ngắn hạn, tải về đúng nội dung đã chọn. */
async function moVaSoNoiDung(page: Page, nutFile: Locator, mongDoi: Buffer) {
  const [popup, cap] = await Promise.all([
    page.waitForEvent('popup'),
    page.waitForResponse((r) => r.url().endsWith('/download-url')),
    nutFile.click(),
  ]);
  const { url } = (await cap.json()) as { url: string };
  const tai = await page.request.get(url);
  expect(tai.status()).toBe(200);
  expect(await tai.body()).toEqual(mongDoi);
  await popup.close().catch(() => {});
}

test.describe.serial('tải và xem file', () => {
  let api: Api;
  let loai: string;
  let muc: Muc[];

  test.beforeAll(async ({ playwright }) => {
    api = await Api.dangNhap(playwright, TAI_KHOAN.username);
    const co = await api.goi('GET', '/v1/document-checklists?limit=1');
    loai = co.body.rows[0].loai_chung_tu;
    const khach = (await api.tatCa('/v1/customers')).slice(0, 2);
    muc = [];
    // Hai khách, hai kỳ: bốn mục chứng từ, file chỉ được vào đúng một mục.
    for (const k of khach) {
      for (const ky of ['2033-01', '2033-02']) {
        const r = await api.goi('POST', '/v1/document-checklists', {
          khach_hang_id: k.id,
          ky,
          loai_chung_tu: loai,
        });
        expect(r.status, JSON.stringify(r.body)).toBe(201);
        muc.push({ id: r.body.id, ky, khach: { id: k.id, code: k.code } });
      }
    }
  });
  test.afterAll(() => api.dong());

  const dsFile = async (loaiTep: string, id: string) =>
    (await api.goi('GET', `/v1/files?loai=${loaiTep}&doi_tuong_id=${id}`)).body.rows as {
      id: string;
      ten_file: string;
    }[];
  const chungTu = async (m: Muc) =>
    (
      await api.goi('GET', `/v1/document-checklists?khach_hang_id=${m.khach.id}&ky=${m.ky}`)
    ).body.rows.find((r: { id: string }) => r.id === m.id);

  async function moMuc(page: Page, m: Muc) {
    await page.goto(`/document-checklists?khach_hang_id=${m.khach.id}`);
    const dong = page.getByRole('row').filter({ hasText: m.ky }).filter({ hasText: loai });
    await expect(dong).toHaveCount(1);
    return dong;
  }
  const hopMuc = (page: Page, m: Muc) => hop(page, `${loai} · ${m.khach.code} · ${m.ky}`);

  test('U03: file sai loại, mạng rớt, thử lại; gắn đúng khách và kỳ một lần', async ({ page }) => {
    const [m, ...khac] = muc as [Muc, ...Muc[]];
    await dangNhap(page);
    const dong = await moMuc(page, m);
    await nut(dong, 'Cập nhật').click();
    const h = hopMuc(page, m);

    await oTai(h, O_CHUNG_TU).setInputFiles({
      name: 'cai-dat.exe',
      mimeType: 'application/octet-stream',
      buffer: Buffer.from('MZ gia'),
    });
    await expect(h.getByRole('alert')).toContainText('cai-dat.exe: Không nhận loại file này');
    await expect(nut(h, 'Lưu')).toBeDisabled();
    await expect(nut(h, 'Thử lại')).toHaveCount(0);
    await nut(h, 'Không tải file này').click();

    await page.route(laKho, (r) => r.abort('internetdisconnected'));
    await oTai(h, O_CHUNG_TU).setInputFiles(BAN_1);
    await expect(h.getByRole('alert')).toContainText('Mất kết nối khi đang tải file lên');
    await expect(nut(h, 'Lưu')).toBeDisabled();
    await expect(chon(h, 'Tình trạng')).toHaveValue('chua_nhan');
    await page.unroute(laKho);

    const put = page.waitForResponse(
      (r) => r.request().method() === 'PUT' && laKho(new URL(r.url())),
    );
    await nut(h, 'Thử lại').click();
    // Trình duyệt phải đọc được phản hồi của kho (CORS), không chỉ gửi được.
    expect((await put).headers()['access-control-allow-origin']).toBe('http://localhost:3000');
    await expect(nut(h, BAN_1.name)).toBeVisible();
    await expect(chon(h, 'Tình trạng')).toHaveValue('da_nhan');
    await nut(h, 'Lưu').click();
    await expect(h).toBeHidden();

    await expect(dong.getByText('Đã nhận', { exact: true })).toBeVisible();
    await moVaSoNoiDung(page, nut(dong, BAN_1.name), BAN_1.buffer);

    const [file, ...thua] = await dsFile('chung_tu', m.id);
    expect(thua).toEqual([]);
    expect(await chungTu(m)).toMatchObject({
      trang_thai: 'da_nhan',
      link_file: `tep:${file!.id}`,
      version: 2,
    });
    for (const k of khac) {
      expect(await dsFile('chung_tu', k.id)).toEqual([]);
      expect(await chungTu(k)).toMatchObject({ trang_thai: 'chua_nhan', link_file: null });
    }
  });

  test('bản mới giữ bản cũ; link Drive cũ dùng cùng file', async ({ page }) => {
    const m = muc[0]!;
    await dangNhap(page);
    const dong = await moMuc(page, m);
    await nut(dong, 'Cập nhật').click();
    const h = hopMuc(page, m);
    await nut(h, 'Bỏ').click();
    await o(h, O_CHUNG_TU).fill(DRIVE);
    await oTai(h, O_CHUNG_TU).setInputFiles(BAN_2);
    await expect(nut(h, BAN_2.name)).toBeVisible();
    await expect(o(h, O_CHUNG_TU)).toHaveValue(DRIVE);
    await nut(h, 'Lưu').click();
    await expect(h).toBeHidden();

    await expect(nut(dong, BAN_2.name)).toBeVisible();
    await expect(dong.getByRole('link', { name: 'File 2' })).toHaveAttribute('href', DRIVE);

    await nut(dong, 'Các phiên bản').click();
    const ds = hop(page, `Phiên bản file: ${loai} · ${m.khach.code} · ${m.ky}`);
    const ban = ds.getByRole('listitem');
    await expect(ban).toHaveCount(2);
    await expect(ban.nth(0)).toContainText(BAN_2.name);
    await expect(ban.nth(0)).toContainText('Đang dùng');
    await expect(ban.nth(1)).not.toContainText('Đang dùng');
    const kq = await new AxeBuilder({ page }).include('dialog[open]').analyze();
    expect(kq.violations.filter((v) => ['serious', 'critical'].includes(v.impact ?? ''))).toEqual(
      [],
    );
    await moVaSoNoiDung(page, nut(ds, BAN_1.name), BAN_1.buffer);
  });

  test('báo cáo thuế: tải file ngay khi gửi duyệt', async ({ page }) => {
    const r = await api.goi('POST', '/v1/reports', {
      khach_hang_id: muc[0]!.khach.id,
      loai_bc: 'Báo cáo tài chính',
      ky: '2033',
      tinh_trang_ps: 'co_phat_sinh',
    });
    expect(r.status, JSON.stringify(r.body)).toBe(201);
    await dangNhap(page);
    await page.goto(`/reports/${r.body.id}`);
    await nut(page, 'Gửi duyệt').click();
    const h = hop(page, 'Gửi phiếu đi duyệt');
    await oTai(h, 'Thêm file khi gửi').setInputFiles(BAN_1);
    await expect(nut(h, BAN_1.name)).toBeVisible();
    await nut(h, 'Gửi duyệt').click();
    await expect(h).toBeHidden();
    await moVaSoNoiDung(page, nut(the(page, 'Thông tin'), BAN_1.name), BAN_1.buffer);
    await expect(nut(the(page, 'Lịch sử'), BAN_1.name)).toBeVisible();
  });

  test('hợp đồng: tải bản đã ký', async ({ page }) => {
    const { hd } = await taoHopDongNhap(api, muc[0]!.khach.id);
    await dangNhap(page);
    await page.goto(`/contracts/${hd.id}`);
    await nut(page, 'Sửa').click();
    const h = hop(page, 'Sửa hợp đồng');
    await oTai(h, 'Link bản đã ký').setInputFiles(BAN_2);
    await expect(nut(h, BAN_2.name)).toBeVisible();
    await nut(h, 'Lưu hợp đồng').click();
    await expect(h).toBeHidden();
    await moVaSoNoiDung(page, nut(the(page, 'Thông tin'), BAN_2.name), BAN_2.buffer);
    expect(await dsFile('hop_dong', hd.id)).toHaveLength(1);
  });
});
