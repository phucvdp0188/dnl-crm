import { describe, expect, it } from 'vitest';
import { tong_hop_ban_hang, type DonBanHang } from './ban-hang.js';

const don = (id: string, o: Partial<DonBanHang>): DonBanHang => ({
  id,
  code: id,
  khach_hang_id: 'k1',
  ten_khach: 'Khách 1',
  nguon_khach: 'gioi_thieu',
  nguoi_phu_trach: 'nv1',
  ngay_dang_ky: '2026-01-31',
  ngay_giao: null,
  trang_thai: 'dang_xu_ly',
  tong_tien_hang: 0,
  tong_tien: 0,
  tong_gia_nhap: 0,
  loi_nhuan: 0,
  con_lai: 0,
  ...o,
});

/**
 * Golden K14: ba đơn ở ranh giới hai kỳ (tháng 1 và tháng 2/2026).
 * A (31/01, 1.000.000) thu hai lần: 400.000 ngày 31/01 và 600.000 ngày 01/02.
 * B (01/02, 2.000.000) bị hủy sau khi thu 500.000 (ngày 01/02), hoàn 500.000 ngày 02/02.
 * C (01/02, 3.000.000) chưa thu.
 */
const A = don('A', { ngay_dang_ky: '2026-01-31', tong_tien_hang: 1_000_000, tong_tien: 1_080_000 });
const B = don('B', { ngay_dang_ky: '2026-02-01', tong_tien_hang: 2_000_000, trang_thai: 'huy' });
const C = don('C', {
  ngay_dang_ky: '2026-02-01',
  tong_tien_hang: 3_000_000,
  tong_tien: 3_240_000,
  con_lai: 3_240_000,
});
const phieu = [
  { don_hang_id: 'A', loai: 'thu', ngay_tt: '2026-01-31', so_tien: 400_000 },
  { don_hang_id: 'A', loai: 'thu', ngay_tt: '2026-02-01', so_tien: 600_000 },
  { don_hang_id: 'B', loai: 'thu', ngay_tt: '2026-02-01', so_tien: 500_000 },
  { don_hang_id: 'B', loai: 'chi', ngay_tt: '2026-02-02', so_tien: 500_000 },
];
const dau = (tu: string, den: string, don_trong_ky: DonBanHang[]) => ({
  tu,
  den,
  hom_nay: '2026-02-10',
  co_gia_nhap: true,
  don_trong_ky,
  phieu_trong_ky: phieu,
  dong_trong_ky: [],
  don_con_no: [C],
  don_mo: [],
  dich_vu_het_han: [],
});

describe('tong_hop_ban_hang: ranh giới hai kỳ', () => {
  it('tháng 1: doanh thu chỉ đơn A, đã thu 400.000', () => {
    const k = tong_hop_ban_hang(dau('2026-01-01', '2026-01-31', [A]));
    expect(k).toMatchObject({ don_moi: 1, don_huy: 0, doanh_thu: 1_000_000, da_thu: 400_000 });
  });
  it('tháng 2: đơn hủy không có doanh thu; thu hai lần tách đúng kỳ; hoàn trừ ra', () => {
    const k = tong_hop_ban_hang(dau('2026-02-01', '2026-02-28', [B, C]));
    expect(k).toMatchObject({
      don_moi: 1,
      don_huy: 1,
      doanh_thu: 3_000_000,
      da_thu: 600_000 + 500_000 - 500_000,
      da_hoan: 500_000,
      con_phai_thu: 3_240_000,
    });
  });
  it('thiếu GIA_NHAP: không có giá vốn, lợi nhuận', () => {
    const k = tong_hop_ban_hang({ ...dau('2026-02-01', '2026-02-28', [C]), co_gia_nhap: false });
    expect(k.gia_von).toBeNull();
    expect(k.loi_nhuan).toBeNull();
  });
  it('khách nợ lớn, giao trễ, dịch vụ sắp hết hạn', () => {
    const k = tong_hop_ban_hang({
      ...dau('2026-02-01', '2026-02-28', [C]),
      don_mo: [don('C', { ngay_giao: '2026-02-05' })],
      dich_vu_het_han: [
        {
          don_hang_id: 'A',
          ma_don: 'A',
          khach_hang_id: 'k1',
          ten_khach: 'K',
          ten_dv: 'CKS',
          ngay_het_han: '2026-02-20',
        },
        {
          don_hang_id: 'A',
          ma_don: 'A',
          khach_hang_id: 'k1',
          ten_khach: 'K',
          ten_dv: 'X',
          ngay_het_han: '2026-09-01',
        },
      ],
    });
    expect(k.khach_no_lon).toEqual([
      { khach_hang_id: 'k1', ten: 'Khách 1', con_lai: 3_240_000, so_don: 1 },
    ]);
    expect(k.don_giao_tre[0]).toMatchObject({ code: 'C', so_ngay_tre: 5 });
    expect(k.dich_vu_sap_het_han.map((x) => x.ten_dv)).toEqual(['CKS']);
  });
});
