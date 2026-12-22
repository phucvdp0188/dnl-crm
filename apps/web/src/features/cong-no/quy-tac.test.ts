import { describe, expect, it } from 'vitest';
import {
  bacMoi,
  demBacRiengKhach,
  kyHopLe,
  locKhungBac,
  maDichVuBac,
  bacThanhBody,
  hoaDonKhongPhatSinh,
  hoaDonThanhBody,
  thangTruoc,
  tienThu,
  tomTatTinhLai,
  tongConLai,
  traThua,
  khachConNo,
} from './quy-tac';
import type { S } from '../../lib/kieu';

describe('thangTruoc', () => {
  it('lùi một tháng, tháng 1 về tháng 12 năm trước', () => {
    expect(thangTruoc('2026-12-09')).toBe('2026-11');
    expect(thangTruoc('2027-01-31')).toBe('2026-12');
    expect(thangTruoc('2026-03-01')).toBe('2026-02');
  });
});

describe('tienThu', () => {
  it('trống = thu hết, số hợp lệ, sai = null', () => {
    expect(tienThu('')).toBeUndefined();
    expect(tienThu('1.500.000')).toBe(1500000);
    expect(tienThu('0')).toBeNull();
    expect(tienThu('-5')).toBeNull();
    expect(tienThu('12.5')).toBeNull();
  });
});

describe('tongConLai, traThua', () => {
  it('chỉ cộng dòng được chọn và bỏ phần âm', () => {
    const rows = [
      { id: 'a', con_lai: 100 },
      { id: 'b', con_lai: -40 },
      { id: 'c', con_lai: 7 },
    ];
    expect(tongConLai(rows, new Set(['a', 'b']))).toBe(100);
    expect(traThua(rows[1]!)).toBe(true);
    expect(traThua(rows[0]!)).toBe(false);
  });
});

describe('tomTatTinhLai', () => {
  const tien = (tong: number) => ({ tong_tien: tong }) as S['ReceivableAmounts'];
  it('null khi không có số (không có CN_XEM)', () => {
    expect(tomTatTinhLai(null)).toBeNull();
  });
  it('cộng chênh lệch các dòng đổi', () => {
    const r = {
      so_dong_doi: 1,
      dong: [
        { thay_doi: true, cu: tien(100), moi: tien(150) },
        { thay_doi: false, cu: tien(10), moi: tien(10) },
      ],
    } as S['RecalculateResult'];
    expect(tomTatTinhLai(r)).toEqual({ so_dong_doi: 1, chenh_tong_tien: 50 });
  });
});

describe('bacThanhBody', () => {
  const dong = (tu: string, den: string, phi: string) => ({
    ...bacMoi(tu),
    den_so_hd: den,
    muc_phi: phi,
  });
  it('hợp lệ', () => {
    const k = bacThanhBody([dong('0', '10', '500.000'), dong('11', '', '800000')]);
    expect(k.loi).toEqual([]);
    expect(k.bac[1]).toMatchObject({ tu_so_hd: 11, den_so_hd: null, muc_phi: 800000 });
  });
  it('báo lỗi đến < từ, thiếu phí, rỗng, mỗi thêm thiếu phí thêm', () => {
    expect(bacThanhBody([dong('5', '2', '1')]).loi.join()).toContain('"Đến" không được nhỏ hơn');
    expect(bacThanhBody([dong('0', '', '')]).loi.join()).toContain('mức phí');
    expect(bacThanhBody([]).loi).toEqual(['Cần ít nhất một bậc.']);
    const b = { ...dong('0', '', '1'), moi_them_hd: '10' };
    expect(bacThanhBody([b]).loi.join()).toContain('cùng có hoặc cùng để trống');
  });
});

describe('hoaDonThanhBody', () => {
  it('không phát sinh: 0 hóa đơn, tiền trống', () => {
    const k = hoaDonThanhBody(hoaDonKhongPhatSinh());
    expect(k.loi).toEqual([]);
    expect(k.body).toMatchObject({
      khong_phat_sinh: true,
      tong_tien_dau_ra: null,
      so_hd_dau_ra: 0,
    });
  });
  it('ô trống của tiền = null, số hóa đơn sai bị báo', () => {
    const v = { ...hoaDonKhongPhatSinh(), tong_tien_dau_ra: '', so_hd_dau_vao: '-1' };
    const k = hoaDonThanhBody(v);
    expect(k.body.tong_tien_dau_ra).toBeNull();
    expect(k.loi).toHaveLength(1);
  });
});

describe('kyHopLe', () => {
  it('nhận YYYY, YYYY-MM, YYYY-Qn; từ chối còn lại', () => {
    for (const k of ['2026', '2026-11', '2026-Q4', ' 2026-01 ']) expect(kyHopLe(k)).toBe(true);
    for (const k of ['', '26-11', '2026-13', '2026-Q5', '2026-1', 'abc'])
      expect(kyHopLe(k)).toBe(false);
  });
});

describe('khung bậc thang', () => {
  const b = (ma_dv: string, khach: string | null, lv: string | null, tu: number) =>
    ({ ma_dv, khach_hang_id: khach, linh_vuc: lv, tu_so_hd: tu }) as S['FeeTier'];
  const rows = [
    b('KT01', null, null, 0),
    b('KT01', null, null, 11),
    b('KT01', null, 'thuong_mai', 0),
    b('KT01', 'k1', null, 0),
    b('KT02', null, null, 0),
  ];
  it('lọc đúng một khung, không gộp khung theo lĩnh vực hay theo khách', () => {
    expect(locKhungBac(rows, 'KT01', null).map((r) => r.tu_so_hd)).toEqual([0, 11]);
    expect(locKhungBac(rows, 'KT01', 'thuong_mai')).toHaveLength(1);
    expect(locKhungBac(rows, 'KT01', 'san_xuat')).toHaveLength(0);
  });
  it('mã dịch vụ gộp danh mục để tạo khung đầu tiên; đếm bậc riêng khách', () => {
    expect(maDichVuBac(rows, ['KT03', 'KT01'])).toEqual(['KT01', 'KT02', 'KT03']);
    expect(demBacRiengKhach(rows, 'KT01')).toBe(1);
  });
});

describe('khách còn nợ', () => {
  it('gom theo khách, bỏ lưu trữ và hết nợ, nợ nhiều trước', () => {
    const d = (khach_hang_id: string, con_lai: number, luu_tru = false) => ({
      khach_hang_id,
      ten_khach_hang: `K${khach_hang_id}`,
      ma_khach_hang: null,
      con_lai,
      luu_tru,
    });
    expect(khachConNo([d('1', 10), d('2', 50), d('1', 5), d('3', 9, true), d('4', 0)])).toEqual([
      { id: '2', ten: 'K2', con_lai: 50 },
      { id: '1', ten: 'K1', con_lai: 15 },
    ]);
  });
});
