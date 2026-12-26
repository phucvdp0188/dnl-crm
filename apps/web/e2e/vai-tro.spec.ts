/**
 * Phân quyền theo vai trò trên API thật (ADR-004): menu, nút, 403, phạm vi dữ liệu, thu và hoàn tiền.
 * Mong đợi lấy từ ma trận mặc định trong `@dnl/domain` (chép từ `Config.js:PERMISSIONS`).
 * Tài khoản là dữ liệu giả của e2e; chọn tài khoản theo dữ liệu phụ trách thực tế, không giả định.
 */
import { MA_TRAN_MAC_DINH, type MaVaiTro } from '@dnl/domain';
import { expect, test, type Page, type PlaywrightWorkerArgs } from '@playwright/test';
import { Api, type Dong, dangNhapBang, hop, nut, UNG_VIEN, type Vai } from './ho-tro';

const VAI: Vai[] = ['NV', 'TN', 'QL', 'AD'];
const coQuyen = (vai: Vai, ma: string) =>
  (MA_TRAN_MAC_DINH[vai as MaVaiTro] as Set<string>).has(ma);

/** Menu như thiết kế: tên mục và mã quyền cần có (không có mã thì ai cũng thấy; `a|b`: một trong hai). */
const MENU: [string, string | null][] = [
  ['Tổng quan', null],
  ['Cơ hội', 'CO_HOI'],
  ['Người liên hệ', 'CO_HOI'],
  ['Khách hàng', 'KH_XEM'],
  ['Zalo chờ gán', 'TD_GUI'],
  ['Tổng quan bán hàng', 'DH_XEM'],
  ['Báo giá', 'HD_XEM'],
  ['Hợp đồng', 'HD_XEM'],
  ['Đơn hàng', 'DH_XEM'],
  ['Gia hạn dịch vụ', 'GH_XEM'],
  ['Khảo sát hài lòng', 'KH_XEM'],
  ['Khách gửi đối tác', 'DH_XEM'],
  ['Dự án', 'DA_XEM'],
  ['Công việc', 'KH_XEM'],
  ['Việc định kỳ', null],
  ['Bảng việc', 'KH_XEM'],
  ['Nhập liệu PMKT', 'KH_XEM'],
  ['Báo cáo & duyệt', 'KH_XEM'],
  ['Hồ sơ & dữ liệu', 'KH_XEM'],
  ['Đề xuất nội bộ', 'DX_TAO'],
  ['Báo cáo công việc', 'BCNV_LAP|BCNV_XEM'],
  ['Bàn giao', 'BG_NV|BG_KH'],
  ['Hiệu suất', null],
  ['KPI & thù lao', null],
  ['KPI kế toán', null],
  ['Công nợ', 'CN_XEM'],
  ['Đối tác', 'DT_QL'],
  ['Người giới thiệu', 'HH_QL'],
  ['Hoa hồng', 'HH_QL'],
  ['Sổ thu chi', 'CN_XEM'],
  ['Lãi lỗ', 'GIA_NHAP|DT_QL'],
  ['Người dùng', 'ND_QL'],
  ['Sức khỏe hệ thống', 'CAIDAT'],
  ['Hướng dẫn', null],
  ['Cài đặt', null],
];

const menuChinh = (page: Page) => page.getByRole('navigation', { name: 'Menu chính' });

interface Ngu {
  api: Api;
  khach: Dong[];
  don: Dong[];
}

/** Tài khoản đầu tiên của vai trò có ít nhất một khách và một đơn trong phạm vi. */
async function chonTaiKhoan(
  playwright: PlaywrightWorkerArgs['playwright'],
  vai: Vai,
  can: (n: Ngu) => boolean,
): Promise<Ngu> {
  for (const ten of UNG_VIEN[vai]) {
    const api = await Api.dangNhap(playwright, ten);
    expect(api.me.vai_tro.code, `${ten} phải là ${vai}`).toBe(vai === 'AD' ? 'AD' : vai);
    const n: Ngu = {
      api,
      khach: await api.tatCa('/v1/customers'),
      don: await api.tatCa('/v1/orders'),
    };
    if (can(n)) return n;
    await api.dong();
  }
  throw new Error(`Dữ liệu giả không có tài khoản ${vai} phù hợp`);
}
const conNo = (d: Dong) => (d.con_lai ?? 0) > 0 && d.trang_thai !== 'huy';
const daThu = (d: Dong) => (d.da_thu ?? 0) > 0;

for (const vai of VAI) {
  test(`menu và quyền của ${vai} khớp ma trận`, async ({ page, playwright }) => {
    const ten = UNG_VIEN[vai][0]!;
    const api = await Api.dangNhap(playwright, ten);
    expect([...api.me.permissions].sort()).toEqual([...MA_TRAN_MAC_DINH[vai as MaVaiTro]].sort());
    await dangNhapBang(page, ten);
    // Hồ sơ & dữ liệu ẩn với mảng Pháp lý (API chặn nợ thuế, BHXH).
    const phapLy = (api.me as { mang?: string }).mang === 'phap_ly';
    const mong = MENU.filter(
      ([t, q]) =>
        (!q || q.split('|').some((m) => coQuyen(vai, m))) && !(phapLy && t === 'Hồ sơ & dữ liệu'),
    ).map(([t]) => t);
    // So tên truy cập, không so chữ: huy hiệu việc quá hạn (aria-hidden) nằm trong link "Bảng việc"
    // và tải xong lúc nào tùy máy.
    const muc = menuChinh(page).getByRole('link');
    await expect(muc).toHaveCount(mong.length);
    for (const [i, ten] of mong.entries()) await expect(muc.nth(i)).toHaveAccessibleName(ten);
    // Người dùng chỉ Admin
    expect(mong.includes('Người dùng')).toBe(vai === 'AD');
    await page.goto('/users');
    if (vai === 'AD') {
      await expect(page.getByRole('heading', { level: 1, name: 'Người dùng' })).toBeVisible();
    } else {
      await expect(page.getByText('Bạn không có quyền quản lý người dùng.')).toBeVisible();
    }
    await api.dong();
  });
}

for (const vai of VAI) {
  test(`nút theo quyền của ${vai}`, async ({ page, playwright }) => {
    const n = await chonTaiKhoan(playwright, vai, (x) => x.khach.length > 0 && x.don.some(conNo));
    await dangNhapBang(page, n.api.me.username);

    await page.goto('/customers');
    await expect(page.getByRole('heading', { level: 1, name: 'Khách hàng' })).toBeVisible();
    await expect(nut(page, 'Thêm khách hàng')).toHaveCount(coQuyen(vai, 'KH_SUA') ? 1 : 0);
    await page.goto(`/customers/${n.khach[0]!.id}`);
    await expect(page.getByRole('heading', { level: 1 })).toContainText(
      n.khach[0]!.ten_dn ?? n.khach[0]!.code,
    );
    await expect(nut(page, 'Sửa')).toHaveCount(coQuyen(vai, 'KH_SUA') ? 1 : 0);
    await expect(page.getByRole('link', { name: 'Tạo báo giá' })).toHaveCount(
      coQuyen(vai, 'HD_SUA') ? 1 : 0,
    );

    await page.goto('/projects');
    await expect(page.getByRole('heading', { level: 1, name: 'Dự án' })).toBeVisible();
    await expect(nut(page, 'Tạo dự án')).toHaveCount(coQuyen(vai, 'DA_TAO') ? 1 : 0);

    // Đơn còn nợ: thu tiền cần DH_SUA + CN_THU
    await page.goto(`/orders/${n.don.find(conNo)!.id}`);
    await expect(page.getByRole('heading', { level: 1, name: /^Đơn hàng DH/ })).toBeVisible();
    await expect(nut(page, 'Ghi nhận thu tiền')).toHaveCount(
      coQuyen(vai, 'DH_SUA') && coQuyen(vai, 'CN_THU') ? 1 : 0,
    );
    // Đơn đã thu tiền: hoàn tiền cần DT_QL
    const daThuDon = n.don.find(daThu)!;
    if (daThuDon) {
      await page.goto(`/orders/${daThuDon.id}`);
      await expect(page.getByRole('heading', { level: 1, name: /^Đơn hàng DH/ })).toBeVisible();
      await expect(nut(page, 'Hoàn tiền')).toHaveCount(coQuyen(vai, 'DT_QL') ? 1 : 0);
    }
    await n.api.dong();
  });
}

test('gọi trái quyền thì API trả 403', async ({ playwright }) => {
  const nv = await chonTaiKhoan(playwright, 'NV', (x) => x.khach.length > 0 && x.don.some(daThu));
  const tn = await chonTaiKhoan(playwright, 'TN', (x) => x.don.some(daThu));
  const ql = await chonTaiKhoan(playwright, 'QL', (x) => x.khach.length > 0);

  for (const { api } of [nv, tn, ql]) {
    expect((await api.goi('GET', '/v1/user-accounts')).status, api.me.username).toBe(403);
    expect(
      (await api.goi('POST', '/v1/user-accounts', { username: 'x.y', ho_ten: 'X', vai_tro: 'NV' }))
        .status,
    ).toBe(403);
  }
  // Hoàn tiền cần DT_QL: NV và TN bị chặn, kể cả đơn trong phạm vi.
  for (const n of [nv, tn]) {
    const d = n.don.find(daThu)!;
    const r = await n.api.goi('POST', `/v1/orders/${d.id}:refund`, { so_tien: 1 });
    expect(r.status, `${n.api.me.username} hoàn tiền`).toBe(403);
  }
  // NV không có KH_SUA, DA_TAO.
  const k = nv.khach[0]!;
  const sua = await nv.api.goi(
    'PATCH',
    `/v1/customers/${k.id}`,
    { ghi_chu: 'x' },
    { 'If-Match': `"${k.version}"` },
  );
  expect(sua.status).toBe(403);
  const duAn = await nv.api.goi('POST', '/v1/projects', { khach_hang_id: k.id, loai_da: 'x' });
  expect(duAn.status).toBe(403);
  for (const n of [nv, tn, ql]) await n.api.dong();
});

test('NV chỉ thấy khách mình phụ trách, khách ngoài phạm vi không lộ dữ liệu', async ({
  page,
  playwright,
}) => {
  const admin = await Api.dangNhap(playwright, 'admin');
  const tatCa = await admin.tatCa('/v1/customers');
  const nv = await chonTaiKhoan(
    playwright,
    'NV',
    (x) => x.khach.length > 0 && x.khach.length < tatCa.length,
  );
  const trong = new Set(nv.khach.map((k) => k.id));
  expect(nv.khach.length).toBeLessThan(tatCa.length);
  for (const id of trong) expect(tatCa.some((k) => k.id === id)).toBe(true);

  const ngoai = tatCa.find((k) => !trong.has(k.id))!;
  // API: 404, không nói khách có tồn tại; thân phản hồi không chứa tên hay mã khách.
  const r = await nv.api.goi('GET', `/v1/customers/${ngoai.id}`);
  expect(r.status).toBe(404);
  expect(JSON.stringify(r.body)).not.toContain(ngoai.ten_dn ?? ngoai.code);
  // Tham chiếu ngoài phạm vi trong body: 403 out_of_scope.
  const baoGia = await nv.api.goi('POST', '/v1/projects', {
    khach_hang_id: ngoai.id,
    loai_da: 'x',
  });
  expect(baoGia.status).toBe(403);
  // Đơn của khách ngoài phạm vi cũng không thấy được.
  const donNgoai = (await admin.tatCa('/v1/orders')).find((d) => d.khach_hang_id === ngoai.id);
  if (donNgoai) expect((await nv.api.goi('GET', `/v1/orders/${donNgoai.id}`)).status).toBe(404);

  // Web: danh sách chỉ có khách của mình; URL khách ngoài phạm vi chỉ báo lỗi chung.
  await dangNhapBang(page, nv.api.me.username);
  await page.goto('/customers');
  await expect(page.getByRole('heading', { level: 1, name: 'Khách hàng' })).toBeVisible();
  await expect(
    page.getByRole('link', { name: nv.khach[0]!.ten_dn ?? nv.khach[0]!.code }),
  ).toBeVisible();
  await expect(page.getByText(ngoai.ten_dn ?? ngoai.code, { exact: true })).toHaveCount(0);
  await page.goto(`/customers/${ngoai.id}`);
  await expect(page.locator('p[role="alert"]')).toBeVisible();
  await expect(page.getByText(ngoai.ten_dn ?? ngoai.code)).toHaveCount(0);
  if (ngoai.mst) await expect(page.getByText(String(ngoai.mst))).toHaveCount(0);

  await admin.dong();
  await nv.api.dong();
});

test('TN và QL thấy khách của cả cây, rộng hơn NV', async ({ playwright }) => {
  const nv = await chonTaiKhoan(playwright, 'NV', (x) => x.khach.length > 0);
  const tn = await chonTaiKhoan(playwright, 'TN', (x) => x.khach.length > 0);
  const ql = await chonTaiKhoan(playwright, 'QL', (x) => x.khach.length > 0);
  expect(ql.khach.length).toBeGreaterThanOrEqual(tn.khach.length);
  expect(tn.khach.length).toBeGreaterThanOrEqual(nv.khach.length);
  for (const n of [nv, tn, ql]) await n.api.dong();
});

test('thu tiền: NV thu được bằng web; hoàn tiền chỉ QL', async ({ page, playwright }) => {
  const nv = await chonTaiKhoan(playwright, 'NV', (x) => x.don.some(conNo));
  const don = nv.don.find(conNo)!;
  await dangNhapBang(page, nv.api.me.username);
  await page.goto(`/orders/${don.id}`);
  await nut(page, 'Ghi nhận thu tiền').click();
  await nut(hop(page, 'Ghi nhận thu tiền'), 'Ghi phiếu thu').click();
  await expect(
    page
      .getByRole('status')
      .filter({ hasText: /đã thanh toán/i })
      .or(page.getByText('Đã thanh toán', { exact: true })),
  ).toBeVisible();
  // Sau khi thu, đơn có tiền đã thu nhưng NV vẫn không có nút Hoàn tiền.
  await expect(nut(page, 'Hoàn tiền')).toHaveCount(0);
  const hoanNv = await nv.api.goi('POST', `/v1/orders/${don.id}:refund`, { so_tien: 1 });
  expect(hoanNv.status).toBe(403);

  // QL có đơn đã thu trong phạm vi: thấy nút và hoàn được qua web.
  const ql = await chonTaiKhoan(playwright, 'QL', (x) => x.don.some(daThu));
  const donQl = ql.don.find(daThu)!;
  const truoc = donQl.da_thu as number;
  await nut(page, 'Đăng xuất').click();
  await expect(page).toHaveURL(/\/login/);
  await dangNhapBang(page, ql.api.me.username);
  await page.goto(`/orders/${donQl.id}`);
  await expect(nut(page, 'Hoàn tiền')).toBeVisible();
  const r = await ql.api.goi('POST', `/v1/orders/${donQl.id}:refund`, { so_tien: 1 });
  expect(r.status).toBe(201);
  const sau = await ql.api.goi('GET', `/v1/orders/${donQl.id}`);
  expect(sau.body.da_thu).toBe(truoc - 1);
  await nv.api.dong();
  await ql.api.dong();
});
