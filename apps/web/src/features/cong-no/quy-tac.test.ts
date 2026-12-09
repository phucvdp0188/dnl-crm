import { describe, expect, it } from 'vitest';
import {
  bacMoi,
  bacThanhBody,
  hoaDonKhongPhatSinh,
  hoaDonThanhBody,
  thangTruoc,
  tienThu,
  tomTatTinhLai,
  tongConLai,
  traThua,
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
