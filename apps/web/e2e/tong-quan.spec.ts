/** Tổng quan (menu 01, K11): bộ lọc trên URL, thẻ mở danh sách đúng số, khối thiếu quyền ẩn, đề xuất, tìm toàn hệ thống. */
import { expect, test, type Page } from '@playwright/test';
import { Api, chon, dangNhap, dangNhapBang, hop, nut, the } from './ho-tro';

const tran = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
const doiTai = async (page: Page) => {
  await expect(page.getByText('Đang tải…')).toHaveCount(0);
};

test.describe('Tổng quan', () => {
  test('bộ lọc ghi lên URL và giữ sau khi tải lại', async ({ page }) => {
    await dangNhap(page);
    await chon(page, 'Kỳ').selectOption('q0');
    await chon(page, 'Trạng thái khách').selectOption('tat_ca');
    await expect(page).toHaveURL(/ky=q0/);
    await expect(page).toHaveURL(/khach_tt=tat_ca/);
    await page.reload();
    await expect(chon(page, 'Kỳ')).toHaveValue('q0');
    await expect(chon(page, 'Trạng thái khách')).toHaveValue('tat_ca');
    await chon(page, 'Kỳ').selectOption('tuy');
    await expect(page.getByLabel('Từ ngày')).toBeVisible();
    await expect(the(page, 'Kết quả theo kỳ')).toBeVisible();
  });

  test('đổi hai bộ lọc liên tiếp không mất lựa chọn đầu', async ({ page }) => {
    await dangNhap(page);
    await doiTai(page);
    const ky = await chon(page, 'Kỳ').elementHandle();
    const tt = await chon(page, 'Trạng thái khách').elementHandle();
    // Đổi cả hai trong cùng một lượt của trình duyệt, trước khi trang kịp vẽ lại (`selectOption` không đảm bảo được).
    await page.evaluate(
      async (ds) => {
        for (const [o, v] of ds) {
          const s = o as HTMLSelectElement;
          Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')!.set!.call(s, v);
          s.dispatchEvent(new Event('change', { bubbles: true }));
          await Promise.resolve();
        }
      },
      [
        [ky, 'q0'],
        [tt, 'tat_ca'],
      ] as const,
    );
    await expect(page).toHaveURL(/khach_tt=tat_ca/);
    await expect(page).toHaveURL(/ky=q0/);
    await expect(chon(page, 'Kỳ')).toHaveValue('q0');
    await expect(chon(page, 'Trạng thái khách')).toHaveValue('tat_ca');
  });

  test('thẻ "Việc quá hạn" mở danh sách việc có đúng số dòng', async ({ page, playwright }) => {
    const admin = await Api.dangNhap(playwright, 'admin');
    const ov = (await admin.goi('GET', '/v1/overview')).body;
    const quaHan = ov.the.viec_qua_han;
    expect(quaHan).toBeTruthy();
    await dangNhap(page);
    await doiTai(page);
    await page.getByRole('link', { name: /Việc quá hạn/ }).click();
    await expect(page).toHaveURL(/\/tasks\?/);
    await expect(page).toHaveURL(/qua_han=true/);
    await expect(page.getByRole('heading', { level: 1, name: 'Công việc' })).toBeVisible();
    const khop = await admin.tatCa(`/v1/tasks?${new URLSearchParams(quaHan.query)}`);
    expect(khop).toHaveLength(quaHan.so);
    if (quaHan.so > 0) {
      await expect(page.locator('table.bang tbody tr')).toHaveCount(Math.min(50, quaHan.so));
    }
  });

  test('thẻ "Nợ quá hạn" mở công nợ đúng bộ lọc', async ({ page, playwright }) => {
    const admin = await Api.dangNhap(playwright, 'admin');
    const ov = (await admin.goi('GET', '/v1/overview')).body;
    const the_ = ov.the.cong_no_qua_han;
    await dangNhap(page);
    await doiTai(page);
    await page.getByRole('link', { name: /Nợ quá hạn/ }).click();
    await expect(page).toHaveURL(/\/receivables\?.*qua_han=true/);
    await expect(page.getByRole('heading', { level: 1, name: 'Công nợ' })).toBeVisible();
    const khop = await admin.tatCa(`/v1/receivables?${new URLSearchParams(the_.query)}`);
    expect(khop).toHaveLength(the_.so_dong);
  });

  test('bấm tên nhân viên lọc, bấm lại bỏ lọc', async ({ page }) => {
    await dangNhap(page);
    await doiTai(page);
    const nv = the(page, 'Khách hàng tôi quản lý').locator('button.nut-chu').first();
    await expect(nv).toBeVisible();
    await nv.click();
    await expect(page).toHaveURL(/nv=[0-9a-f-]{36}/);
    await expect(page.getByText(/Đang xem: /)).toBeVisible();
    await the(page, 'Khách hàng tôi quản lý')
      .locator('button.nut-chu[aria-pressed="true"]')
      .first()
      .click();
    await expect(page).not.toHaveURL(/nv=/);
    await expect(page.getByText(/Đang xem: /)).toHaveCount(0);
  });

  test('nhân viên chỉ xem "của tôi": không có bộ lọc nhân viên, không báo lỗi', async ({
    page,
    playwright,
  }) => {
    const nv = await Api.dangNhap(playwright, 'nv007');
    // nv ngoài phạm vi (tài khoản khác) bị API từ chối hoặc bỏ qua, không làm màn hình hỏng.
    const ov = (await nv.goi('GET', '/v1/overview')).body;
    expect(ov.theo_nhan_vien).toEqual([]);
    await dangNhapBang(page, 'nv007');
    await doiTai(page);
    await expect(chon(page, 'Nhân viên')).toHaveCount(0);
    await expect(page.locator('.bao.loi')).toHaveCount(0);
    await expect(the(page, 'Công việc')).toBeVisible();
  });

  test('khối thiếu quyền ẩn: thẻ nào API không trả thì màn hình không hiện', async ({
    page,
    playwright,
  }) => {
    const nv = await Api.dangNhap(playwright, 'nv007');
    const ov = (await nv.goi('GET', '/v1/overview')).body;
    await dangNhapBang(page, 'nv007');
    await doiTai(page);
    for (const [khoa, ten] of [
      ['cong_no_con_lai', 'Còn phải thu'],
      ['no_thue', 'Nợ thuế của khách'],
      ['hd_sap_het_han', 'Hợp đồng sắp hết hạn'],
    ] as const) {
      const co = ov.the[khoa] !== undefined;
      await expect(page.getByRole('link', { name: new RegExp(ten) })).toHaveCount(co ? 1 : 0);
    }
    await expect(page.locator('.bao.loi')).toHaveCount(0);
  });

  test('đề xuất hoàn thành dịch vụ: mở hộp thoại, duyệt khi có khách đủ điều kiện', async ({
    page,
    playwright,
  }) => {
    const admin = await Api.dangNhap(playwright, 'admin');
    const ds = (await admin.goi('GET', '/v1/overview/service-completion-proposals')).body;
    await dangNhap(page);
    await doiTai(page);
    await nut(page, 'Xem & duyệt').click();
    const h = hop(page, 'Duyệt hoàn thành dịch vụ');
    await expect(h).toBeVisible();
    if (!ds.rows.length) {
      await expect(h.getByText('Không có khách nào đủ điều kiện.')).toBeVisible();
      return;
    }
    await h.getByRole('checkbox', { name: `Chọn ${ds.rows[0].ma_khach_hang}` }).check();
    await nut(h, 'Duyệt 1 khách').click();
    await expect(h.getByText('Đã chuyển 1 khách.')).toBeVisible();
  });

  test('tìm toàn hệ thống từ Tổng quan', async ({ page, playwright }) => {
    const admin = await Api.dangNhap(playwright, 'admin');
    const khach = (await admin.tatCa('/v1/customers'))[0]!;
    await dangNhap(page);
    await doiTai(page);
    const o = the(page, 'Tìm toàn hệ thống').getByRole('searchbox');
    await o.fill(String(khach.code));
    await expect(
      the(page, 'Tìm toàn hệ thống')
        .getByRole('button', { name: new RegExp(String(khach.code)) })
        .first(),
    ).toBeVisible();
  });

  test('điện thoại 390px không tràn ngang', async ({ page }) => {
    await dangNhap(page);
    await page.setViewportSize({ width: 390, height: 800 });
    await page.goto('/');
    await doiTai(page);
    await expect(page.getByRole('heading', { level: 1, name: 'Tổng quan' })).toBeVisible();
    expect(await tran(page)).toBeLessThanOrEqual(0);
  });

  /** Chỉ giữ chữ số: so số tiền trên màn hình với số của API mà không phụ thuộc định dạng. */
  const so = (v: string) => Number(v.replace(/\D/g, ''));

  /** Nhân viên đầu tiên của bảng khách (để mọi bộ lọc theo người có dữ liệu). */
  async function chonNv(admin: Api): Promise<string> {
    const ov = (await admin.goi('GET', '/v1/overview')).body;
    return ov.khach_quan_ly.theo_nv.find((r: { nguoi_dung_id: string | null }) => r.nguoi_dung_id)
      .nguoi_dung_id;
  }

  test('biểu đồ theo đúng bộ lọc nhân viên', async ({ page, playwright }) => {
    const admin = await Api.dangNhap(playwright, 'admin');
    const nv = await chonNv(admin);
    const ov = (await admin.goi('GET', `/v1/overview?nv=${nv}`)).body;
    await dangNhap(page);
    await page.goto(`/?nv=${nv}`);
    await doiTai(page);

    const tuoi = the(page, 'Tuổi nợ').locator('.chu-giai b');
    await expect(tuoi).toHaveCount(4);
    expect((await tuoi.allTextContents()).map(so)).toEqual(
      ov.bieu_do.tuoi_no.map((t: { con_lai: number }) => t.con_lai),
    );
    const phi = ov.bieu_do.phi_theo_ky as { ky: string; phat_sinh: number; da_thu: number }[];
    if (phi.some((p) => p.phat_sinh > 0)) {
      const dong = the(page, 'Phí theo kỳ và phần đã thu').locator('tbody tr');
      await expect(dong).toHaveCount(phi.length);
      for (const [i, p] of phi.entries()) {
        const o = await dong.nth(i).locator('td').allTextContents();
        expect(o.map(so)).toEqual([p.phat_sinh, p.da_thu]);
      }
    }
    const mo = (ov.bieu_do.co_hoi_theo_giai_doan as { giai_doan: string; so: number }[])
      .filter((c) => !['thang', 'thua'].includes(c.giai_doan))
      .reduce((s, c) => s + c.so, 0);
    await expect(page.getByRole('link', { name: /Cơ hội đang mở/ })).toContainText(`${mo} cơ hội`);
  });

  test('thẻ bổ sung hiện đúng những gì API trả', async ({ page, playwright }) => {
    for (const ai of ['admin', 'nv007']) {
      const api = await Api.dangNhap(playwright, ai);
      const ov = (await api.goi('GET', '/v1/overview')).body;
      if (ai === 'admin') await dangNhap(page);
      else {
        await page.context().clearCookies();
        await dangNhapBang(page, ai);
      }
      await doiTai(page);
      for (const [khoa, ten] of [
        ['tin_chua_doc', 'Tin khách chưa đọc'],
        ['pmkt_tre', 'Tháng nhập liệu trễ hạn'],
        ['pmkt_cho_khoa', 'Chờ khóa sổ quá hạn'],
        ['pmkt_phan_mem', 'Khách có cảnh báo phần mềm kế toán'],
        ['dich_vu_sap_het', 'Dịch vụ có hạn sắp hết'],
        ['dich_vu_het_han', 'Dịch vụ có hạn đã hết'],
        ['don_phap_ly_chua_du_an', 'Đơn pháp lý chưa mở dự án'],
      ] as const) {
        await expect(page.getByText(ten, { exact: true })).toHaveCount(ov.the[khoa] ? 1 : 0);
      }
      await expect(the(page, 'Tuổi nợ')).toHaveCount(ov.bieu_do.tuoi_no ? 1 : 0);
      await expect(the(page, 'Cơ hội theo giai đoạn')).toHaveCount(
        ov.bieu_do.co_hoi_theo_giai_doan ? 1 : 0,
      );
    }
  });

  test('chọn nhân viên rồi bấm "Còn phải thu": danh sách đúng số dòng', async ({
    page,
    playwright,
  }) => {
    const admin = await Api.dangNhap(playwright, 'admin');
    const nv = await chonNv(admin);
    const the_ = (await admin.goi('GET', `/v1/overview?nv=${nv}`)).body.the.cong_no_con_lai;
    await dangNhap(page);
    await page.goto(`/?nv=${nv}`);
    await doiTai(page);
    const goi = page.waitForRequest(
      (r) => r.url().includes('/v1/receivables?') && r.url().includes(`nv=${nv}`),
    );
    await page.getByRole('link', { name: /Còn phải thu/ }).click();
    await goi;
    await expect(page).toHaveURL(new RegExp(`/receivables\\?.*nv=${nv}`));
    const khop = await admin.tatCa(`/v1/receivables?${new URLSearchParams(the_.query)}`);
    expect(khop).toHaveLength(the_.so_dong);
    if (the_.so_dong > 0) {
      await expect(page.locator('table.bang tbody tr')).toHaveCount(Math.min(50, the_.so_dong));
    }
  });

  test('số khách mở danh sách khách đúng nhóm', async ({ page, playwright }) => {
    const admin = await Api.dangNhap(playwright, 'admin');
    const nv = await chonNv(admin);
    const k = (await admin.goi('GET', `/v1/overview?nv=${nv}`)).body.khach_quan_ly;
    await dangNhap(page);
    await page.goto(`/?nv=${nv}`);
    await doiTai(page);
    await the(page, 'Khách hàng tôi quản lý').locator('a.the', { hasText: 'Đang hợp tác' }).click();
    await expect(page).toHaveURL(/\/customers\?.*nhom_ql=dang_hop_tac/);
    await expect(page.getByText('Đang lọc theo liên kết từ Tổng quan.')).toBeVisible();
    const q = new URLSearchParams({ ...k.danh_sach.query, nhom_ql: 'dang_hop_tac' });
    expect(await admin.tatCa(`/v1/customers?${q}`)).toHaveLength(k.dang_hop_tac);
    await doiTai(page);
    if (k.dang_hop_tac > 0) {
      await expect(page.locator('table.bang tbody tr')).toHaveCount(Math.min(50, k.dang_hop_tac));
    }
  });
});
