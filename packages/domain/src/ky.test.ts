import { describe, expect, it } from 'vitest';
import { ky_cua_ngay, la_ky, la_ky_viec, ngay_dau_ky_viec } from './ky.js';

describe('la_ky', () => {
  it.each(['2026-01', '2026-12'])('nhận %s', (ky) => {
    expect(la_ky(ky)).toBe(true);
  });

  it.each(['2026-13', '2026-00', '2026-1', '26-01', ''])('từ chối "%s"', (ky) => {
    expect(la_ky(ky)).toBe(false);
  });
});

describe('ky_cua_ngay', () => {
  it('cắt kỳ từ ngày', () => {
    expect(ky_cua_ngay('2026-11-27')).toBe('2026-11');
  });

  it('báo lỗi khi sai định dạng', () => {
    expect(() => ky_cua_ngay('27/11/2026')).toThrow(RangeError);
  });
});

describe('kỳ việc sự vụ', () => {
  it('nhận tháng, quý, năm, ngày; từ chối ngày không có thật', () => {
    for (const ky of ['2026-05', '2026-Q2', '2026', '2024-02-29'])
      expect(la_ky_viec(ky)).toBe(true);
    for (const ky of ['2026-02-29', '2026-13', 'Q2', '']) expect(la_ky_viec(ky)).toBe(false);
  });
  it('ngày đầu kỳ', () => {
    expect(ngay_dau_ky_viec('2026-05-20')).toBe('2026-05-20');
    expect(ngay_dau_ky_viec('2026-Q2')).toBe('2026-04-01');
    expect(ngay_dau_ky_viec('lần 1')).toBe('');
  });
});
