/** K33: đọc tờ khai XML, nhập C12 PDF, Thông báo nộp trên API thật. File và số liệu đều bịa, sinh lúc chạy. */
import { expect, test, type Page } from '@playwright/test';
import { Api, chon, dangNhap, hop, kiemDienThoai, nut, o, type Dong } from './ho-tro';

type Khach = Dong & { code: string; ten_dn: string; mst: string | null };

const toKhai = (mst: string, ct40: number) => `<?xml version="1.0" encoding="UTF-8"?>
<HSoThueDTu><HSoKhaiThue><TTinChung><TTinTKhaiThue>
<TKhaiThue><maTKhai>842</maTKhai><tenTKhai>TỜ KHAI THUẾ GIÁ TRỊ GIA TĂNG (Mẫu số 01/GTGT)</tenTKhai>
<loaiTKhai>C</loaiTKhai><soLan>0</soLan><KyKKhaiThue><kieuKy>Q</kieuKy><kyKKhai>3/2031</kyKKhai></KyKKhaiThue></TKhaiThue>
<NNT><mst>${mst}</mst><tenNNT>Đơn vị giả e2e</tenNNT></NNT>
</TTinTKhaiThue></TTinChung>
<CTieuTKhaiChinh><ct40>${ct40}</ct40><ct43>0</ct43></CTieuTKhaiChinh></HSoKhaiThue></HSoThueDTu>`;

/** Một trang C12-TS giả: chữ đặt theo tọa độ (gốc dưới trái, đơn vị pt) như file mẫu của golden. */
async function pdfC12(page: Page, ten: string): Promise<Buffer> {
  const COT = { xh: 300, yt: 370, tn: 440, cong: 540 } as const;
  const manh: string[] = [];
  const chu = (s: string, x: number, y: number, giua = false) =>
    manh.push(
      `<div style="position:absolute;left:${x}pt;top:${842 - y}pt;white-space:pre;${giua ? 'transform:translateX(-50%)' : ''}">${s}</div>`,
    );
  const dong = (
    y: number,
    ma: string,
    nhan: string,
    so: Partial<Record<keyof typeof COT, string>>,
  ) => {
    chu(ma, 40, y);
    chu(nhan, 80, y);
    for (const [c, v] of Object.entries(so)) chu(v, COT[c as keyof typeof COT], y, true);
  };
  chu('Mẫu C12-TS', 450, 800);
  chu('THÔNG BÁO KẾT QUẢ ĐÓNG BHXH, BHYT, BHTN', 140, 786);
  chu('Tháng 9 năm 2031', 240, 772);
  chu(`Kính gửi: ${ten}`, 40, 758);
  chu('Mã đơn vị: TZ9001E', 40, 744);
  chu('BHXH Quận Giả Định', 40, 730);
  chu('STT', 40, 620);
  chu('Nội dung', 80, 620);
  for (const [s, c] of [['BHXH', 'xh'], ['BHYT', 'yt'], ['BHTN', 'tn'], ['CỘNG', 'cong']] as const) chu(s, COT[c], 620, true); // prettier-ignore
  dong(590, 'B', 'Phát sinh trong kỳ', {});
  dong(576, '2', 'Quỹ lương', { xh: '36.000.000', yt: '36.000.000', tn: '36.000.000' });
  dong(562, '3', 'Số phải đóng', { xh: '9.180.000', yt: '1.620.000', tn: '720.000', cong: '11.520.000' }); // prettier-ignore
  dong(548, 'C', 'Số đã đóng', { cong: '20.000' });
  dong(534, 'Đ', 'Chuyển kỳ sau', {});
  dong(520, '1', 'Số lao động', { xh: '6', yt: '6', tn: '5' });
  dong(506, '2.2', 'Số thiếu', { cong: '11.500.000' });
  chu('a) Kết quả đóng: còn phải đóng', 40, 480);
  chu('Giả Định, ngày 3 tháng 10 năm 2031', 340, 440);
  const trang = await page.context().newPage();
  await trang.setContent(
    `<!doctype html><html><head><meta charset="utf-8"><style>@page{size:595pt 842pt;margin:0}body{margin:0;font:8pt Arial,sans-serif}</style></head><body>${manh.join('')}</body></html>`,
  );
  const pdf = await trang.pdf({ preferCSSPageSize: true });
  await trang.close();
  return pdf;
}

async function khachCoMst(api: Api): Promise<Khach> {
  const ds = (await api.tatCa('/v1/customers')) as Khach[];
  const k = ds.find((x) => x.mst && ds.filter((y) => y.mst === x.mst).length === 1);
  expect(k, 'cần khách có MST').toBeTruthy();
  return k!;
}

test('tờ khai XML: nhận khách theo MST, ghi nợ thuế rồi tạo thông báo nộp', async ({
  page,
  playwright,
}, info) => {
  const admin = await Api.dangNhap(playwright, 'admin');
  const khach = await khachCoMst(admin);
  await dangNhap(page);
  await page.goto('/records?tab=no-thue');
  await nut(page, 'Đọc tờ khai XML').click();
  const h = hop(page, 'Đọc tờ khai XML');
  await h.getByLabel('File tờ khai XML').setInputFiles([
    { name: 'gtgt.xml', mimeType: 'text/xml', buffer: Buffer.from(toKhai(khach.mst!, 4_321_000)) },
    { name: 'hong.xml', mimeType: 'text/xml', buffer: Buffer.from('<Invoice/>') },
  ]);
  await expect(h).toContainText('Không phải file XML tờ khai thuế điện tử');
  await expect(h.getByRole('checkbox', { name: 'Ghi gtgt.xml' })).toBeChecked();
  await expect(h.getByRole('checkbox', { name: 'Ghi hong.xml' })).not.toBeChecked();
  await kiemDienThoai(page, info, 'to-khai');
  await nut(h, 'Ghi vào Nợ thuế (1)').click();
  await expect(h).toContainText('thêm 1, cập nhật 0');
  await nut(h, 'Thông báo nộp cho khách').click();
  await expect(chon(h, 'Người thực hiện')).toHaveValue('');
  await nut(h, 'Tạo thông báo nộp').click();
  await expect(h).toContainText('Đã xử lý 1 khách');
  await expect(h.getByRole('link', { name: /^CV/ })).toBeVisible();

  const no = (await admin.tatCa(`/v1/tax-debts?khach_hang_id=${khach.id}`)).filter(
    (r) => (r as Dong & { ky: string }).ky === '2031-Q3',
  );
  expect(no).toHaveLength(1);

  // Form công việc: việc "Thông báo nộp thuế" tự tích khoản còn nợ của khách và gợi ý hạn.
  const tieuDe = `Thông báo nộp thuế e2e ${String(Date.now()).slice(-7)}`;
  await page.goto('/tasks');
  await nut(page, 'Thêm việc').click();
  const f = page.getByRole('dialog');
  await f.getByRole('searchbox', { name: 'Tìm khách hàng' }).fill(khach.code);
  await chon(f, 'Khách hàng').selectOption(khach.id);
  await o(f, 'Tiêu đề').fill(tieuDe);
  const khoan = f.getByRole('group', { name: /^Khoản cần nộp/ });
  await expect(khoan).toContainText('4.321.000');
  await expect(khoan.getByRole('checkbox', { checked: true }).first()).toBeVisible();
  await expect(f.getByLabel('Hạn xử lý')).not.toHaveValue('');
  await kiemDienThoai(page, info, 'viec-khoan-no');
  await nut(f, 'Tạo công việc').click();
  await expect(f).toBeHidden();
  const viec = (await admin.tatCa(`/v1/tasks?khach_hang_id=${khach.id}`)).find(
    (r) => (r as Dong & { tieu_de: string }).tieu_de === tieuDe,
  )!;
  const chiTiet = (await admin.goi('GET', `/v1/tasks/${viec.id}`)).body;
  expect(chiTiet.khoan_no.length).toBeGreaterThan(0);
  await admin.dong();
});

test('thông báo C12: đọc PDF, nhận khách theo tên, ghi và lưu file', async ({
  page,
  playwright,
}, info) => {
  const admin = await Api.dangNhap(playwright, 'admin');
  const khach = await khachCoMst(admin);
  await dangNhap(page);
  await page.goto('/records?tab=bao-hiem');
  const pdf = await pdfC12(page, khach.ten_dn);
  await nut(page, 'Nhập thông báo C12').click();
  const h = hop(page, 'Nhập thông báo C12');
  await h
    .getByLabel('File thông báo C12 (PDF)')
    .setInputFiles({ name: 'c12.pdf', mimeType: 'application/pdf', buffer: pdf });
  await expect(h).toContainText('còn nợ 11.500.000');
  await expect(h).toContainText('TZ9001E');
  const ghi = h.getByRole('checkbox', { name: 'Ghi c12.pdf' });
  // Dữ liệu giả có thể trùng tên doanh nghiệp: khi đó chọn tay.
  if (!(await ghi.isChecked())) {
    await h.getByRole('searchbox', { name: 'Tìm khách hàng' }).fill(khach.code);
    await chon(h, 'Khách của c12.pdf').selectOption(khach.id);
  }
  await expect(ghi).toBeChecked();
  await expect(o(h, 'Số phải nộp (₫)')).toHaveCount(0);
  await kiemDienThoai(page, info, 'c12');
  await nut(h, 'Ghi vào Nợ BHXH (1)').click();
  await expect(h).toContainText('Đã ghi 1 thông báo');
  await expect(h).not.toContainText('chưa lưu được file');

  const rows = (await admin.tatCa('/v1/insurance-debts?qua_han=false')) as (Dong & {
    ky: string;
    ma_don_vi: string | null;
    file_thong_bao: string[] | null;
  })[];
  const dong = rows.find((r) => r.ky === '2031-09' && r.file_thong_bao?.length);
  expect(dong?.ma_don_vi).toBe('TZ9001E');
  await admin.dong();
});

test('phiếu báo cáo thuế: đọc XML đã tải lên và ghi nợ cho khách của phiếu', async ({
  page,
  playwright,
}) => {
  const admin = await Api.dangNhap(playwright, 'admin');
  const khach = await khachCoMst(admin);
  const phieu = await admin.goi('POST', '/v1/reports', {
    khach_hang_id: khach.id,
    loai_bc: 'Tờ khai thuế GTGT',
    ky: '2031-Q4',
  });
  expect(phieu.status, JSON.stringify(phieu.body)).toBe(201);
  const noiDung = Buffer.from(toKhai(khach.mst!, 777_000).replace('3/2031', '4/2031'));
  const tep = await admin.goi('POST', '/v1/files', {
    loai: 'bao_cao',
    doi_tuong_id: phieu.body.id,
    ten_file: 'to-khai.xml',
    kich_thuoc: noiDung.length,
  });
  expect(tep.status, JSON.stringify(tep.body)).toBe(201);
  const put = await fetch(tep.body.tai_len.url, {
    method: tep.body.tai_len.method,
    headers: tep.body.tai_len.headers,
    body: new Uint8Array(noiDung),
  });
  expect(put.ok).toBe(true);
  expect((await admin.goi('POST', `/v1/files/${tep.body.file.id}:complete`)).status).toBe(200);

  await dangNhap(page);
  await page.goto(`/reports/${phieu.body.id}`);
  await nut(page, 'Đọc tờ khai & ghi Nợ thuế').click();
  const h = hop(page, 'Đọc tờ khai XML');
  await nut(h, 'Đọc file XML đã đính kèm').click();
  await expect(h.getByRole('checkbox', { name: 'Ghi to-khai.xml' })).toBeChecked();
  await nut(h, 'Ghi vào Nợ thuế (1)').click();
  await expect(h).toContainText('thêm 1, cập nhật 0');
  await admin.dong();
});
