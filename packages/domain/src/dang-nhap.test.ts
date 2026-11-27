import { describe, expect, it } from 'vitest';
import { thoi_gian_khoa } from './dang-nhap.js';

/** Golden từ `Auth.js:auth_lockWait_`: fails < 5 ? 0 : min(900, 60 * 2^(fails-5)). */
const MONG_DOI: [number, number][] = [
  [0, 0],
  [1, 0],
  [4, 0],
  [5, 60],
  [6, 120],
  [7, 240],
  [8, 480],
  [9, 900],
  [10, 900],
  [12, 900],
  [100, 900],
];

describe('thoi_gian_khoa', () => {
  it.each(MONG_DOI)('sai %i lần → chờ %i giây', (n, giay) => {
    expect(thoi_gian_khoa(n)).toBe(giay);
  });

  it('ngưỡng riêng cho IP', () => {
    expect(thoi_gian_khoa(19, 20)).toBe(0);
    expect(thoi_gian_khoa(20, 20)).toBe(60);
    expect(thoi_gian_khoa(21, 20)).toBe(120);
  });

  it('giá trị không hợp lệ thì không khóa', () => {
    expect(thoi_gian_khoa(Number.NaN)).toBe(0);
    expect(thoi_gian_khoa(-1)).toBe(0);
  });
});
