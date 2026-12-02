import { describe, expect, it } from 'vitest';
import { hoacGach, ngay, nhan, thoiDiem, tien } from './dinh-dang';

describe('định dạng', () => {
  it('tiền VND có dấu chấm ngăn nghìn', () => {
    expect(tien(0)).toBe('0 ₫');
    expect(tien(1234567)).toBe('1.234.567 ₫');
    expect(tien(-5000)).toBe('-5.000 ₫');
    expect(tien(null)).toBe('—');
    expect(tien(undefined)).toBe('—');
  });
  it('ngày yyyy-MM-dd sang dd/MM/yyyy', () => {
    expect(ngay('2026-12-02')).toBe('02/12/2026');
    expect(ngay('2026-12-02T10:00:00Z')).toBe('02/12/2026');
    expect(ngay('khác')).toBe('khác');
    expect(ngay(null)).toBe('—');
  });
  it('thời điểm ISO sang giờ Việt Nam (UTC+7), qua nửa đêm đổi ngày', () => {
    expect(thoiDiem('2026-12-02T03:05:00Z')).toBe('02/12/2026 10:05');
    expect(thoiDiem('2026-12-31T20:30:00Z')).toBe('01/01/2027 03:30');
    expect(thoiDiem('không phải ngày')).toBe('không phải ngày');
    expect(thoiDiem(undefined)).toBe('—');
  });
  it('nhãn enum lấy từ @dnl/domain, mã lạ giữ nguyên, rỗng là gạch', () => {
    expect(nhan('TT_CV', 'dang_lam')).toBe('Đang làm');
    expect(nhan('TT_CV', 'ma_la')).toBe('ma_la');
    expect(nhan('TT_CV', null)).toBe('—');
  });
  it('hoacGach', () => {
    expect(hoacGach('  ')).toBe('—');
    expect(hoacGach('a')).toBe('a');
  });
});
