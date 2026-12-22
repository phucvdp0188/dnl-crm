import { describe, expect, it } from 'vitest';
import { chenhLech, chuChenhLech, locKy, tyLeThu } from './quy-tac';

describe('tổng quan bán hàng', () => {
  it('chênh lệch so với kỳ trước', () => {
    expect(chenhLech(150, 100)).toBe(50);
    expect(chenhLech(50, 100)).toBe(-50);
    expect(chenhLech(10, 0)).toBeNull();
    expect(chenhLech(10, null)).toBeNull();
    expect(chuChenhLech(150, 100)).toBe('Tăng 50% so với kỳ trước');
    expect(chuChenhLech(50, 100)).toBe('Giảm 50% so với kỳ trước');
    expect(chuChenhLech(100, 100)).toBe('Bằng kỳ trước');
    expect(chuChenhLech(1, 0)).toBe('Không có kỳ trước để so');
  });
  it('tỷ lệ thu', () => {
    expect(tyLeThu(50, 200)).toBe(25);
    expect(tyLeThu(5, 0)).toBeNull();
  });
  it('lọc kỳ tùy chọn cần đủ hai ngày đúng thứ tự', () => {
    expect(locKy('m0', '', '')).toEqual({ ky: 'm0' });
    expect(locKy('tuy', '2026-12-01', '')).toBeNull();
    expect(locKy('tuy', '2026-12-10', '2026-12-01')).toBeNull();
    expect(locKy('tuy', '2026-12-01', '2026-12-31')).toEqual({
      ky: 'tuy',
      tu: '2026-12-01',
      den: '2026-12-31',
    });
  });
});
