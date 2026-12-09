import { describe, expect, it } from 'vitest';
import {
  chia_lam_tron,
  doc_phan_tram,
  doc_tien,
  lam_tron_dong,
  tien_theo_phan_tram,
  ty_le_vat,
} from './tien.js';

describe('lam_tron_dong', () => {
  it('nửa đồng lên, số âm theo Math.round, không trả -0', () => {
    expect(lam_tron_dong(0.5)).toBe(1);
    expect(lam_tron_dong(-0.5)).toBe(0);
    expect(Object.is(lam_tron_dong(-0.5), -0)).toBe(false);
    expect(lam_tron_dong(-1.5)).toBe(-1);
    expect(lam_tron_dong('1234.6')).toBe(1235);
  });

  it('giá trị không đọc được → 0', () => {
    expect(lam_tron_dong('abc')).toBe(0);
    expect(lam_tron_dong(null)).toBe(0);
    expect(lam_tron_dong(undefined)).toBe(0);
    expect(lam_tron_dong(Number.POSITIVE_INFINITY)).toBe(0);
  });
});

describe('chia_lam_tron', () => {
  it('bằng Math.round(tu/mau) nhưng chỉ dùng số nguyên', () => {
    for (const [tu, mau] of [
      [1, 2],
      [-1, 2],
      [-3, 2],
      [250_000, 3],
      [7, 3],
      [0, 5],
    ] as const) {
      // `|| 0` vì Math.round(-0.5) là -0, còn chia_lam_tron trả +0.
      expect(chia_lam_tron(tu, mau), `${tu}/${mau}`).toBe(Math.round(tu / mau) || 0);
    }
  });

  it('từ chối số không nguyên hoặc mẫu ≤ 0', () => {
    expect(() => chia_lam_tron(1.5, 2)).toThrow(RangeError);
    expect(() => chia_lam_tron(3, 0)).toThrow(RangeError);
    expect(() => chia_lam_tron(3, -2)).toThrow(RangeError);
    expect(() => chia_lam_tron(3, 1.5)).toThrow(RangeError);
  });
});

describe('tien_theo_phan_tram', () => {
  it('khớp phép tính dấu phẩy động của hệ cũ', () => {
    expect(tien_theo_phan_tram(12_345, 1000)).toBe(1235);
    expect(tien_theo_phan_tram(1_234_567, 550)).toBe(67_901);
    expect(tien_theo_phan_tram(1_000_000, 110)).toBe(11_000);
  });

  it('0 và số âm', () => {
    expect(tien_theo_phan_tram(0, 1000)).toBe(0);
    expect(tien_theo_phan_tram(12_345, 0)).toBe(0);
    expect(tien_theo_phan_tram(-12_345, 1000)).toBe(-1235);
  });

  it('từ chối tiền hoặc phần trăm không nguyên', () => {
    expect(() => tien_theo_phan_tram(1.5, 1000)).toThrow(RangeError);
    expect(() => tien_theo_phan_tram(100, 10.5)).toThrow(RangeError);
  });
});

describe('doc_phan_tram', () => {
  it('nhận số, chuỗi có và không có %', () => {
    expect(doc_phan_tram(5)).toBe(500);
    expect(doc_phan_tram('5')).toBe(500);
    expect(doc_phan_tram('5%')).toBe(500);
    expect(doc_phan_tram('5,5%')).toBe(550);
    expect(doc_phan_tram('5.5')).toBe(550);
    expect(doc_phan_tram('1,1')).toBe(110);
    expect(doc_phan_tram(0)).toBe(0);
  });

  it('trống → null, rác → null', () => {
    expect(doc_phan_tram('')).toBeNull();
    expect(doc_phan_tram(null)).toBeNull();
    expect(doc_phan_tram(undefined)).toBeNull();
    expect(doc_phan_tram('rác')).toBeNull();
    expect(doc_phan_tram('5%%')).toBeNull();
    expect(doc_phan_tram(Number.NaN)).toBeNull();
  });
});

describe('ty_le_vat', () => {
  it('mã enum VAT → tỷ lệ × 100', () => {
    expect(ty_le_vat('vat_0')).toBe(0);
    expect(ty_le_vat('vat_5')).toBe(500);
    expect(ty_le_vat('vat_8')).toBe(800);
    expect(ty_le_vat('vat_10')).toBe(1000);
  });

  it('không chịu thuế và không khai → 0', () => {
    expect(ty_le_vat('kct')).toBe(0);
    expect(ty_le_vat('kkknt')).toBe(0);
    expect(ty_le_vat(null)).toBe(0);
    expect(ty_le_vat(undefined)).toBe(0);
    expect(ty_le_vat('rác')).toBe(0);
  });
});

describe('doc_tien', () => {
  it('số và chuỗi có dấu phân cách nghìn', () => {
    expect(doc_tien(1234.6)).toBe(1235);
    expect(doc_tien('1.234.000')).toBe(1_234_000);
    expect(doc_tien('1,234,000')).toBe(1_234_000);
    expect(doc_tien('12 000 đ')).toBe(12_000);
    expect(doc_tien('1,5')).toBe(2);
    expect(doc_tien('-1.000.000')).toBe(-1_000_000);
  });

  it('trống → 0, rác → null', () => {
    expect(doc_tien('')).toBe(0);
    expect(doc_tien(null)).toBe(0);
    expect(doc_tien('abc')).toBeNull();
    expect(doc_tien(Number.NaN)).toBeNull();
  });
});
