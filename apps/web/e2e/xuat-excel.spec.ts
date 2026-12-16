/**
 * Xuất Excel (việc 1.5, nghiệm thu U01 "file xuất cùng phạm vi"), danh sách hợp đồng (2.3), nhãn tab
 * "Gia hạn thanh toán" (2.4) và nhãn nút chọn ở khóa sổ không chứa tên khách.
 * File được đọc lại bằng exceljs rồi đối chiếu với chính API, dùng token của đúng người đang xuất.
 */
import { expect, test, type Download, type Page } from '@playwright/test';
import ExcelJS from 'exceljs';
import { Api, chon, dangNhap, dangNhapBang, khop, nut, UNG_VIEN, locNhanh } from './ho-tro';

type Hang = (string | number | null)[];

/** Bấm "Xuất Excel", chờ file, đọc từng sheet thành mảng dòng (bỏ ô trống ở đầu). */
async function xuat(page: Page): Promise<{ ten: string; sheets: Map<string, Hang[]> }> {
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

const dem = (v: string | number | null | undefined) => Number(v);

test.describe('xuất Excel', () => {
  test('lịch nghĩa vụ: đúng danh sách đang lọc, ngày cuối tháng và năm nhuận', async ({
    page,
    playwright,
  }) => {
    const TEN = 'E2E hạn ngày cuối tháng';
    const admin = await Api.dangNhap(playwright, 'admin');
    const tao = await admin.goi('POST', '/v1/compliance-calendar', {
      loai: 'quan_ly_dnl',
      chu_ky: 'thang',
      ten_viec: TEN,
      ngay: ['cuoi'],
      khong_lui: true,
    });
    expect(tao.status).toBe(201);
    try {
      await dangNhap(page);
      await page.goto('/compliance-calendar');
      await chon(page, 'Năm').selectOption('2028');
      await page.getByRole('searchbox', { name: 'Tìm việc, văn bản' }).fill(TEN);
      await expect(page.locator('table.bang tbody tr')).toHaveCount(1);
      const nam = await xuat(page);
      expect(nam.ten).toMatch(/^lich-nghia-vu-\d{4}-\d{2}-\d{2}\.xlsx$/);
      const b = nam.sheets.get('Lịch 2028')!;
      expect(b).toHaveLength(3);
      const cot = (t: string) => b[1]![b[0]!.indexOf(t)];
      expect(cot('Công việc')).toBe(TEN);
      expect(cot('T2')).toBe('29/02');
      expect(cot('T4')).toBe('30/04');
      expect(cot('T12')).toBe('31/12');

      await page.getByRole('button', { name: 'Theo tháng' }).click();
      await chon(page, 'Tháng').selectOption('2');
      await expect(page.locator('table.bang tbody tr')).toHaveCount(1);
      const thang = (await xuat(page)).sheets.get('Hạn')!;
      expect(thang).toHaveLength(3);
      expect(thang[1]!.slice(0, 2)).toEqual(['29/02/2028', '29/02/2028']);
    } finally {
      await admin.goi(
        'DELETE',
        `/v1/compliance-calendar/${tao.body.id}`,
        undefined,
        khop(tao.body.version),
      );
      await admin.dong();
    }
  });

  test('công nợ: đủ mọi trang của bộ lọc, tổng bằng số trên màn hình', async ({
    page,
    playwright,
  }) => {
    const admin = await Api.dangNhap(playwright, 'admin');
    const tong = (await admin.goi('GET', '/v1/receivables?con_no=true&limit=1')).body.tong;
    await dangNhap(page);
    await page.goto('/receivables');
    await chon(page, 'Còn nợ').selectOption('true');
    const dongTong = page.locator('p[aria-label="Tổng của bộ lọc"]');
    await expect(dongTong).toContainText(`${tong.so_dong} dòng`);
    const tren = await page.locator('table.bang tbody tr').count();

    const { ten, sheets } = await xuat(page);
    expect(ten).toMatch(/^cong-no-\d{4}-\d{2}-\d{2}\.xlsx$/);
    const b = sheets.get('Công nợ')!;
    expect(b[0]![0]).toBe('Mã');
    const dong = b.slice(1, -1);
    const cuoi = b.at(-1)!;
    expect(dong).toHaveLength(tong.so_dong);
    expect(new Set(dong.map((d) => d[0])).size).toBe(tong.so_dong);
    expect(cuoi[0]).toBe(`Tổng (${tong.so_dong} dòng)`);
    expect(dem(cuoi[5])).toBe(tong.tong_tien);
    expect(dem(cuoi[8])).toBe(tong.con_lai);
    // Màn hình chỉ giữ trang đầu; file phải có đủ.
    expect(tren).toBe(Math.min(50, tong.so_dong));
    if (tong.so_dong > 50) expect(dong.length).toBeGreaterThan(tren);
    // Mọi dòng đều còn nợ như bộ lọc.
    expect(dong.every((d) => dem(d[8]) > 0)).toBe(true);
  });

  test('công nợ của nhân viên: chỉ khách trong phạm vi của người xuất', async ({
    page,
    playwright,
  }) => {
    const admin = await Api.dangNhap(playwright, 'admin');
    const tatCa = (await admin.goi('GET', '/v1/receivables?limit=1')).body.tong.so_dong;
    let kiemDuoc = false;
    for (const u of UNG_VIEN.NV) {
      const nv = await Api.dangNhap(playwright, u);
      const cua = await nv.tatCa('/v1/receivables?limit=200');
      if (!cua.length) {
        await nv.dong();
        continue;
      }
      const khach = new Set((await nv.tatCa('/v1/customers?limit=200')).map((k) => k.code));
      await dangNhapBang(page, u);
      await page.goto('/receivables');
      await expect(page.getByRole('heading', { level: 1, name: 'Công nợ' })).toBeVisible();
      await expect(page.locator('p[aria-label="Tổng của bộ lọc"]')).toBeVisible();
      const { sheets } = await xuat(page);
      const dong = sheets.get('Công nợ')!.slice(1, -1);
      expect(dong.map((d) => d[0]).sort()).toEqual(cua.map((c) => c.code).sort());
      expect(dong.every((d) => khach.has(String(d[1])))).toBe(true);
      // Phạm vi hẹp hơn toàn công ty thì file cũng hẹp hơn.
      expect(dong.length).toBeLessThan(tatCa);
      await nv.dong();
      kiemDuoc = true;
      break;
    }
    expect(kiemDuoc, 'cần một nhân viên có công nợ trong phạm vi').toBe(true);
  });

  test('công việc: đúng bộ lọc đang chọn, kể cả khi nhiều hơn một trang', async ({
    page,
    playwright,
  }) => {
    const admin = await Api.dangNhap(playwright, 'admin');
    const moi = await admin.tatCa('/v1/tasks?limit=200');
    expect(moi.length).toBeGreaterThan(50);
    await dangNhap(page);
    await page.goto('/tasks');
    await page.getByRole('checkbox', { name: 'Việc của tôi' }).uncheck();
    await locNhanh(page, 'Hiển thị', 'Tất cả').click();
    await expect(page.locator('table.bang tbody tr')).toHaveCount(50);
    // "Tất cả" gồm cả việc đã đóng.
    const tatCa = await admin.tatCa('/v1/tasks?mo=false&limit=200');

    const { ten, sheets } = await xuat(page);
    expect(ten).toMatch(/^cong-viec-\d{4}-\d{2}-\d{2}\.xlsx$/);
    const b = sheets.get('Công việc')!;
    expect(
      b
        .slice(1, -1)
        .map((d) => d[0])
        .sort(),
    ).toEqual(tatCa.map((t) => t.code).sort());
    expect(b.at(-1)).toEqual(['Số việc', tatCa.length, null, null, null, null, null, null]);

    // Đổi bộ lọc thì file đổi theo: chỉ các việc quá hạn.
    await locNhanh(page, 'Hiển thị', 'Quá hạn').click();
    await expect(page.locator('table.bang tbody tr, p.mo').first()).toBeVisible();
    const qua = await admin.tatCa('/v1/tasks?qua_han=true&limit=200');
    const f2 = (await xuat(page)).sheets.get('Công việc')!;
    expect(
      f2
        .slice(1, -1)
        .map((d) => d[0])
        .sort(),
    ).toEqual(qua.map((t) => t.code).sort());
    expect(f2.slice(1, -1).every((d) => d[5] === 'Quá hạn')).toBe(true);
  });

  test('công việc của nhân viên: chỉ việc của người đó (Việc của tôi)', async ({
    page,
    playwright,
  }) => {
    const u = UNG_VIEN.NV[0]!;
    const nv = await Api.dangNhap(playwright, u);
    const cua = await nv.tatCa('/v1/tasks?cua_toi=true&mo=true&limit=200');
    await dangNhapBang(page, u);
    await page.goto('/tasks');
    await expect(page.getByRole('heading', { level: 1, name: 'Công việc' })).toBeVisible();
    await expect(page.locator('table.bang tbody tr, p.mo').first()).toBeVisible();
    const b = (await xuat(page)).sheets.get('Công việc')!;
    expect(
      b
        .slice(1, -1)
        .map((d) => d[0])
        .sort(),
    ).toEqual(cua.map((t) => t.code).sort());
  });

  test('đơn hàng: tổng tiền và còn lại bằng tổng các đơn của bộ lọc', async ({
    page,
    playwright,
  }) => {
    const admin = await Api.dangNhap(playwright, 'admin');
    await dangNhap(page);
    await page.goto('/orders');
    const tt = chon(page, 'Thanh toán');
    await tt.selectOption({ index: 1 });
    const ma = await tt.inputValue();
    await expect(page.locator('table.bang tbody tr, p.mo').first()).toBeVisible();
    const don = (await admin.tatCa(`/v1/orders?trang_thai_tt=${ma}&limit=200`)) as unknown as {
      code: string;
      tong_tien: number;
      con_lai: number;
    }[];

    const { ten, sheets } = await xuat(page);
    expect(ten).toMatch(/^don-hang-\d{4}-\d{2}-\d{2}\.xlsx$/);
    const b = sheets.get('Đơn hàng')!;
    expect(
      b
        .slice(1, -1)
        .map((d) => d[0])
        .sort(),
    ).toEqual(don.map((d) => d.code).sort());
    const cuoi = b.at(-1)!;
    expect(cuoi[0]).toBe(`Tổng (${don.length} đơn)`);
    expect(dem(cuoi[5])).toBe(don.reduce((n, d) => n + d.tong_tien, 0));
    expect(dem(cuoi[6])).toBe(don.reduce((n, d) => n + d.con_lai, 0));
  });

  test('Bảng việc: xuất đúng các khách đang lọc trên ma trận', async ({ page, playwright }) => {
    let chon_u = '';
    let soKhach = 0;
    let tenKhach = '';
    for (const u of UNG_VIEN.NV) {
      const nv = await Api.dangNhap(playwright, u);
      const hang = (await nv.goi('GET', '/v1/work-board')).body.hang as {
        ten_khach_hang: string;
      }[];
      await nv.dong();
      if (hang.length >= 2) {
        chon_u = u;
        soKhach = hang.length;
        tenKhach = hang[0]!.ten_khach_hang;
        break;
      }
    }
    expect(chon_u, 'cần một nhân viên có từ hai khách trở lên').toBeTruthy();
    await dangNhapBang(page, chon_u);
    await page.goto('/work-board');
    const matran = page.locator('table.ma-tran tbody tr');
    await expect(matran).toHaveCount(soKhach);

    const tatCa = await xuat(page);
    const [tenMt] = [...tatCa.sheets.keys()];
    expect(tenMt).toMatch(/^Ma trận \d{2}-\d{4}$/);
    expect(tatCa.sheets.get(tenMt!)!.slice(2)).toHaveLength(soKhach);
    expect([...tatCa.sheets.keys()][1]).toBe('Tổng hợp');
    expect(tatCa.ten).toMatch(/^bang-viec-\d{4}-\d{2}-\d{2}\.xlsx$/);

    await page.getByRole('searchbox', { name: 'Tìm khách' }).fill(tenKhach);
    const dangHien = await matran.count();
    expect(dangHien).toBeLessThan(soKhach);
    const loc = await xuat(page);
    const mt = loc.sheets.get(tenMt!)!;
    expect(mt.slice(2)).toHaveLength(dangHien);
    expect(mt[2]![0]).toBe(tenKhach);
    const th = loc.sheets.get('Tổng hợp')!;
    expect(th.find((d) => d[0] === 'Số khách trong file')![1]).toBe(`${dangHien}/${soKhach}`);
  });
});

test.describe('danh sách hợp đồng, nhãn tab, nhãn nút khóa sổ', () => {
  test('danh sách hợp đồng: lọc trạng thái, mở chi tiết', async ({ page, playwright }) => {
    const admin = await Api.dangNhap(playwright, 'admin');
    await dangNhap(page);
    await page
      .getByRole('navigation', { name: 'Menu chính' })
      .getByRole('link', { name: 'Hợp đồng', exact: true })
      .click();
    await expect(page).toHaveURL(/\/contracts$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Hợp đồng' })).toBeVisible();
    const hang = page.locator('table.bang tbody tr');
    const tatCa = await admin.tatCa('/v1/contracts?limit=200');
    await expect(hang).toHaveCount(Math.min(50, tatCa.length));

    const hieuLuc = await admin.tatCa('/v1/contracts?trang_thai=hieu_luc&limit=200');
    await locNhanh(page, 'Trạng thái', 'Hiệu lực').click();
    await expect(hang).toHaveCount(Math.min(50, hieuLuc.length));
    if (hieuLuc.length) {
      for (const t of await hang.locator('td[data-cot="Trạng thái"]').allInnerTexts()) {
        expect(t).toContain('Hiệu lực');
      }
      await hang.first().getByRole('link').click();
      await expect(page).toHaveURL(/\/contracts\/[0-9a-f-]{36}$/);
      await expect(page.getByRole('heading', { level: 1, name: /^Hợp đồng / })).toBeVisible();
    }
  });

  test('tab công nợ đổi tên thành "Gia hạn thanh toán"', async ({ page }) => {
    await dangNhap(page);
    await page.goto('/receivables');
    const tab = page.getByRole('navigation', { name: 'Các trang công nợ' });
    await expect(tab.getByRole('link', { name: 'Gia hạn', exact: true })).toHaveCount(0);
    await tab.getByRole('link', { name: 'Gia hạn thanh toán', exact: true }).click();
    await expect(page).toHaveURL(/\/payment-extensions$/);
    await expect(
      page.getByRole('heading', { level: 1, name: 'Gia hạn thanh toán', exact: true }),
    ).toBeVisible();
  });

  test('khóa sổ: ô chọn có tên truy cập nhưng không có aria-label chứa tên khách', async ({
    page,
  }) => {
    await dangNhapBang(page, UNG_VIEN.TN[0]!);
    await page.goto('/period-locks');
    const dong = page.locator('table.bang tbody tr').filter({ has: page.getByRole('checkbox') });
    await expect(dong.first()).toBeVisible();
    const o = dong.first().getByRole('checkbox');
    const ten = (await dong.first().getByRole('link').first().innerText()).trim();
    expect(ten.length).toBeGreaterThan(0);
    await expect(o).not.toHaveAttribute('aria-label', /.+/);
    await expect(o).toHaveAttribute('aria-labelledby', /khoa-so-khach-/);
    // Đọc màn hình vẫn nghe tên khách.
    await expect(page.getByRole('checkbox', { name: ten, exact: true }).first()).toBeVisible();
    // Không thuộc tính nào trên trang giữ tên khách ngoài chữ hiển thị.
    const lo = await page.evaluate(
      (t) =>
        [...document.querySelectorAll('[aria-label]')].filter((e) =>
          e.getAttribute('aria-label')!.includes(t),
        ).length,
      ten,
    );
    expect(lo).toBe(0);
  });
});
