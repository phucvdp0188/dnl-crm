/**
 * Luồng báo cáo thuế (S7-M2-g3) theo vai trò: NV lập và gửi → TN trả về → NV xử lý, gửi lại → TN duyệt → QL duyệt
 * cấp 2 → khách đồng ý qua link công khai → NV nộp, ghi kết quả → QL xác nhận → NV gửi kết quả.
 * "Báo cáo tài chính" có phát sinh của dữ liệu giả đi qua đủ mọi bước.
 */
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Browser, type Page } from '@playwright/test';
import { Api, chon, dangNhapBang, hop, khop, nut, o, the, UNG_VIEN } from './ho-tro';

const LOAI = 'Báo cáo tài chính';
const KY = '2031';
const FILE = 'https://tep.example/bao-cao-gia.pdf';

interface Bo {
  nv: string;
  ql: string;
  tn: string[];
  khach: { id: string; code: string };
  id: string;
  duyet: string;
}

async function quet(page: Page, ten: string) {
  await expect(page.getByText('Đang tải…')).toHaveCount(0);
  const kq = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  const nang = kq.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  expect(
    nang.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`),
    `a11y ${ten}`,
  ).toEqual([]);
}

/** Mỗi vai một phiên trình duyệt riêng, mở sẵn phiếu. */
async function vao(browser: Browser, username: string, duong?: string) {
  const page = await (await browser.newContext()).newPage();
  await dangNhapBang(page, username);
  if (duong) await page.goto(duong);
  return page;
}

const trangThai = (page: Page, ten: string) =>
  expect(the(page, 'Thông tin').getByText(ten, { exact: true })).toBeVisible();

test.describe.serial('báo cáo thuế', () => {
  const bo = {} as Bo;

  test('chuẩn bị: một khách mà nhân viên, trưởng nhóm và quản lý cùng thấy', async ({
    playwright,
  }) => {
    const tnApi = await Promise.all(UNG_VIEN.TN.map((u) => Api.dangNhap(playwright, u)));
    const qlApi = await Promise.all(UNG_VIEN.QL.map((u) => Api.dangNhap(playwright, u)));
    for (const nv of UNG_VIEN.NV) {
      const a = await Api.dangNhap(playwright, nv);
      for (const k of (await a.tatCa('/v1/customers')).slice(0, 10)) {
        const thay = async (x: Api) => (await x.goi('GET', `/v1/customers/${k.id}`)).status === 200;
        const tn: string[] = [];
        for (const [i, x] of tnApi.entries()) if (await thay(x)) tn.push(UNG_VIEN.TN[i]!);
        let ql: string | undefined;
        for (const [i, x] of qlApi.entries()) if (!ql && (await thay(x))) ql = UNG_VIEN.QL[i];
        if (tn.length && ql) {
          Object.assign(bo, { nv, tn, ql, khach: { id: k.id, code: k.code } });
          break;
        }
      }
      await a.dong();
      if (bo.nv) break;
    }
    await Promise.all([...tnApi, ...qlApi].map((x) => x.dong()));
    expect(bo.nv, 'cần một khách chung của ba vai').toBeTruthy();
  });

  test('nhân viên lập phiếu và gửi duyệt', async ({ browser }) => {
    const page = await vao(browser, bo.nv, '/reports');
    await nut(page, 'Lập báo cáo').click();
    const lap = hop(page, 'Lập báo cáo');
    await lap.getByRole('searchbox', { name: 'Tìm khách hàng' }).fill(bo.khach.code);
    await chon(lap, 'Khách hàng').selectOption(bo.khach.id);
    await chon(lap, 'Loại báo cáo').fill(LOAI);
    await o(lap, 'Kỳ').fill(KY);
    await quet(page, 'lập báo cáo');
    await nut(lap, 'Lưu phiếu').click();
    await expect(page).toHaveURL(/\/reports\/[0-9a-f-]{36}$/);
    bo.id = page.url().split('/').pop()!;
    await trangThai(page, 'Nháp');

    // Loại này bắt buộc file: API từ chối thì hiện đúng câu lỗi.
    await nut(page, 'Gửi duyệt').click();
    const gui = hop(page, 'Gửi phiếu đi duyệt');
    await nut(gui, 'Gửi duyệt').click();
    await expect(gui.getByRole('alert')).toContainText('Cần đính kèm file');
    await o(gui, 'Thêm file khi gửi').fill('javascript:alert(1)');
    await expect(nut(gui, 'Gửi duyệt')).toBeDisabled();
    await o(gui, 'Thêm file khi gửi').fill(FILE);
    await nut(gui, 'Gửi duyệt').click();
    await trangThai(page, 'Chờ TN duyệt');
    await expect(nut(page, 'Duyệt')).toHaveCount(0);
    await expect(page.getByRole('link', { name: FILE }).first()).toBeVisible();
    await page.context().close();
  });

  test('trưởng nhóm trả về, nhân viên xử lý rồi gửi lại, duyệt hai cấp', async ({
    browser,
    playwright,
  }) => {
    // Người duyệt cấp 1 là người nhận thông báo "Chờ bạn duyệt"; không ai trong nhóm giả thì lấy người đầu.
    bo.duyet = bo.tn[0]!;
    for (const u of bo.tn) {
      const a = await Api.dangNhap(playwright, u);
      const tb = (await a.goi('GET', '/v1/notifications')).body.rows as { link: string | null }[];
      await a.dong();
      if (tb.some((t) => t.link === `reports/${bo.id}`)) {
        bo.duyet = u;
        break;
      }
    }

    const tn = await vao(browser, bo.duyet);
    await tn.getByRole('button', { name: /^Thông báo,/ }).click();
    const bao = tn.getByRole('button', { name: /Chờ bạn duyệt: .*2031/ });
    if (await bao.count()) await bao.first().click();
    else await tn.goto(`/reports/${bo.id}`);
    await expect(tn).toHaveURL(new RegExp(`/reports/${bo.id}$`));
    await quet(tn, 'chi tiết báo cáo');
    await nut(tn, 'Trả về').click();
    const tra = hop(tn, 'Trả về để bổ sung');
    await o(tra, 'Nội dung cần bổ sung 1').fill('Thiếu phụ lục (giả)');
    await quet(tn, 'trả về');
    await nut(tra, 'Trả về').click();
    await trangThai(tn, 'Trả về');

    const nv = await vao(browser, bo.nv, `/reports/${bo.id}`);
    await nut(nv, 'Ghi cách xử lý').click();
    const xl = hop(nv, 'Ghi cách xử lý');
    await o(xl, 'Đã xử lý thế nào').fill('Đã bổ sung phụ lục (giả)');
    await nut(xl, 'Lưu cách xử lý').click();
    await expect(the(nv, 'Yêu cầu bổ sung')).toContainText('Đã bổ sung phụ lục (giả)');
    await nut(nv, 'Gửi lại').click();
    await nut(hop(nv, 'Gửi phiếu đi duyệt'), 'Gửi lại').click();
    await trangThai(nv, 'Chờ TN duyệt');
    await nv.context().close();

    await tn.reload();
    await nut(tn, 'Duyệt').click();
    await nut(hop(tn, 'Duyệt phiếu'), 'Duyệt phiếu').click();
    await trangThai(tn, 'Chờ GĐ duyệt');
    await expect(nut(tn, 'Duyệt')).toHaveCount(0);
    await tn.context().close();

    const ql = await vao(browser, bo.ql, `/reports/${bo.id}`);
    await nut(ql, 'Duyệt').click();
    await nut(hop(ql, 'Duyệt phiếu'), 'Duyệt phiếu').click();
    await trangThai(ql, 'Chờ KH duyệt');
    await ql.context().close();
  });

  test('khách đồng ý qua link công khai, link chỉ dùng một lần', async ({ browser }) => {
    const nv = await vao(browser, bo.nv, `/reports/${bo.id}`);
    await nut(nv, 'Gửi khách duyệt').click();
    const gui = hop(nv, 'Gửi khách duyệt');
    await nut(gui, 'Tạo link').click();
    const oLink = o(gui, 'Link khách duyệt');
    await expect(oLink).toHaveValue(/\/duyet-bao-cao\//);
    const link = await oLink.inputValue();

    const khach = await (await browser.newContext()).newPage();
    await khach.goto(link);
    await expect(khach.getByRole('heading', { level: 1, name: /^Duyệt báo cáo/ })).toBeVisible();
    await quet(khach, 'trang khách duyệt');
    await khach.getByRole('radio', { name: 'Yêu cầu chỉnh sửa' }).check();
    await o(khach, 'Họ tên người trả lời').fill('Khách Giả');
    await expect(nut(khach, 'Gửi trả lời')).toBeDisabled();
    await khach.getByRole('radio', { name: 'Đồng ý' }).check();
    await nut(khach, 'Gửi trả lời').click();
    await expect(khach.getByRole('status')).toContainText('đồng ý báo cáo');
    await khach.reload();
    await expect(khach.getByText('Link không đúng hoặc đã được thay mới.')).toBeVisible();
    await expect(nut(khach, 'Gửi trả lời')).toHaveCount(0);
    await khach.context().close();

    await nv.reload();
    await trangThai(nv, 'Đã duyệt');
    await expect(the(nv, 'Phê duyệt')).toContainText('Khách Giả (qua link)');
    await nv.context().close();
  });

  test('nộp cơ quan, kết quả, quản lý xác nhận, gửi kết quả', async ({ browser }) => {
    const nv = await vao(browser, bo.nv, `/reports/${bo.id}`);
    await nut(nv, 'Nộp cơ quan').click();
    const nop = hop(nv, 'Nộp cơ quan');
    await o(nop, 'Mã giao dịch').fill('GD-GIA-1');
    await o(nop, 'File đã ký / hồ sơ đã nộp').fill(`${FILE}?ky=1\n${FILE}?ky=2`);
    await quet(nv, 'nộp cơ quan');
    await nut(nop, 'Ghi nhận đã nộp').click();
    await trangThai(nv, 'Đã nộp – chờ chấp nhận');
    // Lịch sử giữ nhiều link của một thao tác thành từng link riêng.
    await expect(
      the(nv, 'Lịch sử').getByRole('link', { name: `${FILE}?ky=2`, exact: true }),
    ).toBeVisible();

    await nut(nv, 'Kết quả cơ quan').click();
    const kq = hop(nv, 'Kết quả cơ quan');
    await expect(nut(kq, 'Lưu kết quả')).toBeDisabled();
    await o(kq, 'File thông báo của cơ quan').fill(`${FILE}?cn=1`);
    await nut(kq, 'Lưu kết quả').click();
    await trangThai(nv, 'Chờ QL xác nhận');
    await expect(nut(nv, 'Xác nhận')).toHaveCount(0);

    const ql = await vao(browser, bo.ql, `/reports/${bo.id}`);
    await nut(ql, 'Xác nhận').click();
    const xn = hop(ql, 'Xác nhận đã nộp thành công');
    await expect(nut(xn, 'Xác nhận hoàn tất')).toBeDisabled();
    const muc = xn.getByRole('group', { name: 'Mục đã kiểm tra' }).getByRole('checkbox');
    await expect(muc).toHaveCount(5);
    for (const c of await muc.all()) await c.check();
    await quet(ql, 'xác nhận');
    await nut(xn, 'Xác nhận hoàn tất').click();
    await trangThai(ql, 'Hoàn tất');
    await ql.context().close();

    await nv.reload();
    await nut(nv, 'Gửi kết quả').click();
    const gk = hop(nv, 'Gửi kết quả cho khách');
    await o(gk, 'Gửi tới').fill('khach.gia@example.com');
    await nut(gk, 'Ghi nhận đã gửi').click();
    await expect(gk.getByRole('textbox', { name: 'Nội dung mẫu' })).toHaveValue(/GD-GIA-1/);
    await nv.context().close();
  });

  test('sửa phiếu nháp: không ghi đè trường người khác vừa đổi', async ({
    browser,
    playwright,
  }) => {
    const a = await Api.dangNhap(playwright, bo.nv);
    const moi = await a.goi('POST', '/v1/reports', {
      khach_hang_id: bo.khach.id,
      loai_bc: LOAI,
      ky: '2032',
    });
    expect(moi.status).toBe(201);
    const nv = await vao(browser, bo.nv, `/reports/${moi.body.id}`);
    await nut(nv, 'Sửa').click();
    const sua = hop(nv, 'Sửa phiếu');
    await o(sua, 'Ghi chú').fill('Ghi chú sửa (giả)');
    // Người khác đổi hạn nộp trong lúc form đang mở: không bị ghi đè.
    const doi = await a.goi(
      'PATCH',
      `/v1/reports/${moi.body.id}`,
      { han_nop: '2033-03-31' },
      khop(moi.body.version),
    );
    expect(doi.status).toBe(200);
    await nut(sua, 'Lưu phiếu').click();
    await nut(sua, 'Dùng bản mới nhất, giữ phần đã nhập').click();
    await nut(sua, 'Lưu phiếu').click();
    await expect(sua).toBeHidden();
    await expect(nv.getByLabel('Số chính')).toContainText('31/03/2033');
    await expect(the(nv, 'Thông tin')).toContainText('Ghi chú sửa (giả)');
    await a.dong();
    await nv.context().close();
  });
});
