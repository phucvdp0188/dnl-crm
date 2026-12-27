import { randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import path from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import {
  expect,
  type APIRequestContext,
  type Download,
  type Locator,
  type Page,
  type PlaywrightWorkerArgs,
  type TestInfo,
} from '@playwright/test';
import ExcelJS from 'exceljs';

// Tài khoản và dữ liệu giả do `tools/migrate fake` sinh (api-server.mjs).
export const TAI_KHOAN = { username: 'admin', password: 'matkhau-gia-123' };
/** Dịch vụ pháp lý thu một lần trong bộ dữ liệu giả (seed 42). */
export const DICH_VU = 'PL04';
/** Dịch vụ thu theo năm: công ty bán thì chấp nhận không có đơn hàng. */
export const DICH_VU_DINH_KY = 'KH02';
export const LOAI_DU_AN = 'Thành lập doanh nghiệp';

export const o = (g: Page | Locator, ten: string) =>
  g.getByRole('textbox', { name: ten, exact: true });
export const chon = (g: Page | Locator, ten: string) =>
  g.getByRole('combobox', { name: ten, exact: true });
export const nut = (g: Page | Locator, ten: string) =>
  g.getByRole('button', { name: ten, exact: true });
export const hop = (page: Page, ten: string) =>
  page.getByRole('dialog', { name: ten, exact: true });
/** Một nút lọc nhanh trong nhóm `ten`. */
export const locNhanh = (page: Page, ten: string, nhan: string) =>
  nut(page.getByRole('group', { name: ten, exact: true }), nhan);
export const the = (page: Page, ten: string) =>
  page.getByRole('region', { name: ten, exact: true });

export async function dangNhap(page: Page) {
  await page.goto('/login');
  await o(page, 'Tên đăng nhập').fill(TAI_KHOAN.username);
  await page.getByLabel('Mật khẩu').fill(TAI_KHOAN.password);
  await nut(page, 'Đăng nhập').click();
  await expect(page.getByRole('heading', { name: 'Tổng quan' })).toBeVisible();
}

/** Soạn báo giá một dòng dịch vụ trên form đang mở rồi lưu. */
export async function dienBaoGia(page: Page, dichVu = DICH_VU, cachBan?: string) {
  await chon(page, 'Dịch vụ').selectOption(dichVu);
  await expect(o(page, 'Đơn giá (₫)')).not.toHaveValue('0');
  if (cachBan !== undefined) await chon(page, 'Cách bán').selectOption(cachBan);
  await nut(page, 'Lưu báo giá').click();
  await expect(page).toHaveURL(/\/quotes\/[0-9a-f-]{36}$/);
}

export async function guiKhach(page: Page): Promise<string> {
  await nut(page, 'Gửi khách').click();
  const link = o(page, 'Link duyệt báo giá');
  await expect(link).toHaveValue(/\/bao-gia\//);
  return link.inputValue();
}

/** Đủ rộng cho điện thoại nhỏ: không cuộn ngang, không lỗi a11y nặng; chụp ảnh để xem bằng mắt. */
export async function kiemDienThoai(page: Page, info: TestInfo, ten: string) {
  const goc = page.viewportSize()!;
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByText('Đang tải…')).toHaveCount(0);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
    `tràn ngang: ${ten}`,
  ).toBeLessThanOrEqual(390);
  await page.screenshot({ path: info.outputPath(`${ten}.png`), fullPage: true });
  const kq = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  expect(
    kq.violations
      .filter((v) => v.impact === 'serious' || v.impact === 'critical')
      .map((v) => `${v.id}: ${v.nodes[0]?.target.join(' ')}`),
    `a11y ${ten}`,
  ).toEqual([]);
  await page.setViewportSize(goc);
}

// ── Vai trò ───────────────────────────────────────────────────────────────────────────────
export type Vai = 'AD' | 'QL' | 'TN' | 'NV';
/** Tài khoản giả theo cây quản lý của `tools/migrate fake`: QL nv002–003, TN nv004–006, NV nv007–015. */
export const UNG_VIEN: Record<Vai, string[]> = {
  AD: ['admin'],
  QL: ['nv002', 'nv003'],
  TN: ['nv004', 'nv005', 'nv006'],
  NV: ['nv007', 'nv008', 'nv009', 'nv010', 'nv011', 'nv012', 'nv013', 'nv014'],
};
export const API_URL = 'http://localhost:3001';

export async function dangNhapBang(page: Page, username: string) {
  await page.goto('/login');
  await o(page, 'Tên đăng nhập').fill(username);
  await page.getByLabel('Mật khẩu').fill(TAI_KHOAN.password);
  await nut(page, 'Đăng nhập').click();
  await expect(page.getByRole('heading', { name: 'Tổng quan' })).toBeVisible();
}

export interface Me {
  id: string;
  username: string;
  vai_tro: { code: string };
  permissions: string[];
}
/** Một dòng danh sách API: chỉ các trường e2e cần. */
export interface Dong {
  id: string;
  code: string;
  ten_dn?: string | null;
  mst?: string | null;
  version?: number;
  khach_hang_id?: string | null;
  trang_thai?: string;
  da_thu?: number | null;
  con_lai?: number | null;
}
export interface PhanHoi {
  status: number;
  body: any; // eslint-disable-line @typescript-eslint/no-explicit-any
}

/** Gọi API thẳng bằng một tài khoản, không qua trình duyệt: để kiểm 403/404 và dựng dữ liệu. */
export class Api {
  private constructor(
    private readonly ctx: APIRequestContext,
    private readonly token: string,
    readonly me: Me,
  ) {}

  static async dangNhap(playwright: PlaywrightWorkerArgs['playwright'], username: string) {
    const ctx = await playwright.request.newContext({ baseURL: API_URL });
    const r = await ctx.post('/v1/auth/login', {
      data: { username, password: TAI_KHOAN.password, client: 'web' },
    });
    if (r.status() !== 200) throw new Error(`Đăng nhập ${username}: ${r.status()}`);
    const s = (await r.json()) as { access_token: string; user: Me };
    return new Api(ctx, s.access_token, s.user);
  }

  async goi(
    method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE',
    duong: string,
    data?: unknown,
    them: Record<string, string> = {},
  ): Promise<PhanHoi> {
    const headers: Record<string, string> = { Authorization: `Bearer ${this.token}`, ...them };
    if (method === 'POST') headers['Idempotency-Key'] ??= randomUUID();
    const r = await this.ctx.fetch(duong, { method, headers, data });
    const text = await r.text();
    let body: any = text; // eslint-disable-line @typescript-eslint/no-explicit-any
    try {
      body = JSON.parse(text);
    } catch {
      /* không phải JSON */
    }
    return { status: r.status(), body };
  }

  /** Mọi dòng của một danh sách phân trang theo `next_cursor`. */
  async tatCa(duong: string): Promise<Dong[]> {
    const rows: Dong[] = [];
    let cursor: string | null = null;
    do {
      const q: string = `${duong}${duong.includes('?') ? '&' : '?'}${cursor ? `cursor=${encodeURIComponent(cursor)}` : ''}`;
      const r = await this.goi('GET', q);
      if (r.status !== 200) throw new Error(`GET ${q}: ${r.status}`);
      rows.push(...r.body.rows);
      cursor = r.body.next_cursor ?? null;
    } while (cursor);
    return rows;
  }

  dong() {
    return this.ctx.dispose();
  }
}

// ── Dựng dữ liệu cho màn hình bổ sung (S6g) ──────────────────────────────────────────────
/** Đơn một dòng cho khách `khachId` bằng API, trả về bản ghi đơn. */
export async function taoDon(api: Api, khachId: string, soLuong = 1) {
  const r = await api.goi('POST', '/v1/orders', {
    khach_hang_id: khachId,
    dong: [{ ma_dv: DICH_VU, so_luong: soLuong }],
  });
  if (r.status !== 201) throw new Error(`Tạo đơn: ${r.status} ${JSON.stringify(r.body)}`);
  return r.body;
}

/** Hợp đồng Nháp mới (từ một đơn mới của khách). */
export async function taoHopDongNhap(api: Api, khachId: string) {
  const don = await taoDon(api, khachId);
  const r = await api.goi('POST', `/v1/orders/${don.id}:create-contract`, {});
  if (r.status !== 201 && r.status !== 200) {
    throw new Error(`Tạo hợp đồng: ${r.status} ${JSON.stringify(r.body)}`);
  }
  const hd = await api.goi('GET', `/v1/contracts/${r.body.id ?? r.body.hop_dong_id}`);
  return { don, hd: hd.body };
}

export const khop = (version: number) => ({ 'If-Match': `"${version}"` });

// ── Đọc file Excel đã xuất ───────────────────────────────────────────────────────────────
export type Hang = (string | number | null)[];

/** Bấm "Xuất Excel", chờ file, đọc từng sheet thành mảng dòng (bỏ ô trống ở đầu). */
export async function xuat(page: Page): Promise<{ ten: string; sheets: Map<string, Hang[]> }> {
  const cho = page.waitForEvent('download');
  await nut(page, 'Xuất Excel').click();
  const tep: Download = await cho;
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(await tep.path());
  const sheets = new Map<string, Hang[]>();
  for (const s of wb.worksheets) {
    const dong: Hang[] = [];
    s.eachRow({ includeEmpty: true }, (r) => {
      dong.push(
        Array.from({ length: s.columnCount }, (_, i) => {
          const v = r.getCell(i + 1).value;
          return v === undefined ? null : (v as string | number | null);
        }),
      );
    });
    sheets.set(s.name, dong);
  }
  return { ten: tep.suggestedFilename(), sheets };
}

/**
 * Chạy SQL thẳng trên `dnl_e2e` (dữ liệu giả, máy này). Dùng khi luồng thật cần vòng nền, vốn tắt khi
 * `NODE_ENV=test`, hoặc cần một kết quả lỗi mà hộp thư giả không tạo được.
 */
export async function sqlE2e(cau: string, thamSo: unknown[] = []): Promise<void> {
  const url = new URL(
    process.env.TEST_DATABASE_URL ?? 'postgres://dnl:dnl_dev_only@127.0.0.1:5433/dnl_crm',
  );
  url.pathname = '/dnl_e2e';
  const goc = path.resolve(import.meta.dirname, '../../..');
  const pg = createRequire(path.join(goc, 'apps/api/package.json'))('pg');
  const client = new pg.Client({ connectionString: url.toString() });
  await client.connect();
  try {
    await client.query(cau, thamSo);
  } finally {
    await client.end();
  }
}

/** Menu N5 (S115): trên máy tính cột trái chỉ có trang của nhóm đang mở, nhóm chọn ở thanh trên. */
const menuChinh = (page: Page) => page.getByRole('navigation', { name: 'Menu chính' });
const tabNhom = (page: Page) =>
  page.getByRole('navigation', { name: 'Nhóm menu' }).getByRole('link');

async function chonTab(page: Page, i: number) {
  const tab = tabNhom(page).nth(i);
  await tab.click();
  await expect(tab).toHaveAttribute('aria-current', 'true');
}

/** Liên kết menu tên `ten`: mở lần lượt các nhóm cho tới khi thấy. */
export async function moMuc(page: Page, ten: string): Promise<Locator> {
  const lk = menuChinh(page).getByRole('link', { name: ten, exact: true });
  if (await lk.count()) return lk;
  const so = await tabNhom(page).count();
  for (let i = 0; i < so; i++) {
    await chonTab(page, i);
    if (await lk.count()) return lk;
  }
  throw new Error(`Không thấy mục menu "${ten}"`);
}

/** Số liên kết menu tên `ten` qua mọi nhóm (0 nghĩa là người dùng không thấy mục đó). */
export async function soMuc(page: Page, ten: string): Promise<number> {
  const lk = menuChinh(page).getByRole('link', { name: ten, exact: true });
  let n = 0;
  const so = await tabNhom(page).count();
  for (let i = 0; i < so; i++) {
    await chonTab(page, i);
    n += await lk.count();
  }
  return n;
}

/** Tên mọi mục menu theo thứ tự: tab "Tổng quan", rồi các trang của từng nhóm. */
export async function tenCacMuc(page: Page): Promise<string[]> {
  const kq: string[] = [];
  const so = await tabNhom(page).count();
  for (let i = 0; i < so; i++) {
    await chonTab(page, i);
    const ten = (await tabNhom(page).nth(i).innerText()).trim();
    if (ten === 'Tổng quan') {
      kq.push(ten);
      continue;
    }
    kq.push(
      ...(await menuChinh(page)
        .getByRole('link')
        .evaluateAll((ds) =>
          ds.map((d) => {
            const b = d.cloneNode(true) as HTMLElement;
            b.querySelectorAll('.huy-hieu').forEach((x) => x.remove());
            return (b.textContent ?? '').trim();
          }),
        )),
    );
  }
  return kq;
}
