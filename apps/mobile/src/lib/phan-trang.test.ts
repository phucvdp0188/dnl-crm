import { describe, expect, it } from 'vitest';
import { hanhDongThuLai, nenTuTaiThem } from './phan-trang';

describe('phân trang', () => {
  it('lỗi trang kế: thử lại trang kế, không tự tải tiếp', () => {
    const q = { isError: true, isFetchNextPageError: true, hasNextPage: true };
    expect(hanhDongThuLai(q)).toBe('trang_ke');
    expect(nenTuTaiThem(q)).toBe(false);
  });
  it('lỗi làm mới: nạp lại từ đầu', () => {
    expect(hanhDongThuLai({ isError: true, hasNextPage: true })).toBe('lam_moi');
  });
  it('tự tải khi còn trang và không bận', () => {
    expect(nenTuTaiThem({ isError: false, hasNextPage: true })).toBe(true);
    expect(nenTuTaiThem({ isError: false, hasNextPage: true, isFetchingNextPage: true })).toBe(
      false,
    );
    expect(nenTuTaiThem({ isError: false, hasNextPage: false })).toBe(false);
  });
});
