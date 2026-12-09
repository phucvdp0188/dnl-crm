import { describe, expect, it } from 'vitest';
import { cauMatHetPhien, taoCanhBao } from './canh-bao';

describe('cảnh báo mất dữ liệu chưa gửi', () => {
  it('thêm, không trùng, báo người nghe, xóa hết', () => {
    const c = taoCanhBao();
    let n = 0;
    c.theoDoi(() => n++);
    c.them('a');
    c.them('a');
    c.them('b');
    expect(c.doc()).toEqual(['a', 'b']);
    expect(n).toBe(2);
    c.boTatCa();
    expect(c.doc()).toEqual([]);
    expect(n).toBe(3);
  });
  it('câu hết phiên nêu số lượng', () => {
    expect(cauMatHetPhien(3)).toContain('3 thay đổi');
  });
});
