import { describe, expect, it } from 'vitest';
import { mauCongViec } from './mau';

describe('mauCongViec', () => {
  it('hoàn thành xanh, hủy hoặc quá hạn đỏ, chờ vàng', () => {
    expect(mauCongViec('hoan_thanh', true)).toBe('ok');
    expect(mauCongViec('huy')).toBe('bad');
    expect(mauCongViec('dang_lam', true)).toBe('bad');
    expect(mauCongViec('cho_duyet')).toBe('warn');
    expect(mauCongViec('dang_lam')).toBe('pri');
  });
});
