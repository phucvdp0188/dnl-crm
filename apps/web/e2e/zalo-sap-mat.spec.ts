/** K34b: khách sắp mất Zalo (menu 06). Uid và thời điểm giả ghi thẳng vào DB; không gọi Zalo. */
import { expect, test } from '@playwright/test';
import { Api, dangNhapBang, kiemDienThoai, nut, sqlE2e, UNG_VIEN } from './ho-tro';

test('sắp mất Zalo: một người một dòng, phạm vi nhân viên, chép lời nhắn, khách nhắn lại', async ({
  page,
  context,
  playwright,
}, info) => {
  const hau = String(Date.now()).slice(-7);
  const admin = await Api.dangNhap(playwright, 'admin');
  const taoKhach = async (ten: string, nv: string) => {
    const r = await admin.goi('POST', '/v1/customers', {
      ten_dn: `${ten} ${hau}`,
      trang_thai: 'dang_hop_tac',
      nv_phu_trach: nv,
    });
    return r.status === 201 ? (r.body.id as string) : null;
  };

  // Hai nhân viên nhận phụ trách được (nhân viên mảng Pháp lý thì API từ chối).
  const nv: { username: string; id: string; khach: string }[] = [];
  for (const username of UNG_VIEN.NV) {
    const a = await Api.dangNhap(playwright, username);
    const khach = await taoKhach(`Zalo ${username}`, a.me.id);
    await a.dong();
    if (khach) nv.push({ username, id: a.me.id, khach });
    if (nv.length === 2) break;
  }
  expect(nv.length, 'dữ liệu giả cần hai nhân viên nhận khách được').toBe(2);
  const [toi, nguoiKhac] = [nv[0]!, nv[1]!];
  const khachHai = (await taoKhach('Zalo chi nhánh', toi.id))!;

  /**
   * Người liên hệ mới của khách, cửa sổ còn `con` giờ (âm là đã đóng). Tính theo cài đặt đang có trong DB vì
   * `trao-doi.spec.ts` để cửa sổ tư vấn 6 ngày.
   */
  const taoNguoi = async (khach: string, ten: string, stt: number, con: number) => {
    const hoTen = `${ten} ${hau}`;
    const sdt = `09${stt}${hau}`;
    const r = await admin.goi('POST', `/v1/customers/${khach}/contacts`, {
      moi: { ho_ten: hoTen, sdt },
      vai_tro: 'Giám đốc',
    });
    expect(r.status, JSON.stringify(r.body)).toBe(201);
    const d = (await admin.goi('GET', `/v1/customers/${khach}`)).body;
    const id = d.lien_he.find((l: { ho_ten: string }) => l.ho_ten === hoTen).lien_he_id as string;
    await sqlE2e(
      `update crm.lien_he set zalo_uid = $1, zalo_uu_tien_email = false, zalo_khong_ph = 2,
         zalo_tuong_tac_cuoi = now() - make_interval(hours =>
           coalesce((select gia_tri::int from sys.cai_dat where code = 'ZaloSoNgay'), 7) * 24
           - coalesce((select gia_tri::int from sys.cai_dat where code = 'ZaloAnToanGio'), 12) - $2::int)
       where id = $3`,
      [`88${stt}${hau}`, con, id],
    );
    return { id, hoTen, sdt };
  };
  const sap = await taoNguoi(toi.khach, 'Sắp Đóng', 1, 26);
  const dong = await taoNguoi(toi.khach, 'Đã Đóng', 2, -44);
  const cuaNguoiKhac = await taoNguoi(nguoiKhac.khach, 'Người Khác', 3, 26);
  const gan = await admin.goi('POST', `/v1/customers/${khachHai}/contacts`, { lien_he_id: sap.id });
  expect(gan.status, JSON.stringify(gan.body)).toBe(201);
  await admin.dong();

  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await dangNhapBang(page, toi.username);
  await page.goto('/zalo-expiring');
  const hang = (ten: string) => page.getByRole('row').filter({ hasText: ten });

  await expect(hang(sap.hoTen)).toHaveCount(1);
  await expect(
    hang(sap.hoTen).getByRole('link', { name: `Zalo ${toi.username} ${hau}` }),
  ).toHaveAttribute('href', `/customers/${toi.khach}`);
  await expect(hang(sap.hoTen).getByRole('link', { name: `Zalo chi nhánh ${hau}` })).toBeVisible();
  await expect(hang(sap.hoTen)).toContainText('1 ngày');
  await expect(hang(dong.hoTen)).toContainText('Đã đóng');
  await expect(hang(cuaNguoiKhac.hoTen)).toHaveCount(0);
  await expect(hang(sap.hoTen).getByRole('link', { name: 'Gọi' })).toHaveAttribute(
    'href',
    `tel:${sap.sdt}`,
  );
  await expect(hang(sap.hoTen).getByRole('link', { name: 'Mở Zalo' })).toHaveAttribute(
    'href',
    `https://zalo.me/${sap.sdt}`,
  );

  await nut(hang(sap.hoTen), 'Sao chép lời nhắn').click();
  await expect(nut(hang(sap.hoTen), 'Đã sao chép')).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain('Zalo OA');

  await page.screenshot({ path: info.outputPath('sap-mat-may-tinh.png'), fullPage: true });
  await kiemDienThoai(page, info, 'sap-mat');

  // Khách nhắn lại OA: hạn làm mới, dòng rời danh sách.
  await sqlE2e(`update crm.lien_he set zalo_tuong_tac_cuoi = now() where id = $1`, [sap.id]);
  await page.reload();
  await expect(hang(dong.hoTen)).toHaveCount(1);
  await expect(hang(sap.hoTen)).toHaveCount(0);
});
