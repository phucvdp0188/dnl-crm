import { describe, expect, it } from 'vitest';
import { khong_dau } from '../../components/tim-nhanh-loc';
import { cac_thang_gan_nhat, phan_tram, tien_gon } from './quy-tac';

describe('cac_thang_gan_nhat', () => {
  it('lùi qua đầu năm', () => {
    expect(cac_thang_gan_nhat('2027-02-15', 4)).toEqual([
      '2026-11',
      '2026-12',
      '2027-01',
      '2027-02',
    ]);
  });
});

describe('tien_gon', () => {
  it('rút gọn theo triệu và tỷ', () => {
    expect(tien_gon(223_700_000)).toBe('223,7 tr');
    expect(tien_gon(1_200_000_000)).toBe('1,2 tỷ');
    expect(tien_gon(0)).toBe('0 ₫');
  });
});

describe('phan_tram', () => {
  it('chặn trong 0–100 và không chia cho 0', () => {
    expect(phan_tram(5, 0)).toBe(0);
    expect(phan_tram(15, 10)).toBe(100);
  });
});

describe('khong_dau', () => {
  it('bỏ dấu để tìm màn hình', () => {
    expect(khong_dau('Công nợ')).toBe('cong no');
    expect(khong_dau('Đơn hàng')).toBe('don hang');
  });
});
