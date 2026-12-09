/** Kiểm a11y tự động (axe, WCAG 2.1 A/AA). Vi phạm serious và critical làm test fail; mức thấp hơn chỉ in ra. */
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { Api, dangNhap, hop, LOAI_DU_AN, nut, taoDon, taoHopDongNhap } from './ho-tro';

const TRANG: [ten: string, duong: string, tieuDe: string][] = [
  ['cơ hội', '/leads', 'Cơ hội'],
  ['khách hàng', '/customers', 'Khách hàng'],
  ['báo giá', '/quotes', 'Báo giá'],
  ['đơn hàng', '/orders', 'Đơn hàng'],
  ['dự án', '/projects', 'Dự án'],
  ['công việc', '/tasks', 'Công việc'],
  ['người dùng', '/users', 'Người dùng'],
  ['công nợ', '/receivables', 'Công nợ'],
  ['bậc thang', '/fee-tiers', 'Bậc thang phí'],
];

async function quet(page: Page, ten: string) {
  await expect(page.getByText('Đang tải…')).toHaveCount(0);
  const kq = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  const tom = (v: (typeof kq.violations)[number]) =>
    `${v.impact} ${v.id} (${v.nodes.length}): ${v.nodes
      .slice(0, 3)
      .map((n) => n.target.join(' '))
      .join(' | ')}`;
  const nhe = kq.violations.filter((v) => v.impact !== 'serious' && v.impact !== 'critical');
  if (nhe.length) console.log(`[a11y nhẹ] ${ten}:\n  ${nhe.map(tom).join('\n  ')}`);
  const nang = kq.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  expect(nang.map(tom), `a11y ${ten}`).toEqual([]);
}

test('a11y: trang đăng nhập', async ({ page }) => {
  await page.goto('/login');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await quet(page, 'đăng nhập');
});

test('a11y: các trang chính (Admin)', async ({ page }) => {
  await dangNhap(page);
  for (const [ten, duong, tieuDe] of TRANG) {
    await test.step(ten, async () => {
      await page.goto(duong);
      await expect(page.getByRole('heading', { level: 1, name: tieuDe })).toBeVisible();
      await quet(page, ten);
    });
  }
  await test.step('chi tiết khách hàng', async () => {
    await page.goto('/customers');
    await page.getByRole('table').getByRole('link').first().click();
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await quet(page, 'chi tiết khách hàng');
  });
  await test.step('chi tiết đơn hàng', async () => {
    await page.goto('/orders');
    await page.getByRole('table').getByRole('link').first().click();
    await expect(page.getByRole('heading', { level: 1, name: /^Đơn hàng/ })).toBeVisible();
    await quet(page, 'chi tiết đơn hàng');
  });
});

/** Màn hình bổ sung (S6g): trang chi tiết và từng hộp thoại đang mở. */
test('a11y: hợp đồng, dự án, công việc, cơ hội, đơn (có hộp thoại)', async ({
  page,
  playwright,
}) => {
  const admin = await Api.dangNhap(playwright, 'admin');
  const khach = (await admin.tatCa('/v1/customers'))[0]!;
  const { hd } = await taoHopDongNhap(admin, khach.id);
  const du = (
    await admin.goi('POST', '/v1/projects', {
      khach_hang_id: khach.id,
      loai_da: LOAI_DU_AN,
      ten_da: 'Dự án a11y',
      sinh_viec: true,
    })
  ).body;
  const viec = (await admin.goi('GET', `/v1/tasks?du_an_id=${du.id}&limit=5`)).body.rows[0];
  const lead = (
    await admin.goi('POST', '/v1/leads', { ten_ch: 'Cơ hội a11y', khach_hang_id: khach.id })
  ).body;
  const don = await taoDon(admin, khach.id);
  await admin.dong();

  await dangNhap(page);
  const hopThoai = async (
    ten: string,
    duong: string,
    tieuDe: RegExp,
    nutMo: string,
    hopTen: string,
  ) =>
    test.step(ten, async () => {
      await page.goto(duong);
      await expect(page.getByRole('heading', { level: 1, name: tieuDe })).toBeVisible();
      await quet(page, ten);
      await nut(page, nutMo).click();
      await expect(hop(page, hopTen)).toBeVisible();
      await quet(page, `${ten} (hộp thoại)`);
      await page.keyboard.press('Escape');
    });
  await hopThoai('hợp đồng: sửa', `/contracts/${hd.id}`, /^Hợp đồng/, 'Sửa', 'Sửa hợp đồng');
  await hopThoai(
    'hợp đồng: kích hoạt',
    `/contracts/${hd.id}`,
    /^Hợp đồng/,
    'Kích hoạt',
    'Kích hoạt hợp đồng',
  );
  await hopThoai(
    'hợp đồng: thanh lý',
    `/contracts/${hd.id}`,
    /^Hợp đồng/,
    'Thanh lý',
    'Thanh lý hợp đồng',
  );
  await hopThoai('dự án: sửa', `/projects/${du.id}`, /Dự án a11y/, 'Sửa', 'Sửa dự án');
  await hopThoai('công việc: sửa', `/tasks/${viec.id}`, /./, 'Sửa', 'Sửa công việc');
  await hopThoai(
    'cơ hội: gắn đơn',
    `/leads/${lead.id ?? lead.co_hoi?.id}`,
    /Cơ hội a11y/,
    'Gắn đơn / dự án',
    'Gắn đơn hàng, dự án vào cơ hội',
  );
  await hopThoai('đơn: sửa', `/orders/${don.id}`, /^Đơn hàng/, 'Sửa đơn', 'Sửa đơn hàng');
  await hopThoai('đơn: tạo', '/orders', /^Đơn hàng$/, 'Tạo đơn thủ công', 'Tạo đơn hàng');
});
