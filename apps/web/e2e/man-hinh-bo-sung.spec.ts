/**
 * Màn hình bổ sung (S6g): hợp đồng (sửa, kích hoạt, thanh lý), dự án và công việc (sửa),
 * gắn đơn, dự án vào cơ hội, tạo và sửa đơn thủ công. Đường đúng bằng Admin qua giao diện;
 * chặn quyền và phạm vi kiểm bằng NV, TN, QL (nút theo ma trận, API 403/404/409).
 * Dữ liệu dựng bằng API trong database `dnl_e2e` (tạo lại mỗi lần chạy).
 */
import { MA_TRAN_MAC_DINH, type MaVaiTro } from '@dnl/domain';
import { expect, test, type Page } from '@playwright/test';
import {
  Api,
  chon,
  dangNhap,
  dangNhapBang,
  DICH_VU,
  hop,
  khop,
  LOAI_DU_AN,
  nut,
  o,
  taoDon,
  taoHopDongNhap,
  UNG_VIEN,
  type Dong,
  type Vai,
} from './ho-tro';

const coQuyen = (vai: Vai, ma: string) =>
  (MA_TRAN_MAC_DINH[vai as MaVaiTro] as Set<string>).has(ma);
const h1 = (page: Page) => page.getByRole('heading', { level: 1 });
const homNay = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' });
const congNgay = (n: number) => {
  const d = new Date(`${homNay()}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
const duoi = () => Math.random().toString(36).slice(2, 7).toUpperCase();

/** Tài khoản đầu tiên của vai trò có ít nhất một khách trong phạm vi. */
async function nguoiCoKhach(playwright: Parameters<typeof Api.dangNhap>[0], vai: Vai) {
  for (const ten of UNG_VIEN[vai]) {
    const api = await Api.dangNhap(playwright, ten);
    const khach = await api.tatCa('/v1/customers');
    if (khach.length) return { api, khach };
    await api.dong();
  }
  throw new Error(`Không có tài khoản ${vai} nào có khách`);
}

// ── 1. Hợp đồng ────────────────────────────────────────────────────────────────────────────
test('hợp đồng: sửa, kích hoạt (báo thiếu), thanh lý bằng giao diện', async ({
  page,
  playwright,
}) => {
  const admin = await Api.dangNhap(playwright, 'admin');
  const khach = (await admin.tatCa('/v1/customers'))[0]!;
  const { hd } = await taoHopDongNhap(admin, khach.id);
  expect(hd.trang_thai).toBe('nhap');

  // Thiếu số hợp đồng: API chặn kích hoạt và nói rõ.
  const sua = await admin.goi('PATCH', `/v1/contracts/${hd.id}`, { so_hd: null }, khop(hd.version));
  expect(sua.status).toBe(200);

  await dangNhap(page);
  await page.goto(`/contracts/${hd.id}`);
  await expect(h1(page)).toContainText('Hợp đồng');
  await nut(page, 'Kích hoạt').click();
  await expect(hop(page, 'Kích hoạt hợp đồng')).toContainText('sang Hiệu lực');
  await nut(hop(page, 'Kích hoạt hợp đồng'), 'Kích hoạt hợp đồng').click();
  await expect(hop(page, 'Kích hoạt hợp đồng').getByRole('alert')).toContainText(
    'chưa có số hợp đồng',
  );
  await page.keyboard.press('Escape');

  // Sửa khi Nháp: mọi trường.
  const so = `E2E-${duoi()}/2026`;
  await nut(page, 'Sửa').click();
  const form = hop(page, 'Sửa hợp đồng');
  await o(form, 'Số hợp đồng').fill(so);
  await form.getByLabel('Ngày ký').fill(homNay());
  await form.getByLabel('Từ ngày').fill(homNay());
  await form.getByLabel('Đến ngày').fill(congNgay(60));
  await o(form, 'Giá trị (₫)').fill('5000000');
  await o(form, 'Ghi chú').fill('Ghi chú e2e');
  await nut(form, 'Lưu hợp đồng').click();
  await expect(h1(page)).toContainText(so);
  await expect(page.getByText('5.000.000 ₫')).toBeVisible();

  // Từ ngày sau đến ngày: báo ngay trên web, chưa gửi.
  await nut(page, 'Sửa').click();
  await form.getByLabel('Từ ngày').fill(congNgay(90));
  await nut(form, 'Lưu hợp đồng').click();
  await expect(form.getByRole('alert')).toContainText('Từ ngày phải trước đến ngày');
  await page.keyboard.press('Escape');

  // Kích hoạt.
  await nut(page, 'Kích hoạt').click();
  await nut(hop(page, 'Kích hoạt hợp đồng'), 'Kích hoạt hợp đồng').click();
  await expect(page.getByText('Hiệu lực', { exact: true })).toBeVisible();
  await expect(nut(page, 'Kích hoạt')).toHaveCount(0);

  // Sau Nháp: trường khóa, chỉ còn ghi chú và link.
  await nut(page, 'Sửa').click();
  await expect(o(hop(page, 'Sửa hợp đồng'), 'Số hợp đồng')).toBeDisabled();
  await expect(hop(page, 'Sửa hợp đồng')).toContainText('chỉ sửa được ghi chú');
  await o(hop(page, 'Sửa hợp đồng'), 'Link file hợp đồng').fill('https://example.test/hd.pdf');
  await nut(hop(page, 'Sửa hợp đồng'), 'Lưu hợp đồng').click();
  await expect(page.getByText('https://example.test/hd.pdf')).toBeVisible();

  // Thanh lý: nút xác nhận chỉ bật khi tick, cần lý do.
  await nut(page, 'Thanh lý').click();
  const tl = hop(page, 'Thanh lý hợp đồng');
  await expect(tl).toContainText('Khó hoàn tác');
  await expect(nut(tl, 'Thanh lý hợp đồng')).toBeDisabled();
  await tl.getByLabel('Tôi hiểu thanh lý khó hoàn tác').check();
  await nut(tl, 'Thanh lý hợp đồng').click();
  // Lý do là ô bắt buộc: trình duyệt chặn gửi, hộp thoại vẫn mở.
  await expect(tl).toBeVisible();
  await tl.getByLabel('Lý do thanh lý').fill('Khách ngừng dịch vụ (e2e)');
  await nut(tl, 'Thanh lý hợp đồng').click();
  await expect(page.getByText('Khách ngừng dịch vụ (e2e)')).toBeVisible();
  await expect(nut(page, 'Thanh lý')).toHaveCount(0);
  await expect(nut(page, 'Sửa')).toHaveCount(0);
  await expect(nut(page, 'Kích hoạt')).toHaveCount(0);
  await admin.dong();
});

for (const vai of ['NV', 'TN', 'QL'] as const) {
  test(`hợp đồng: nút theo quyền và API chặn của ${vai}`, async ({ page, playwright }) => {
    const n = await nguoiCoKhach(playwright, vai);
    const admin = await Api.dangNhap(playwright, 'admin');
    const tatCa = await admin.tatCa('/v1/customers');
    const trong = new Set(n.khach.map((k) => k.id));
    const { hd } = await taoHopDongNhap(n.api, n.khach[0]!.id);

    await dangNhapBang(page, n.api.me.username);
    await page.goto(`/contracts/${hd.id}`);
    await expect(h1(page)).toContainText('Hợp đồng');
    const co = coQuyen(vai, 'HD_SUA') ? 1 : 0;
    await expect(nut(page, 'Sửa')).toHaveCount(co);
    await expect(nut(page, 'Kích hoạt')).toHaveCount(co);
    await expect(nut(page, 'Thanh lý')).toHaveCount(co);

    // Trạng thái chặn: thanh lý rồi thì không thanh lý, sửa, kích hoạt lại được.
    const tl = await n.api.goi(
      'POST',
      `/v1/contracts/${hd.id}:liquidate`,
      { ly_do: 'e2e' },
      khop(hd.version),
    );
    expect(tl.status).toBe(200);
    const lai = await n.api.goi(
      'POST',
      `/v1/contracts/${hd.id}:liquidate`,
      { ly_do: 'e2e' },
      khop(tl.body.version),
    );
    expect(lai.status).toBe(409);
    expect(lai.body.code).toBe('hop_dong_da_thanh_ly');
    const khoa = await n.api.goi(
      'PATCH',
      `/v1/contracts/${hd.id}`,
      { so_hd: 'X' },
      khop(tl.body.version),
    );
    expect(khoa.status).toBe(409);
    expect(khoa.body.code).toBe('hop_dong_khong_sua');
    const cu = await n.api.goi('PATCH', `/v1/contracts/${hd.id}`, { ghi_chu: 'a' }, khop(1));
    expect(cu.status).toBe(409);
    expect(cu.body.code).toBe('version_conflict');

    // Phạm vi: hợp đồng của khách ngoài phạm vi thì 404.
    const ngoai = tatCa.find((k: Dong) => !trong.has(k.id));
    if (ngoai) {
      const { hd: hdNgoai } = await taoHopDongNhap(admin, ngoai.id);
      for (const [pt, duong, body] of [
        ['PATCH', `/v1/contracts/${hdNgoai.id}`, { ghi_chu: 'x' }],
        ['POST', `/v1/contracts/${hdNgoai.id}:activate`, undefined],
        ['POST', `/v1/contracts/${hdNgoai.id}:liquidate`, { ly_do: 'x' }],
      ] as const) {
        const r = await n.api.goi(pt, duong, body, khop(hdNgoai.version));
        expect(r.status, `${vai} ${pt} ${duong}`).toBe(404);
      }
    }
    await n.api.dong();
    await admin.dong();
  });
}

// ── 2. Dự án và công việc ──────────────────────────────────────────────────────────────────
test('dự án và công việc: sửa bằng giao diện', async ({ page, playwright }) => {
  const admin = await Api.dangNhap(playwright, 'admin');
  const khach = (await admin.tatCa('/v1/customers'))[0]!;
  const du = await admin.goi('POST', '/v1/projects', {
    khach_hang_id: khach.id,
    loai_da: LOAI_DU_AN,
    ten_da: 'Dự án e2e S6g',
    sinh_viec: true,
  });
  expect(du.status).toBe(201);
  const p = du.body;

  await dangNhap(page);
  await page.goto(`/projects/${p.id}`);
  await expect(h1(page)).toContainText('Dự án e2e S6g');
  await nut(page, 'Sửa').click();
  let f = hop(page, 'Sửa dự án');
  await o(f, 'Tên dự án').fill('Dự án e2e đã đổi');
  await o(f, 'Doanh thu (₫)').fill('7000000');
  // Dự án nhập tay: đổi doanh thu mà không ghi lý do thì báo.
  await nut(f, 'Lưu dự án').click();
  await expect(f.getByRole('alert')).toContainText('phải ghi lý do');
  await o(f, 'Lý do sửa doanh thu').fill('Thỏa thuận lại với khách');
  await f.getByLabel('Kết luận').fill('Kết luận e2e');
  await nut(f, 'Lưu dự án').click();
  // Hộp thoại đóng sau khi các truy vấn tải lại xong; ô nhập trong hộp còn chứa cùng chữ.
  await expect(f).toHaveCount(0);
  await expect(h1(page)).toContainText('Dự án e2e đã đổi');
  await expect(page.getByText('Thỏa thuận lại với khách')).toBeVisible();
  await expect(page.getByText('Kết luận e2e')).toBeVisible();

  // Công việc đầu tiên của dự án.
  await page.getByRole('table').getByRole('link').first().click();
  await expect(page).toHaveURL(/\/tasks\/[0-9a-f-]{36}$/);
  await nut(page, 'Sửa').click();
  f = hop(page, 'Sửa công việc');
  await o(f, 'Tiêu đề').fill('Việc e2e đã đổi');
  await f.getByLabel('Đầu mục kiểm tra (mỗi dòng một mục)').fill('Bước một\nBước hai');
  await chon(f, 'Ưu tiên').selectOption('cao');
  await nut(f, 'Lưu công việc').click();
  await expect(h1(page)).toContainText('Việc e2e đã đổi');
  await expect(page.getByRole('checkbox', { name: 'Bước hai' })).toBeVisible();

  // Bỏ trống người thực hiện: ô bắt buộc, trình duyệt chặn gửi.
  await nut(page, 'Sửa').click();
  f = hop(page, 'Sửa công việc');
  await chon(f, 'Người thực hiện').selectOption('');
  await nut(f, 'Lưu công việc').click();
  await expect(f).toBeVisible();
  await admin.dong();
});

for (const vai of ['NV', 'TN', 'QL'] as const) {
  test(`dự án, công việc: quyền sửa của ${vai}`, async ({ page, playwright }) => {
    const admin = await Api.dangNhap(playwright, 'admin');
    const n = await nguoiCoKhach(playwright, vai);
    // Quản lý là người khác (Admin): vai đang thử chỉ là thành viên.
    const du = await admin.goi('POST', '/v1/projects', {
      khach_hang_id: n.khach[0]!.id,
      loai_da: LOAI_DU_AN,
      ten_da: `Dự án ${vai} e2e`,
      thanh_vien: [n.api.me.id],
      sinh_viec: true,
    });
    expect(du.status).toBe(201);
    const p = du.body;
    const rowsViec = (await admin.goi('GET', `/v1/tasks?du_an_id=${p.id}&limit=50`)).body.rows;
    expect(rowsViec.length).toBeGreaterThan(0);

    const xemDuoc = (await n.api.goi('GET', `/v1/projects/${p.id}`)).status === 200;
    expect(xemDuoc).toBe(true);
    // Chỉ quản lý dự án, hoặc TN/QL có DA_TAO trong phạm vi, sửa được thông tin; ai thấy cũng sửa được kết luận.
    const duocSua = vai !== 'NV' && coQuyen(vai, 'DA_TAO');
    const tenSua = await n.api.goi(
      'PATCH',
      `/v1/projects/${p.id}`,
      { ten_da: 'Đổi tên trái phép' },
      khop(p.version),
    );
    expect(tenSua.status, `${vai} sửa tên dự án`).toBe(duocSua ? 200 : 403);
    const vNay = tenSua.status === 200 ? tenSua.body.version : p.version;
    const ketLuan = await n.api.goi(
      'PATCH',
      `/v1/projects/${p.id}`,
      { ket_luan: 'Kết luận của thành viên' },
      khop(vNay),
    );
    expect(ketLuan.status).toBe(200);

    await dangNhapBang(page, n.api.me.username);
    await page.goto(`/projects/${p.id}`);
    await expect(h1(page)).toBeVisible();
    await nut(page, 'Sửa').click();
    const f = hop(page, 'Sửa dự án');
    if (duocSua) await expect(o(f, 'Tên dự án')).toBeEnabled();
    else {
      await expect(o(f, 'Tên dự án')).toBeDisabled();
      await expect(f).toContainText('Chỉ quản lý dự án được sửa thông tin');
    }
    await page.keyboard.press('Escape');

    // Công việc: đổi người thực hiện hoặc hạn cần CV_GIAO (hoặc quản lý dự án).
    const viec = rowsViec[0];
    const vvKq = await n.api.goi('GET', `/v1/tasks/${viec.id}`);
    const vv = vvKq.body;
    const giao = await n.api.goi(
      'PATCH',
      `/v1/tasks/${viec.id}`,
      { han_xu_ly: congNgay(40) },
      khop(vv.version),
    );
    if (vvKq.status === 200) {
      expect(giao.status, `${vai} đổi hạn`).toBe(coQuyen(vai, 'CV_GIAO') ? 200 : 403);
    }
    await n.api.dong();
    await admin.dong();
  });
}

// ── 3. Gắn đơn, dự án vào cơ hội ───────────────────────────────────────────────────────────
test('cơ hội: gắn đơn và dự án bằng giao diện', async ({ page, playwright }) => {
  const admin = await Api.dangNhap(playwright, 'admin');
  const khach = (await admin.tatCa('/v1/customers'))[0]!;
  const lead = await admin.goi('POST', '/v1/leads', {
    ten_ch: 'Cơ hội e2e gắn đơn',
    khach_hang_id: khach.id,
  });
  expect(lead.status).toBe(201);
  const don = await taoDon(admin, khach.id);
  const du = await admin.goi('POST', '/v1/projects', {
    khach_hang_id: khach.id,
    loai_da: LOAI_DU_AN,
    ten_da: 'Dự án gắn cơ hội',
    sinh_viec: false,
  });
  expect(du.status).toBe(201);

  await dangNhap(page);
  await page.goto(`/leads/${lead.body.id ?? lead.body.co_hoi?.id}`);
  await expect(h1(page)).toContainText('Cơ hội e2e gắn đơn');
  await nut(page, 'Gắn đơn / dự án').click();
  const f = hop(page, 'Gắn đơn hàng, dự án vào cơ hội');
  await expect(f).toContainText('sang "Thắng"');
  // Chưa chọn gì: báo ngay trên web.
  await nut(f, 'Gắn vào cơ hội').click();
  await expect(f.getByRole('alert')).toContainText('Chọn đơn hàng hoặc dự án');
  await chon(f, 'Đơn hàng').selectOption(don.id);
  await chon(f, 'Dự án').selectOption(du.body.id);
  await nut(f, 'Gắn vào cơ hội').click();
  await expect(page.getByRole('link', { name: 'Xem đơn' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Xem dự án' })).toBeVisible();
  await expect(chon(page, 'Giai đoạn')).toHaveValue('thang');
  await admin.dong();
});

for (const vai of ['NV', 'TN', 'QL'] as const) {
  test(`cơ hội: gắn đơn của ${vai}, đích ngoài phạm vi bị chặn`, async ({ page, playwright }) => {
    const admin = await Api.dangNhap(playwright, 'admin');
    const n = await nguoiCoKhach(playwright, vai);
    const tatCa = await admin.tatCa('/v1/customers');
    const trong = new Set(n.khach.map((k) => k.id));
    const lead = await n.api.goi('POST', '/v1/leads', {
      ten_ch: `Cơ hội ${vai} e2e`,
      khach_hang_id: n.khach[0]!.id,
    });
    expect(lead.status).toBe(201);
    const leadId = lead.body.id ?? lead.body.co_hoi?.id;

    await dangNhapBang(page, n.api.me.username);
    await page.goto(`/leads/${leadId}`);
    await expect(h1(page)).toContainText(`Cơ hội ${vai} e2e`);
    await expect(nut(page, 'Gắn đơn / dự án')).toHaveCount(coQuyen(vai, 'CO_HOI') ? 1 : 0);

    const ngoai = tatCa.find((k: Dong) => !trong.has(k.id));
    if (ngoai) {
      const donNgoai = await taoDon(admin, ngoai.id);
      const r = await n.api.goi('POST', `/v1/leads/${leadId}:link`, { don_hang_id: donNgoai.id });
      expect(r.status, `${vai} gắn đơn ngoài phạm vi`).toBe(403);
    }
    // Không gắn gì: 400.
    const rong = await n.api.goi('POST', `/v1/leads/${leadId}:link`, {});
    expect(rong.status).toBe(400);
    await n.api.dong();
    await admin.dong();
  });
}

// ── 4. Đơn hàng thủ công ───────────────────────────────────────────────────────────────────
test('đơn hàng: tạo thủ công và sửa dòng bằng giao diện', async ({ page, playwright }) => {
  const admin = await Api.dangNhap(playwright, 'admin');
  const khach = (await admin.tatCa('/v1/customers'))[0]!;
  await dangNhap(page);
  await page.goto('/orders');
  await nut(page, 'Tạo đơn thủ công').click();
  const f = hop(page, 'Tạo đơn hàng');
  await f.getByRole('searchbox', { name: 'Tìm khách hàng' }).fill(khach.ten_dn ?? khach.code);
  await chon(f, 'Khách hàng').selectOption({ index: 1 });
  await chon(f, 'Dịch vụ').selectOption(DICH_VU);
  await expect(o(f, 'Đơn giá (₫)')).not.toHaveValue('');
  await o(f, 'Ghi chú').first().fill('Đơn tạo tay e2e');
  await nut(f, 'Tạo đơn hàng').click();
  await expect(page).toHaveURL(/\/orders\/[0-9a-f-]{36}$/);
  await expect(h1(page)).toContainText('Đơn hàng DH');
  await expect(page.getByText('Đơn tạo tay e2e')).toBeVisible();
  const id = page.url().split('/').pop()!;
  const truoc = (await admin.goi('GET', `/v1/orders/${id}`)).body;
  expect(truoc.dong).toHaveLength(1);

  // Sửa: số lượng 3, thêm dòng thứ hai.
  await nut(page, 'Sửa đơn').click();
  const s = hop(page, 'Sửa đơn hàng');
  await o(s, 'Số lượng').first().fill('3');
  await nut(s, 'Thêm dòng').click();
  await chon(s, 'Dịch vụ').nth(1).selectOption(DICH_VU);
  await nut(s, 'Lưu đơn hàng').click();
  await expect
    .poll(async () => (await admin.goi('GET', `/v1/orders/${id}`)).body.dong.length)
    .toBe(2);
  const sau = (await admin.goi('GET', `/v1/orders/${id}`)).body;
  expect(sau.tong_tien).toBeGreaterThan(truoc.tong_tien);
  expect(sau.dong.find((d: { id: string }) => d.id === truoc.dong[0].id).so_luong).toBe(3);
  // Dòng cũ giữ id, ngày hết hạn không bị đổi khi không sửa.
  expect(sau.dong.find((d: { id: string }) => d.id === truoc.dong[0].id).ngay_het_han).toBe(
    truoc.dong[0].ngay_het_han,
  );

  // Bỏ dòng thứ hai.
  await nut(page, 'Sửa đơn').click();
  await nut(hop(page, 'Sửa đơn hàng'), 'Bỏ dòng 2').click();
  await nut(hop(page, 'Sửa đơn hàng'), 'Lưu đơn hàng').click();
  await expect
    .poll(async () => (await admin.goi('GET', `/v1/orders/${id}`)).body.dong.length)
    .toBe(1);
  await admin.dong();
});

for (const vai of ['NV', 'TN', 'QL'] as const) {
  test(`đơn hàng: tạo, sửa của ${vai} theo quyền và phạm vi`, async ({ page, playwright }) => {
    const admin = await Api.dangNhap(playwright, 'admin');
    const n = await nguoiCoKhach(playwright, vai);
    const tatCa = await admin.tatCa('/v1/customers');
    const trong = new Set(n.khach.map((k) => k.id));

    await dangNhapBang(page, n.api.me.username);
    await page.goto('/orders');
    await expect(h1(page)).toContainText('Đơn hàng');
    await expect(nut(page, 'Tạo đơn thủ công')).toHaveCount(coQuyen(vai, 'DH_SUA') ? 1 : 0);

    const don = await taoDon(n.api, n.khach[0]!.id);
    await page.goto(`/orders/${don.id}`);
    await expect(h1(page)).toContainText('Đơn hàng DH');
    await expect(nut(page, 'Sửa đơn')).toHaveCount(coQuyen(vai, 'DH_SUA') ? 1 : 0);

    // Khách ngoài phạm vi: không tạo được đơn.
    const ngoai = tatCa.find((k: Dong) => !trong.has(k.id));
    if (ngoai) {
      const r = await n.api.goi('POST', '/v1/orders', {
        khach_hang_id: ngoai.id,
        dong: [{ ma_dv: DICH_VU }],
      });
      expect([403, 404], `${vai} tạo đơn ngoài phạm vi`).toContain(r.status);
    }
    // Dịch vụ không có trong danh mục: 400 kèm tên dòng.
    const sai = await n.api.goi(
      'PATCH',
      `/v1/orders/${don.id}`,
      { dong: [{ id: don.dong[0].id, ma_dv: 'KHONG_CO' }] },
      khop(don.version),
    );
    expect(sai.status).toBe(400);
    expect(JSON.stringify(sai.body)).toContain('Dòng 1');
    // Phiên bản cũ: 409.
    const cu = await n.api.goi(
      'PATCH',
      `/v1/orders/${don.id}`,
      { ghi_chu: 'x' },
      khop(don.version + 5),
    );
    expect(cu.status).toBe(409);
    // Đơn mất khách (ETL) không ghi được: 409 don_chua_co_khach (nếu dữ liệu giả có).
    const matKhach = (await admin.tatCa('/v1/orders')).find((d) => !d.khach_hang_id);
    if (matKhach) {
      const r = await n.api.goi(
        'PATCH',
        `/v1/orders/${matKhach.id}`,
        { ghi_chu: 'x' },
        khop(matKhach.version ?? 1),
      );
      expect([404, 409]).toContain(r.status);
    }
    await n.api.dong();
    await admin.dong();
  });
}

// ── Xung đột phiên bản và ô tiền (sau review) ───────────────────────────────────────────────
test('hợp đồng: ô giá trị sai bị chặn; 409 thì lấy bản mới, giữ phần đã nhập', async ({
  page,
  playwright,
}) => {
  const admin = await Api.dangNhap(playwright, 'admin');
  const khach = (await admin.tatCa('/v1/customers'))[0]!;
  const { hd } = await taoHopDongNhap(admin, khach.id);
  await dangNhap(page);
  await page.goto(`/contracts/${hd.id}`);
  await nut(page, 'Sửa').click();
  const f = hop(page, 'Sửa hợp đồng');

  // Số âm, thập phân, chữ: báo lỗi, không gửi (không xóa giá trị đang lưu).
  for (const x of ['-5.000.000', '12.5', 'abc']) {
    await o(f, 'Giá trị (₫)').fill(x);
    await nut(f, 'Lưu hợp đồng').click();
    await expect(f.getByRole('alert')).toContainText('số nguyên không âm');
  }
  expect((await admin.goi('GET', `/v1/contracts/${hd.id}`)).body.gia_tri).toBe(hd.gia_tri);

  // Người khác sửa trong lúc form mở: lưu bị 409, nút lấy bản mới, rồi lưu lại được.
  await o(f, 'Giá trị (₫)').fill('7.000.000 ₫');
  const khac = await admin.goi(
    'PATCH',
    `/v1/contracts/${hd.id}`,
    { ghi_chu: 'Người khác sửa' },
    khop(hd.version),
  );
  expect(khac.status).toBe(200);
  await nut(f, 'Lưu hợp đồng').click();
  await expect(f.getByRole('alert')).toContainText('đã được người khác sửa');
  await nut(f, 'Dùng bản mới nhất, giữ phần đã nhập').click();
  await expect(o(f, 'Giá trị (₫)')).toHaveValue('7.000.000 ₫');
  await nut(f, 'Lưu hợp đồng').click();
  await expect(page.getByText('7.000.000 ₫')).toBeVisible();
  const sau = (await admin.goi('GET', `/v1/contracts/${hd.id}`)).body;
  expect(sau.gia_tri).toBe(7000000);
  expect(sau.ghi_chu).toBe('Người khác sửa'); // trường người dùng không đổi thì không bị ghi đè
  await admin.dong();
});
