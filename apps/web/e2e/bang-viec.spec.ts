/**
 * Bảng việc và khóa sổ (S7-M2-g2) theo vai trò: sinh việc nhập liệu → NV gửi duyệt → TN trả lại → NV gửi lại →
 * TN xác nhận → TN khóa sổ → QL mở khóa; chốt điểm tháng. Việc sinh ở 2027 nên không đụng dữ liệu giả có sẵn.
 */
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { Api, chon, dangNhapBang, hop, khop, nut, o, UNG_VIEN } from './ho-tro';

const NGAY_CHAY = '2027-05-05';
const LY_DO = 'Thiếu số liệu (giả)';

interface Bo {
  nv: string;
  tn: string;
  ql: string;
  khach: { id: string; ten: string };
  viec: { id: string; code: string; ky: string; thang: string; buoc: string };
}

const nhom = (g: Page | Locator, ten: string) => g.getByRole('group', { name: ten });
const thoat = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const tenKy = (ky: string) => `${ky.slice(5)}/${ky.slice(0, 4)}`;

/** Ô đánh dấu lưu qua API rồi mới đổi, nên bấm rồi chờ chứ không dùng `check()`. */
async function tickHet(g: Locator) {
  // `count()` không tự chờ: đợi nhóm hiện (dữ liệu đã tải) rồi mới đếm.
  await expect(g).toBeVisible();
  const cac = g.getByRole('checkbox');
  const so = await cac.count();
  for (let i = 0; i < so; i++) {
    const c = cac.nth(i);
    if (!(await c.isChecked())) await c.click();
    await expect(c).toBeChecked();
  }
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

test('bảng việc: đổi liên tiếp nhân viên, kiểu xem, tháng không mất lựa chọn trước', async ({
  page,
  playwright,
}) => {
  // Nút đổi kiểu xem chỉ có khi người đang xem có khách trong tháng.
  const admin = await Api.dangNhap(playwright, 'admin');
  let coKhach = '';
  for (const u of UNG_VIEN.NV) {
    const a = await Api.dangNhap(playwright, u);
    const b = await admin.goi('GET', `/v1/work-board?ky=2026-11&nhan_vien_id=${a.me.id}`);
    if (b.body.hang?.length) coKhach = a.me.id;
    await a.dong();
    if (coKhach) break;
  }
  await admin.dong();
  expect(coKhach, 'cần một nhân viên có khách').toBeTruthy();

  await dangNhapBang(page, 'admin');
  await page.goto(`/work-board?ky=2026-11&nhan_vien_id=${coKhach}`);
  const nhanVien = chon(page, 'Nhân viên');
  await expect(nhanVien).toHaveValue(coKhach);
  await expect(nut(page, 'Lưới gọn')).toBeVisible();
  const nv = await nhanVien.locator('option').evaluateAll(
    (ds, cu) =>
      ds
        .map((d) => (d as HTMLOptionElement).value)
        .filter((v) => v && v !== cu)
        .pop(),
    coKhach,
  );
  expect(nv).toBeTruthy();
  const oNv = await nhanVien.elementHandle();
  const oKieu = await nut(page, 'Lưới gọn').elementHandle();
  const oThang = await o(page, 'Tháng').elementHandle();
  // Đổi cả ba trong cùng một lượt của trình duyệt, trước khi trang kịp vẽ lại.
  await page.evaluate(
    async ([s, nut_, thang, id]) => {
      const gan = (el: Element, lop: { prototype: object }, v: string) =>
        Object.getOwnPropertyDescriptor(lop.prototype, 'value')!.set!.call(el, v);
      gan(s as Element, HTMLSelectElement, id as string);
      (s as Element).dispatchEvent(new Event('change', { bubbles: true }));
      await Promise.resolve();
      (nut_ as HTMLButtonElement).click();
      await Promise.resolve();
      gan(thang as Element, HTMLInputElement, '2026-10');
      (thang as Element).dispatchEvent(new Event('input', { bubbles: true }));
    },
    [oNv, oKieu, oThang, nv] as const,
  );
  await expect(page).toHaveURL(/ky=2026-10/);
  await expect(page).toHaveURL(new RegExp(`nhan_vien_id=${nv}`));
  await expect(page).toHaveURL(/xem=gon/);
  await expect(nhanVien).toHaveValue(nv!);
  await expect(o(page, 'Tháng')).toHaveValue('2026-10');
});

test.describe.serial('bảng việc và khóa sổ', () => {
  let bo: Bo;
  let traMang: { id: string; mang: string } | null = null;

  test.afterAll(async ({ playwright }) => {
    if (!traMang) return;
    const admin = await Api.dangNhap(playwright, 'admin');
    const tk = await admin.goi('GET', `/v1/user-accounts/${traMang.id}`);
    await admin.goi(
      'PATCH',
      `/v1/user-accounts/${traMang.id}`,
      { mang: traMang.mang },
      khop(tk.body.version),
    );
    await admin.dong();
  });

  test('chuẩn bị: sinh một việc nhập liệu cho khách của nhân viên trong nhóm', async ({
    playwright,
  }) => {
    const admin = await Api.dangNhap(playwright, 'admin');
    const mau = (await admin.goi('GET', '/v1/task-templates')).body.rows.find(
      (m: { code: string }) => m.code === 'M04',
    );
    expect(mau).toBeTruthy();
    // Mẫu M04 của dữ liệu giả chỉ áp dụng cho dịch vụ, lĩnh vực hiếm khách có: nới ra để sinh được việc.
    const noi = await admin.goi(
      'PATCH',
      `/v1/task-templates/${mau.id}`,
      { ap_dung_dich_vu: [], ap_dung_linh_vuc: [] },
      khop(mau.version),
    );
    expect(noi.status).toBe(200);

    const nvTheoId = new Map<string, string>();
    for (const u of UNG_VIEN.NV) {
      const a = await Api.dangNhap(playwright, u);
      nvTheoId.set(a.me.id, u);
      await a.dong();
    }

    const ungVien: (Omit<Bo, 'viec' | 'ql'> & { viecId: string })[] = [];
    const daSinh = new Map<string, { id: string; nguoi_thuc_hien: string | null }>();
    for (const u of UNG_VIEN.TN) {
      const tn = await Api.dangNhap(playwright, u);
      const team = (await tn.goi('GET', '/v1/work-board/team')).body.hang as {
        nhan_vien_id: string;
      }[];
      const khoa = (await tn.goi('GET', '/v1/period-locks')).body.rows as {
        khach_hang_id: string;
        ten_khach_hang: string;
        nv_phu_trach: string | null;
      }[];
      const nvTrongNhom = new Set(team.map((r) => r.nhan_vien_id));
      for (const k of khoa) {
        const nv = k.nv_phu_trach;
        if (!nv || !nvTheoId.has(nv) || !nvTrongNhom.has(nv)) continue;
        let viec = daSinh.get(k.khach_hang_id);
        if (!viec) {
          const sinh = await admin.goi('POST', '/v1/recurring-tasks:generate', {
            ngay: NGAY_CHAY,
            mau_ids: [mau.id],
            khach_hang_ids: [k.khach_hang_id],
          });
          expect(sinh.status).toBe(200);
          viec = sinh.body.viec[0];
          if (viec) daSinh.set(k.khach_hang_id, viec);
        }
        if (!viec || viec.nguoi_thuc_hien !== nv) continue;
        // Trưởng nhóm khác mảng không thấy việc này, nên cũng không duyệt được.
        if ((await tn.goi('GET', `/v1/tasks/${viec.id}/review`)).status !== 200) continue;
        ungVien.push({
          nv: nvTheoId.get(nv)!,
          tn: u,
          khach: { id: k.khach_hang_id, ten: k.ten_khach_hang },
          viecId: viec.id,
        });
      }
      await tn.dong();
    }
    expect(ungVien.length, 'cần một khách của nhân viên trong nhóm trưởng nhóm').toBeGreaterThan(0);

    // Ưu tiên khách có tài khoản phải đối chiếu, để chạy qua cả phần đó trên giao diện.
    let tim: (typeof ungVien)[number] | undefined;
    for (const x of ungVien) {
      const r = await admin.goi('GET', `/v1/tasks/${x.viecId}/review`);
      if (r.body.doi_chieu.length) {
        tim = x;
        break;
      }
    }
    if (!tim) throw new Error('cần một khách có tài khoản đối chiếu');
    // Mảng Pháp lý không xem được màn nhập liệu, khóa sổ. Dữ liệu giả có thể giao khách kế toán cho
    // nhân viên mảng đó: mở mảng cho người này trong lúc chạy bộ test, `afterAll` trả lại.
    const tk = (await admin.goi('GET', '/v1/user-accounts')).body.rows.find(
      (u: { username: string }) => u.username === tim.nv,
    ) as { id: string; mang: string; version: number };
    if (tk.mang === 'phap_ly') {
      const doi = await admin.goi(
        'PATCH',
        `/v1/user-accounts/${tk.id}`,
        { mang: 'tat_ca' },
        khop(tk.version),
      );
      expect(doi.status, JSON.stringify(doi.body)).toBe(200);
      traMang = { id: tk.id, mang: tk.mang };
    }
    await admin.dong();

    let ql = '';
    for (const u of UNG_VIEN.QL) {
      const a = await Api.dangNhap(playwright, u);
      const rows = (await a.goi('GET', '/v1/period-locks')).body.rows;
      // Màn nhập liệu, khóa sổ không cho mảng Pháp lý xem.
      const xem = (a.me as { mang?: string }).mang !== 'phap_ly';
      if (xem && rows.some((r: { khach_hang_id: string }) => r.khach_hang_id === tim.khach.id)) {
        ql = u;
      }
      await a.dong();
      if (ql) break;
    }
    expect(ql, 'cần một quản lý thấy khách này').toBeTruthy();

    const id = tim.viecId;

    // Nhân viên tick sẵn mọi bước trừ bước đầu (bước đó làm trên giao diện).
    const nv = await Api.dangNhap(playwright, tim.nv);
    const v = (await nv.goi('GET', `/v1/tasks/${id}`)).body;
    expect(v.checklist.length).toBeGreaterThan(0);
    for (const c of v.checklist.slice(1)) {
      const r = await nv.goi('POST', `/v1/tasks/${id}/checklist/${c.id}:check`, { xong: true });
      expect(r.status).toBe(200);
    }
    await nv.dong();
    bo = {
      nv: tim.nv,
      tn: tim.tn,
      khach: tim.khach,
      ql,
      viec: {
        id,
        code: v.code,
        ky: v.ky,
        thang: v.han_xu_ly.slice(0, 7),
        buoc: v.checklist[0].noi_dung,
      },
    };
  });

  test('người duyệt mở việc chưa gửi: phải đồng ý mới tick thay, gửi thay thì hỏi lại', async ({
    page,
  }) => {
    await dangNhapBang(page, bo.tn);
    await page.goto(`/tasks/${bo.viec.id}`);
    const canh = page.getByRole('note', { name: 'Cảnh báo làm thay' });
    await expect(canh).toContainText('không xác nhận được');
    const buoc = page
      .getByRole('region', { name: 'Đầu mục kiểm tra' })
      .getByRole('checkbox', { name: bo.viec.buoc })
      .first();
    await expect(buoc).toBeDisabled();
    const duyet = page.getByRole('region', { name: 'Duyệt việc' });
    const tk = nhom(duyet, 'Đối chiếu tài khoản').getByRole('checkbox').first();
    await expect(tk).toBeDisabled();
    await nut(canh, 'Tôi vẫn tick thay').click();
    await expect(buoc).toBeEnabled();
    await expect(tk).toBeEnabled();

    await expect(nut(duyet, 'Gửi duyệt')).toHaveCount(0);
    await nut(duyet, 'Gửi duyệt thay').click();
    const hoi = nhom(duyet, 'Xác nhận gửi duyệt thay');
    await expect(hoi).toContainText('không xác nhận được');
    await nut(hoi, 'Thôi').click();
    await expect(hoi).toHaveCount(0);
  });

  test('nhân viên: thiếu bước bị chặn, đủ thì gửi duyệt', async ({ page }) => {
    await dangNhapBang(page, bo.nv);
    await page.goto(`/tasks/${bo.viec.id}`);
    const duyet = page.getByRole('region', { name: 'Duyệt việc' });
    await nut(duyet, 'Gửi duyệt').click();
    await expect(duyet.getByRole('alert')).toBeVisible();

    const buoc = page
      .getByRole('region', { name: 'Đầu mục kiểm tra' })
      .getByRole('checkbox', { name: bo.viec.buoc })
      .first();
    await buoc.click();
    await expect(buoc).toBeChecked();
    await tickHet(nhom(duyet, 'Đối chiếu tài khoản'));
    await nut(duyet, 'Gửi duyệt').click();
    await expect(duyet.getByRole('note')).toContainText('Đang chờ');
    await expect(nut(duyet, 'Xác nhận')).toHaveCount(0);
    // Đang chờ duyệt: checklist và đối chiếu đều khóa.
    await expect(buoc).toBeDisabled();
    for (const c of await nhom(duyet, 'Đối chiếu tài khoản').getByRole('checkbox').all()) {
      await expect(c).toBeDisabled();
    }

    const tab = page.getByRole('navigation', { name: 'Các trang Bảng việc' });
    await page.goto('/work-board');
    await expect(tab.getByRole('link', { name: 'Khóa sổ' })).toBeVisible();
    await expect(tab.getByRole('link', { name: 'Chờ duyệt' })).toHaveCount(0);
    await expect(tab.getByRole('link', { name: 'Nhóm' })).toHaveCount(0);
    await expect(chon(page, 'Nhân viên')).toHaveCount(0);
    await page.goto('/work-board/team');
    await expect(page.getByRole('main').getByRole('alert')).toContainText('không có quyền');
  });

  test('trưởng nhóm: trả lại với lý do và bước sai', async ({ page }) => {
    await dangNhapBang(page, bo.tn);
    await page.goto('/work-board/review');
    await nut(page, `Kiểm tra ${bo.viec.code}`).click();
    const h = hop(page, 'Duyệt việc');
    await expect(nut(h, 'Xác nhận')).toBeVisible();
    await quet(page, 'hộp duyệt việc');
    await nut(h, 'Trả lại').click();
    await o(h, 'Lý do trả lại').fill(LY_DO);
    await nhom(h, 'Bước làm sai (sẽ bỏ tick)')
      .getByRole('checkbox', { name: bo.viec.buoc })
      .first()
      .check();
    await nut(h, 'Trả lại việc').click();
    await expect(h.getByRole('table')).toContainText(LY_DO);
    await expect(nut(h, 'Xác nhận')).toHaveCount(0);
  });

  test('nhân viên: thấy ô bị trả lại trên bảng, làm lại rồi gửi', async ({ page }) => {
    await dangNhapBang(page, bo.nv);
    await page.goto(`/work-board?ky=${bo.viec.thang}`);
    const o_viec = page.getByRole('button', {
      name: new RegExp(`^${thoat(bo.khach.ten)}, Nhập liệu:`),
    });
    await expect(o_viec).toContainText('Bị trả lại');
    await quet(page, 'ma trận bảng việc');
    // Ma trận cuộn trong khung của nó, không đẩy rộng cả trang.
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
    ).toBeLessThanOrEqual(0);
    await o_viec.click();
    const h = hop(page, 'Duyệt việc');
    await tickHet(nhom(h, 'Đầu mục kiểm tra'));
    await tickHet(nhom(h, 'Đối chiếu tài khoản'));
    await nut(h, 'Gửi duyệt').click();
    await expect(h.getByRole('note')).toContainText('Đang chờ');
  });

  test('lưới gọn trên điện thoại và bản in đúng bộ lọc', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await dangNhapBang(page, bo.nv);
    // Màn hẹp, chưa chọn kiểu: mở lưới gọn.
    await page.goto(`/work-board?ky=${bo.viec.thang}`);
    const luoi = page.getByRole('region', { name: 'Lưới gọn khách và nhóm việc' });
    await expect(luoi).toBeVisible();
    await quet(page, 'lưới gọn');
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
    ).toBeLessThanOrEqual(0);

    await page.getByRole('searchbox', { name: 'Tìm khách' }).fill(bo.khach.ten);
    await expect(luoi.locator('tbody tr')).toHaveCount(1);
    await luoi
      .getByRole('button', { name: new RegExp(`^${thoat(bo.khach.ten)}, .*đang làm hoặc chờ$`) })
      .first()
      .click();
    const nhomViec = page.getByRole('dialog').filter({ hasText: bo.khach.ten });
    await nhomViec.getByRole('button', { name: /Nhập liệu:/ }).click();
    await expect(hop(page, 'Duyệt việc')).toBeVisible();
    await nut(hop(page, 'Duyệt việc'), 'Đóng').click();

    // Bản in: đúng khách đã lọc, có dòng điều kiện, không có bộ lọc.
    await page.emulateMedia({ media: 'print' });
    await expect(page.getByText(/· Tìm ".*" · 1\/\d+ khách/)).toBeVisible();
    await expect(luoi.locator('tbody tr')).toHaveCount(1);
    await expect(luoi.locator('button.o-gon').first()).toBeVisible();
    await expect(page.getByRole('searchbox', { name: 'Tìm khách' })).toBeHidden();
    await page.emulateMedia({ media: 'screen' });

    // Ma trận: ô việc là nút, vẫn phải hiện khi in.
    await nut(page, 'Ma trận').click();
    await expect(page).toHaveURL(/xem=ma-tran/);
    await page.emulateMedia({ media: 'print' });
    await expect(
      page.getByRole('button', { name: new RegExp(`^${thoat(bo.khach.ten)}, Nhập liệu:`) }),
    ).toBeVisible();
  });

  test('trưởng nhóm: xác nhận rồi khóa sổ, không có nút mở khóa', async ({ page }) => {
    await dangNhapBang(page, bo.tn);
    // Việc chưa xác nhận thì không chọn được để khóa sổ.
    const dong = page.getByRole('row').filter({ hasText: bo.khach.ten });
    await page.goto(`/accounting-entry?ky=${bo.viec.ky}`);
    await expect(dong).toContainText('Chờ duyệt');
    await expect(dong.getByRole('checkbox')).toHaveCount(0);

    await page.goto('/work-board/review');
    await nut(page, `Kiểm tra ${bo.viec.code}`).click();
    const h = hop(page, 'Duyệt việc');
    await nut(h, 'Xác nhận').click();
    // Chưa tick mục kiểm tra: API từ chối.
    await nut(h, 'Xác nhận hoàn thành').click();
    await expect(h.getByRole('alert')).toBeVisible();
    for (const c of await nhom(h, 'Mục đã kiểm tra').getByRole('checkbox').all()) await c.check();
    await nut(h, 'Xác nhận hoàn thành').click();
    await expect(h.getByText('Hoàn thành', { exact: true })).toBeVisible();
    await nut(h, 'Đóng').click();

    await page.goto(`/accounting-entry?ky=${bo.viec.ky}`);
    await expect(dong).toContainText('Đã xác nhận');
    await dong.getByRole('checkbox').check();
    await nut(page, 'Khóa sổ (1)').click();
    const hoi = page.getByRole('dialog', { name: /^Khóa sổ/ });
    await expect(hoi).toContainText(
      `Xác nhận đã khóa sổ tháng ${tenKy(bo.viec.ky)} trên phần mềm kế toán cho 1 khách?`,
    );
    await nut(hoi, 'Thôi').click();
    await expect(hoi).toBeHidden();
    await expect(dong).toContainText('Đã xác nhận');
    await nut(page, 'Khóa sổ (1)').click();
    await nut(hoi, 'Xác nhận khóa sổ').click();
    await expect(page.getByRole('status').filter({ hasText: 'Đã khóa sổ 1 khách' })).toBeVisible();
    await expect(dong).toContainText('Đã khóa');
    await expect(nut(dong, 'Mở khóa')).toHaveCount(0);
  });

  test('nhân viên: chỉ xem khóa sổ; việc đã khóa không đối chiếu được', async ({ page }) => {
    await dangNhapBang(page, bo.nv);
    await page.goto(`/accounting-entry?ky=${bo.viec.ky}`);
    const dong = page.getByRole('row').filter({ hasText: bo.khach.ten });
    await expect(dong).toContainText('Đã khóa');
    await expect(dong.getByRole('checkbox')).toHaveCount(0);
    await expect(page.getByRole('button', { name: /^Khóa sổ/ })).toHaveCount(0);
    await nut(dong, `Mở ${bo.viec.code}`).click();
    const h = hop(page, 'Duyệt việc');
    await expect(h).toContainText(`Đã khóa sổ ${tenKy(bo.viec.ky)}`);
    for (const c of await nhom(h, 'Đối chiếu tài khoản').getByRole('checkbox').all()) {
      await expect(c).toBeDisabled();
    }
  });

  test('quản lý: mở khóa bắt lý do, việc về Đang làm', async ({ page, playwright }) => {
    await dangNhapBang(page, bo.ql);
    await page.goto(`/accounting-entry?ky=${bo.viec.ky}`);
    const dong = page.getByRole('row').filter({ hasText: bo.khach.ten });
    await nut(dong, 'Mở khóa').click();
    const h = page.getByRole('dialog', { name: /^Mở khóa sổ/ });
    await o(h, 'Lý do mở khóa').fill('Khách bổ sung hóa đơn (giả)');
    await nut(h, 'Xác nhận mở khóa').click();
    await expect(page.getByRole('status').filter({ hasText: 'Đã mở khóa sổ' })).toBeVisible();
    await expect(dong).toContainText('Đang sửa sau mở khóa');
    await expect(dong).toContainText('Khách bổ sung hóa đơn (giả)');

    const nv = await Api.dangNhap(playwright, bo.nv);
    expect((await nv.goi('GET', `/v1/tasks/${bo.viec.id}`)).body.trang_thai).toBe('dang_lam');
    await nv.dong();
  });

  test('ô chọn tháng: gõ bằng phím không nhảy qua năm dở dang', async ({ page }) => {
    await dangNhapBang(page, 'admin');
    await page.goto('/work-board?ky=2026-11');
    const thang = o(page, 'Tháng');
    await expect(thang).toHaveValue('2026-11');
    const daQua: string[] = [];
    page.on('framenavigated', () => daQua.push(new URL(page.url()).search));
    await thang.focus();
    await page.keyboard.type('03');
    await page.keyboard.press('Tab');
    await page.keyboard.type('2025', { delay: 250 });
    await expect(page).toHaveURL(/ky=2025-03/);
    await expect(thang).toHaveValue('2025-03');
    expect(daQua.filter((s) => /ky=0/.test(s))).toEqual([]);

    // Trình duyệt không có bộ chọn tháng thì đây là ô chữ.
    await thang.evaluate((el: HTMLInputElement) => {
      el.type = 'text';
      // React gán lại `type` mỗi lần render; chặn để ô giữ nguyên là ô chữ.
      Object.defineProperty(el, 'type', { get: () => 'text', set: () => {} });
    });
    await thang.fill('');
    await thang.pressSequentially('2024-12', { delay: 50 });
    await expect(thang).toHaveValue('2024-12');
    await expect(page).toHaveURL(/ky=2024-12/);
  });

  test('ô chọn tháng: URL đổi chậm không ghi đè năm đang gõ', async ({ page }) => {
    await dangNhapBang(page, 'admin');
    await page.goto('/work-board?ky=2026-11');
    const thang = o(page, 'Tháng');
    await expect(thang).toHaveValue('2026-11');
    // Gõ xong tháng rồi gõ tiếp sang năm trước khi trang nhận tháng vừa gửi từ URL.
    await thang.evaluate(async (el: HTMLInputElement) => {
      const gan = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
      for (const v of ['2026-03', '0002-03']) {
        gan.call(el, v);
        el.dispatchEvent(new Event('input', { bubbles: true }));
        await Promise.resolve();
      }
    });
    await expect(page).toHaveURL(/ky=2026-03/);
    await expect(page.getByText(/· tháng 03\/2026/)).toBeVisible();
    await expect(thang).toHaveValue('0002-03');
    // Gõ xong năm thì URL theo.
    await thang.fill('2025-03');
    await expect(page).toHaveURL(/ky=2025-03/);
    await expect(thang).toHaveValue('2025-03');

    // Tháng đổi từ bên ngoài (menu bỏ `ky`) thì ô vẫn theo URL.
    await page
      .getByRole('navigation', { name: 'Menu chính' })
      .getByRole('link', { name: 'Bảng việc' })
      .click();
    await expect(page).toHaveURL(/\/work-board$/);
    await expect(thang).not.toHaveValue('2025-03');
  });

  test('chốt điểm: tháng hiện tại khóa nút, tháng đã qua thì chốt', async ({ page }) => {
    await dangNhapBang(page, 'admin');
    await page.goto('/work-board/team');
    await expect(nut(page, 'Chốt điểm tháng')).toBeDisabled();
    await expect(page.getByText('Chỉ chốt tháng đã qua.')).toBeVisible();

    // Tháng trước mọi việc của dữ liệu giả nên không còn việc chờ duyệt nào chặn.
    await page.goto('/work-board/team?ky=2020-01');
    await nut(page, 'Chốt điểm tháng').click();
    const h = page.getByRole('dialog', { name: /^Chốt điểm tháng/ });
    await nut(h, 'Xác nhận chốt').click();
    await expect(h).toBeHidden();
    await expect(
      page.getByRole('status').filter({ hasText: 'Đã chốt điểm tháng 01/2020' }),
    ).toBeVisible();
  });
});
