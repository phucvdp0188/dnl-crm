import { describe, expect, it } from 'vitest';
import { gui_duoc, tomTatKetQua } from './quy-tac';

describe('trao đổi', () => {
  it('chỉ gửi khi có chữ và không quá 2000 ký tự', () => {
    expect(gui_duoc('')).toBe(false);
    expect(gui_duoc('   ')).toBe(false);
    expect(gui_duoc('Chào anh')).toBe(true);
    expect(gui_duoc('a'.repeat(2000))).toBe(true);
    expect(gui_duoc('a'.repeat(2001))).toBe(false);
  });

  it('tóm tắt kết quả, nêu người có cửa sổ Zalo đóng', () => {
    expect(tomTatKetQua({ tin_zalo: 1, zns: false, email: 2, khong_gui_zalo: [] })).toBe(
      'Đã xếp hàng gửi: 1 tin Zalo, 2 email.',
    );
    expect(tomTatKetQua({ tin_zalo: 0, zns: false, email: 1, khong_gui_zalo: ['An'] })).toContain(
      'Không gửi được Zalo cho An',
    );
    expect(tomTatKetQua({ tin_zalo: 0, zns: true, email: 0, khong_gui_zalo: [] })).toContain('ZNS');
  });
});
