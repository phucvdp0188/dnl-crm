import { describe, expect, it } from 'vitest';
import { ky_cua_ngay, la_ky } from './ky.js';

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
