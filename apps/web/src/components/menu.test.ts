import { describe, expect, it } from 'vitest';
import { MENU, gomTheoNhom, menuTheoQuyen, moTa, trangDauNhom } from './menu';

describe('gomTheoNhom', () => {
  it('giữ thứ tự nhóm và đủ mọi mục', () => {
    const nhom = gomTheoNhom(MENU);
    expect(nhom.map((n) => n.ten)).toEqual(['', 'Bán hàng', 'Triển khai', 'Tài chính', 'Hệ thống']);
    expect(nhom.flatMap((n) => n.muc)).toHaveLength(MENU.length);
  });

  it('bỏ nhóm không còn mục nào theo quyền', () => {
    const nhom = gomTheoNhom(menuTheoQuyen(['CO_HOI']));
    expect(nhom.map((n) => n.ten)).toEqual(['', 'Bán hàng', 'Triển khai', 'Hệ thống']);
    expect(nhom.find((n) => n.ten === 'Bán hàng')?.muc.map((m) => m.href)).toEqual([
      '/leads',
      '/contacts',
    ]);
  });

  it('trang đầu của nhóm là mục đầu được phép', () => {
    const nhom = gomTheoNhom(menuTheoQuyen(['CN_XEM']));
    expect(trangDauNhom(nhom, 'Tài chính')).toBe('/receivables');
    expect(trangDauNhom(nhom, 'Nhóm không có')).toBe('/');
  });
});

describe('moTa', () => {
  it('mọi mục menu đều có mô tả', () => {
    expect(MENU.filter((m) => !moTa(m.href)).map((m) => m.href)).toEqual([]);
  });
});
