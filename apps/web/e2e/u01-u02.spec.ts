/**
 * Kịch bản nghiệm thu U01 (Bảng việc, công việc) và U02 (lịch nghĩa vụ, ngày nghỉ) của file rà soát.
 * API dùng đồng hồ thật nên U01 chạy với "tháng trước → tháng này" thay cho 12 → 01; cùng một quy tắc.
 * Câu "file xuất cùng phạm vi" thuộc việc xuất Excel, chưa kiểm ở đây.
 */
import { expect, test, type PlaywrightWorkerArgs } from '@playwright/test';
import { Api, chon, dangNhap, dangNhapBang, khop, nut, UNG_VIEN, locNhanh } from './ho-tro';

const homNay = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(
  new Date(),
);
const cong = (ngay: string, so: number) => {
  const d = new Date(`${ngay}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + so);
  return d.toISOString().slice(0, 10);
};
const kyNay = homNay.slice(0, 7);
const kyTruoc = cong(`${kyNay}-01`, -1).slice(0, 7);
const hien = (v: string) => `${v.slice(8)}/${v.slice(5, 7)}/${v.slice(0, 4)}`;
const ngayThang = (v: string) => `${v.slice(8)}/${v.slice(5, 7)}`;

interface Viec {
  id: string;
  code: string;
}
interface Hang {
  khach_hang_id: string;
  ten_khach_hang: string;
  o: Record<string, { st: string; so_viec?: number }>;
}

interface Bo {
  nv: string;
  nvId: string;
  tn: string;
  a: { id: string; ten: string };
  b: { id: string; ten: string };
  ton: Viec;
  xong: Viec;
  mo: Viec;
  khac: Viec;
  sap: Viec;
  duyet: Viec;
}

async function tao(
  api: Api,
  data: Record<string, unknown>,
): Promise<Viec & { checklist: { id: string }[] }> {
  const r = await api.goi('POST', '/v1/tasks', data);
  expect(r.status, JSON.stringify(r.body)).toBe(201);
  return r.body;
}

const TEN_KHACH = 'Công ty U01 giả';

/** Một nhân viên trong nhóm trưởng nhóm có việc nhập liệu phải duyệt, và một khách của người khác. */
async function chuanBi(playwright: PlaywrightWorkerArgs['playwright']): Promise<Bo> {
  const admin = await Api.dangNhap(playwright, 'admin');
  const mau = (await admin.goi('GET', '/v1/task-templates')).body.rows.find(
    (m: { code: string }) => m.code === 'M04',
  );
  // Như bang-viec.spec: nới mẫu nhập liệu của dữ liệu giả để sinh được việc phải duyệt.
  await admin.goi(
    'PATCH',
    `/v1/task-templates/${mau.id}`,
    { ap_dung_dich_vu: [], ap_dung_linh_vuc: [] },
    khop(mau.version),
  );
  const bang = async (nvId: string, ky: string): Promise<Hang[]> =>
    (await admin.goi('GET', `/v1/work-board?ky=${ky}&nhan_vien_id=${nvId}`)).body.hang ?? [];

  const nvs: { u: string; id: string }[] = [];
  for (const u of UNG_VIEN.NV) {
    const a = await Api.dangNhap(playwright, u);
    nvs.push({ u, id: a.me.id });
    await a.dong();
  }

  for (const tn of UNG_VIEN.TN) {
    const apiTn = await Api.dangNhap(playwright, tn);
    const team = (await apiTn.goi('GET', '/v1/work-board/team')).body.hang as {
      nhan_vien_id: string;
    }[];
    for (const nv of nvs.filter((x) => team.some((r) => r.nhan_vien_id === x.id))) {
      for (const k of await bang(nv.id, kyNay)) {
        const sinh = await admin.goi('POST', '/v1/recurring-tasks:generate', {
          ngay: homNay,
          mau_ids: [mau.id],
          khach_hang_ids: [k.khach_hang_id],
        });
        const duyet = sinh.body.viec?.[0];
        if (!duyet || duyet.nguoi_thuc_hien !== nv.id) continue;
        if ((await apiTn.goi('GET', `/v1/tasks/${duyet.id}/review`)).status !== 200) continue;
        let b: Hang | undefined;
        for (const khac of nvs.filter((x) => x.id !== nv.id)) {
          b = (await bang(khac.id, kyNay))[0];
          if (b) break;
        }
        if (!b) continue;
        // Khách giả mới của nhân viên: cột "Việc phát sinh" chỉ có đúng các việc bài này tạo.
        const taoKhach = await admin.goi('POST', '/v1/customers', {
          ten_dn: TEN_KHACH,
          trang_thai: 'dang_hop_tac',
          nv_phu_trach: nv.id,
        });
        // Nhân viên mảng Pháp lý không làm phụ trách kế toán được: thử người khác.
        if (taoKhach.body.code === 'sai_mang_phu_trach') break;
        expect(taoKhach.status, JSON.stringify(taoKhach.body)).toBe(201);
        const a = { khach_hang_id: taoKhach.body.id as string };

        // Gửi duyệt việc nhập liệu: tick đủ bước, đối chiếu đủ tài khoản.
        const apiNv = await Api.dangNhap(playwright, nv.u);
        const v = (await apiNv.goi('GET', `/v1/tasks/${duyet.id}`)).body;
        for (const c of v.checklist) {
          await apiNv.goi('POST', `/v1/tasks/${duyet.id}/checklist/${c.id}:check`, { xong: true });
        }
        const rv = (await apiNv.goi('GET', `/v1/tasks/${duyet.id}/review`)).body;
        for (const tk of rv.doi_chieu) {
          await apiNv.goi('POST', `/v1/tasks/${duyet.id}:reconcile`, {
            tai_khoan: tk.tai_khoan,
            xong: true,
          });
        }
        const moi = (await apiNv.goi('GET', `/v1/tasks/${duyet.id}`)).body;
        const gui = await apiNv.goi('POST', `/v1/tasks/${duyet.id}:submit`, {}, khop(moi.version));
        expect(gui.status, JSON.stringify(gui.body)).toBe(200);

        const chung = { nguoi_thuc_hien: nv.id };
        const ton = await tao(admin, {
          ...chung,
          tieu_de: 'U01 tồn tháng trước',
          khach_hang_id: a.khach_hang_id,
          han_xu_ly: `${kyTruoc}-10`,
          checklist: ['Bước một', 'Bước hai'],
        });
        await apiNv.goi('POST', `/v1/tasks/${ton.id}/checklist/${ton.checklist[0]!.id}:check`, {
          xong: true,
        });
        await apiNv.dong();
        const xong = await tao(admin, {
          ...chung,
          tieu_de: 'U01 đã xong tháng này',
          khach_hang_id: a.khach_hang_id,
          han_xu_ly: homNay,
        });
        const x = (await admin.goi('GET', `/v1/tasks/${xong.id}`)).body;
        const dong = await admin.goi(
          'POST',
          `/v1/tasks/${xong.id}:move-status`,
          { trang_thai: 'hoan_thanh' },
          khop(x.version),
        );
        expect(dong.status, JSON.stringify(dong.body)).toBe(200);
        const mo = await tao(admin, {
          ...chung,
          tieu_de: 'U01 hạn hôm nay',
          khach_hang_id: a.khach_hang_id,
          han_xu_ly: homNay,
        });
        const khac = await tao(admin, {
          ...chung,
          tieu_de: 'U01 khách người khác',
          khach_hang_id: b.khach_hang_id,
          han_xu_ly: homNay,
        });
        const sap = await tao(admin, {
          ...chung,
          tieu_de: 'U01 hạn năm ngày nữa',
          khach_hang_id: b.khach_hang_id,
          han_xu_ly: cong(homNay, 5),
        });
        await apiTn.dong();
        await admin.dong();
        return {
          nv: nv.u,
          nvId: nv.id,
          tn,
          a: { id: a.khach_hang_id, ten: TEN_KHACH },
          b: { id: b.khach_hang_id, ten: b.ten_khach_hang },
          ton,
          xong,
          mo,
          khac,
          sap,
          duyet,
        };
      }
    }
    await apiTn.dong();
  }
  throw new Error('Dữ liệu giả không có nhân viên phù hợp cho U01');
}

test.describe.serial('U01: bảng việc và công việc', () => {
  let bo: Bo;

  test('chuẩn bị dữ liệu', async ({ playwright }) => {
    bo = await chuanBi(playwright);
  });

  test('của tôi: việc tồn giữ hạn gốc, đếm đúng, mở đúng việc, lọc ma trận', async ({ page }) => {
    await dangNhapBang(page, bo.nv);
    await page.goto('/work-board');
    const maTran = page.getByRole('table', { name: /^Việc tháng/ });
    const hang = maTran.getByRole('row').filter({ hasText: bo.a.ten });
    const oTon = hang.getByRole('button').filter({ hasText: 'việc tồn' });
    await expect(oTon).toHaveCount(1);
    await expect(oTon).toContainText('1/2');
    await expect(oTon).toContainText(`hạn 10/${kyTruoc.slice(5)}`);
    await expect(oTon).toContainText('3 việc');

    const khac = page.getByRole('region', { name: 'Việc ở khách người khác phụ trách' });
    await expect(nut(khac, `Mở ${bo.khac.code}`)).toHaveCount(1);
    await expect(maTran.getByRole('row').filter({ hasText: bo.b.ten })).toHaveCount(0);

    await oTon.click();
    await expect(page.getByRole('dialog')).toContainText(bo.ton.code);
    await page.getByRole('dialog').getByRole('button', { name: 'Đóng' }).click();

    const tim = page.getByRole('searchbox', { name: 'Tìm khách' });
    await tim.fill(bo.a.ten);
    await expect(hang).toHaveCount(1);
    await expect(page.getByText(/Đang hiện \d+\/\d+ khách/)).toBeVisible();
    await tim.fill('không có khách này');
    await expect(page.getByText('Không có khách nào khớp bộ lọc.')).toBeVisible();
    await tim.fill('');
    await chon(page, 'Trạng thái ô').selectOption('over');
    await expect(hang).toHaveCount(1);
    await chon(page, 'Trạng thái ô').selectOption('');
    // Khách mới chưa có dịch vụ kế toán nên thuộc loại "chỉ giấy phép".
    await chon(page, 'Loại khách').selectOption('gp');
    await expect(hang).toHaveCount(1);
    await chon(page, 'Loại khách').selectOption('kt');
    await expect(hang).toHaveCount(0);
    await chon(page, 'Loại khách').selectOption('');

    // Đổi sang tháng trước: việc tồn nằm đúng tháng hạn của nó, không còn nhãn tồn.
    await page.goto(`/work-board?ky=${kyTruoc}`);
    const cu = maTran.getByRole('row').filter({ hasText: bo.a.ten });
    await expect(cu).toContainText('1/2');
    await expect(cu).not.toContainText('việc tồn');
  });

  test('nhóm và toàn công ty: mỗi người một lần; hàng chờ duyệt đúng việc', async ({ page }) => {
    await dangNhapBang(page, bo.tn);
    await page.goto('/work-board/team');
    const dongNv = page.locator(`a[href$="nhan_vien_id=${bo.nvId}"]`);
    await expect(
      page.getByRole('table', { name: 'Điểm theo nhân viên' }).locator(dongNv),
    ).toHaveCount(1);
    await page.goto('/work-board/review');
    await expect(nut(page, `Kiểm tra ${bo.duyet.code}`)).toHaveCount(1);

    await nut(page, 'Đăng xuất').click();
    await dangNhap(page);
    await page.goto('/work-board/company');
    await expect(dongNv).toHaveCount(1);
  });

  test('công việc: tìm, lọc theo người, khách, hôm nay và 7 ngày', async ({ page }) => {
    await dangNhap(page);
    await page.goto('/tasks');
    await page.getByRole('searchbox', { name: 'Tìm việc' }).fill('U01');
    await chon(page, 'Người thực hiện').selectOption(bo.nvId);
    await expect(page.getByRole('checkbox', { name: 'Việc của tôi' })).not.toBeChecked();
    const bang = page.getByRole('table', { name: 'Danh sách công việc' });
    const co = (ten: string) => bang.getByRole('link', { name: ten, exact: true });

    await locNhanh(page, 'Hiển thị', 'Hạn hôm nay').click();
    await expect(co('U01 hạn hôm nay')).toBeVisible();
    await expect(co('U01 khách người khác')).toBeVisible();
    await expect(co('U01 hạn năm ngày nữa')).toHaveCount(0);
    await expect(co('U01 tồn tháng trước')).toHaveCount(0);
    // Việc đã đóng không tính là việc phải làm hôm nay.
    await expect(co('U01 đã xong tháng này')).toHaveCount(0);

    await locNhanh(page, 'Hiển thị', 'Hạn 7 ngày tới').click();
    await expect(co('U01 hạn năm ngày nữa')).toBeVisible();

    await chon(page, 'Khách hàng').selectOption({ label: await nhanKhach(page, bo.b.ten) });
    await expect(co('U01 hạn hôm nay')).toHaveCount(0);
    await expect(co('U01 khách người khác')).toBeVisible();
  });
});

/** Ô chọn khách tìm trên máy chủ: gõ tên rồi lấy đúng nhãn "mã · tên". */
async function nhanKhach(page: import('@playwright/test').Page, ten: string) {
  await page.getByRole('searchbox', { name: 'Tìm khách hàng' }).fill(ten);
  const lua = chon(page, 'Khách hàng').locator('option', { hasText: ten });
  await expect(lua).toHaveCount(1);
  return (await lua.textContent())!;
}

test.describe.serial('U02: hạn trùng cuối tuần, ngày nghỉ, lịch nội bộ', () => {
  const nam = new Date().getFullYear() + 1;
  const thu = (thang: number, thuTrongTuan: number) => {
    let d = `${nam}-${String(thang).padStart(2, '0')}-08`;
    while (new Date(`${d}T00:00:00Z`).getUTCDay() !== thuTrongTuan) d = cong(d, 1);
    return d;
  };
  const cuoiTuan = thu(3, 6); // thứ Bảy
  const le = thu(4, 3); // thứ Tư, khai là ngày nghỉ
  const noiBo = thu(5, 0); // Chủ nhật
  // Trong năm đang xem ở "Bảng năm": gần cuối năm, +12 ngày sang năm sau thì bảng không còn dòng.
  const sapToi = [cong(homNay, 12), `${homNay.slice(0, 4)}-12-31`].sort()[0]!;

  test('chuẩn bị: một ngày nghỉ và bốn việc trong lịch', async ({ playwright }) => {
    const admin = await Api.dangNhap(playwright, 'admin');
    const nghi = await admin.goi('POST', '/v1/holidays', { ngay: le, mo_ta: 'Lễ giả U02' });
    expect(nghi.status, JSON.stringify(nghi.body)).toBe(201);
    const them = async (ten_viec: string, ngay: string, khong_lui = false) => {
      const r = await admin.goi('POST', '/v1/compliance-calendar', {
        loai: 'quan_ly_dnl',
        ten_viec,
        chu_ky: 'mot_lan',
        thang: [Number(ngay.slice(5, 7))],
        ngay: [String(Number(ngay.slice(8)))],
        nam_tu: Number(ngay.slice(0, 4)),
        nam_den: Number(ngay.slice(0, 4)),
        khong_lui,
      });
      expect(r.status, JSON.stringify(r.body)).toBe(201);
    };
    await them('U02 cuối tuần', cuoiTuan);
    await them('U02 ngày lễ', le);
    await them('U02 nội bộ', noiBo, true);
    await them('U02 sắp tới', sapToi);
    await admin.dong();
  });

  test('bảng năm và theo tháng cùng một ngày, có hạn gốc và lý do', async ({ page }) => {
    await dangNhap(page);
    await page.goto('/compliance-calendar');
    await chon(page, 'Năm').selectOption(String(nam));
    await page.getByRole('searchbox', { name: 'Tìm việc, văn bản' }).fill('u02');
    const dong = (ten: string) => page.getByRole('row').filter({ hasText: ten });
    // Tìm kiếm đã bỏ các việc khác của dữ liệu giả.
    await expect(dong('Nghĩa vụ giả')).toHaveCount(0);

    const thuHai = cong(cuoiTuan, 2);
    await expect(dong('U02 cuối tuần')).toContainText(
      `${ngayThang(thuHai)} (lùi từ ${ngayThang(cuoiTuan)})`,
    );
    await expect(dong('U02 cuối tuần')).toContainText('là thứ Bảy');
    await expect(dong('U02 ngày lễ')).toContainText(
      `${ngayThang(cong(le, 1))} (lùi từ ${ngayThang(le)})`,
    );
    await expect(dong('U02 ngày lễ')).toContainText('là Lễ giả U02');
    await expect(dong('U02 nội bộ')).toContainText(ngayThang(noiBo));
    await expect(dong('U02 nội bộ')).toContainText('Không lùi theo quy tắc riêng (Chủ nhật)');
    for (const ten of ['U02 cuối tuần', 'U02 ngày lễ', 'U02 nội bộ']) {
      await expect(dong(ten)).toContainText('Chưa rà soát');
    }

    await nut(page, 'Theo tháng').click();
    for (const [ten, goc, han] of [
      ['U02 cuối tuần', cuoiTuan, thuHai],
      ['U02 ngày lễ', le, cong(le, 1)],
      ['U02 nội bộ', noiBo, noiBo],
    ] as const) {
      await chon(page, 'Tháng').selectOption(String(Number(goc.slice(5, 7))));
      await expect(dong(ten).locator('[data-cot="Hạn áp dụng"]')).toHaveText(hien(han));
      await expect(dong(ten).locator('[data-cot="Hạn gốc"]')).toHaveText(hien(goc));
      await expect(dong(ten)).toContainText('Chưa rà soát');
    }
  });

  test('sắp đến hạn 30 ngày; bản in bỏ menu, bộ lọc, nút và ghi điều kiện lọc', async ({
    page,
  }) => {
    await dangNhap(page);
    await page.goto('/compliance-calendar');
    await page.getByRole('searchbox', { name: 'Tìm việc, văn bản' }).fill('U02');
    await nut(page, 'Sắp đến hạn 30 ngày').click();
    const dong = page.getByRole('row').filter({ hasText: 'U02 sắp tới' });
    await expect(dong.locator('[data-cot="Hạn gốc"]')).toHaveText(hien(sapToi));
    await expect(page.getByRole('row').filter({ hasText: 'U02 nội bộ' })).toHaveCount(0);

    await nut(page, 'Bảng năm').click();
    await expect(page.getByRole('columnheader', { name: 'Thao tác' })).toBeVisible();
    await page.emulateMedia({ media: 'print' });
    await expect(page.getByRole('navigation', { name: 'Menu chính' })).toBeHidden();
    await expect(page.getByRole('searchbox', { name: 'Tìm việc, văn bản' })).toBeHidden();
    await expect(page.getByRole('columnheader', { name: 'Thao tác' })).toBeHidden();
    await expect(page.getByText(/Cả năm \d{4} · tìm “U02”/)).toBeVisible();
  });
});
