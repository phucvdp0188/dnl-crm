import { ENUM_NGHIEP_VU, trang_thai_thanh_toan } from '@dnl/domain';
import { describe, expect, it } from 'vitest';
import { sinh_du_lieu_gia } from './fake.js';

describe.each([
  [40, 42],
  [40, 3],
  [200, 42],
])('đơn và phiếu giả (khach=%i, seed=%i)', (khach, seed) => {
  const bo = sinh_du_lieu_gia({ khach, seed });
  const don = bo.sheet.get('DonHang')!;
  const phieu = bo.sheet.get('ThanhToan')!;
  // `Sales.js:don_daThu_`: chỉ phiếu của khách, thu cộng, chi trừ.
  const da_thu = new Map<string, number>();
  for (const p of phieu) {
    if (!p.MaDon || p.DoiTuong !== 'Khách hàng') continue;
    const so = (p.Loai === 'Chi' ? -1 : 1) * Number(p.SoTien);
    da_thu.set(p.MaDon, (da_thu.get(p.MaDon) ?? 0) + so);
  }

  it('DaThu, ConLai, TrangThaiTT khớp phiếu và công thức (`Sales.js:don_calc_`)', () => {
    const lech = don.filter((d) => {
      const tong = Number(d.TongTien);
      const thu = da_thu.get(d.MaDon!) ?? 0;
      const tt = trang_thai_thanh_toan(tong, thu);
      return (
        Number(d.DaThu) !== thu ||
        Number(d.ConLai) !== (d.TrangThai === 'Hủy' ? 0 : tong - thu) ||
        d.TrangThaiTT !== ENUM_NGHIEP_VU.TT_TT_DON.nhan_cua_ma[tt]
      );
    });
    expect(lech.map((d) => d.MaDon)).toEqual([]);
  });

  it('đơn hủy không giữ tiền; không đơn nào thu vượt; không phiếu 0 đồng', () => {
    for (const d of don) {
      const thu = da_thu.get(d.MaDon!) ?? 0;
      if (d.TrangThai === 'Hủy') expect(thu, d.MaDon).toBe(0);
      expect(thu, d.MaDon).toBeLessThanOrEqual(Number(d.TongTien));
    }
    expect(phieu.filter((p) => Number(p.SoTien) <= 0).map((p) => p.MaTT)).toEqual([]);
  });

  it('có đủ ba trạng thái thanh toán', () => {
    expect(new Set(don.map((d) => d.TrangThaiTT))).toEqual(
      new Set(['Chưa thanh toán', 'Thanh toán một phần', 'Đã thanh toán']),
    );
  });
});
