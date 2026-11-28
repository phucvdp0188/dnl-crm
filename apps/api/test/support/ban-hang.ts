/** Dữ liệu giả cho test báo giá, hợp đồng, dự án, công việc. */
import { caiDat, dichVu, hopDong, mauDuAn } from '../../src/db/schema/index.js';
import type { CrmWorld } from './crm.js';

export async function napDanhMuc(w: CrmWorld): Promise<void> {
  await w.tdb.db.insert(dichVu).values([
    {
      code: 'G0001',
      maDv: 'KT01',
      tenDv: 'Kế toán trọn gói',
      nhomDv: 'ke_toan',
      cachTinhPhi: 'co_dinh',
      donGia: '2000000',
      chuKyThu: 'thang',
      donGiaNhap: '500000',
    },
    {
      code: 'G0002',
      maDv: 'KT01',
      tenDv: 'Kế toán trọn gói',
      nhomDv: 'ke_toan',
      cachTinhPhi: 'co_dinh',
      donGia: '1500000',
      khachHangId: w.kh.K1,
    },
    {
      code: 'G0003',
      maDv: 'PL01',
      tenDv: 'Thành lập công ty',
      nhomDv: 'phap_ly',
      cachTinhPhi: 'co_dinh',
      donGia: '3000000',
      chuKyThu: 'mot_lan',
    },
    {
      code: 'G0004',
      maDv: 'CKS01',
      tenDv: 'Chữ ký số',
      nhomDv: 'san_pham_so',
      donGia: '1000000',
      thueVatBan: 'vat_10',
      doiTacCode: 'DT001',
    },
  ]);
  await w.tdb.db.insert(caiDat).values([
    { code: 'CD1', ten: 'TenCongTy', giaTri: 'Công ty Dịch vụ Thử' },
    { code: 'CD2', ten: 'VAT_MacDinh', giaTri: '8%' },
  ]);
  const buoc = (code: string, thuTu: number, them: Partial<typeof mauDuAn.$inferInsert>) => ({
    code,
    loaiDa: 'Thành lập doanh nghiệp',
    thuTu,
    tenViec: `Bước ${thuTu}`,
    soNgay: 2,
    giaoCho: 'quan_ly_du_an',
    ...them,
  });
  await w.tdb.db
    .insert(mauDuAn)
    .values([
      buoc('MDA0001', 1, { checklist: ['Thu thông tin', 'Soạn hồ sơ'], congDoanKpi: 'soan' }),
      buoc('MDA0002', 2, { sauBuoc: '1', giaoCho: 'thanh_vien_lan_luot' }),
    ]);
}

export async function taoHopDong(
  w: CrmWorld,
  code: string,
  khachHangId: string,
  them: Partial<typeof hopDong.$inferInsert> = {},
): Promise<string> {
  const [row] = await w.tdb.db
    .insert(hopDong)
    .values({ code, khachHangId, trangThai: 'nhap', ...them })
    .returning({ id: hopDong.id });
  return row!.id;
}
