import { describe, expect, it } from 'vitest';
import { chay, LENH } from './cli.js';

describe('chay', () => {
  it('in cách dùng khi thiếu lệnh', () => {
    expect(chay([])).toMatchObject({ ma_thoat: 1 });
  });

  it('từ chối lệnh lạ', () => {
    expect(chay(['xoa-het']).thong_bao).toContain('Lệnh không hợp lệ');
  });

  it.each(LENH)('%s không giả vờ thành công khi chưa cài đặt', (lenh) => {
    expect(chay([lenh]).ma_thoat).not.toBe(0);
  });
});
