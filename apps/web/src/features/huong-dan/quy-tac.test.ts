import { describe, expect, it } from 'vitest';
import { maBaiCuaTrang, tachNoiDung } from './quy-tac';

const chu = (s: string) => [{ kieu: 'thuong', chu: s }];

describe('nội dung hướng dẫn', () => {
  it('đoạn, tiêu đề, gạch đầu dòng, bước; dòng trống ngắt danh sách', () => {
    expect(tachNoiDung('Mở đầu\n## Mục\n- a\n- b\n\n- c\n1. một\n2. hai')).toEqual([
      { loai: 'doan', manh: chu('Mở đầu') },
      { loai: 'tieu_de', manh: chu('Mục') },
      { loai: 'gach', dong: [chu('a'), chu('b')] },
      { loai: 'gach', dong: [chu('c')] },
      { loai: 'buoc', dong: [chu('một'), chu('hai')] },
    ]);
  });

  it('đậm và nút; HTML và dấu lẻ giữ nguyên là chữ', () => {
    expect(tachNoiDung('Bấm `Lưu` **ngay**')).toEqual([
      {
        loai: 'doan',
        manh: [
          { kieu: 'thuong', chu: 'Bấm ' },
          { kieu: 'nut', chu: 'Lưu' },
          { kieu: 'thuong', chu: ' ' },
          { kieu: 'dam', chu: 'ngay' },
        ],
      },
    ]);
    expect(tachNoiDung('<img src=x> ** `')).toEqual([
      { loai: 'doan', manh: chu('<img src=x> ** `') },
    ]);
  });
});

describe('chọn bài cho nút ?', () => {
  const nhom = { '/receivables': ['/receivables', '/dunning'] };

  it('trang chủ, trang chi tiết, trang con của nhóm', () => {
    expect(maBaiCuaTrang('/', nhom)).toEqual(['dashboard']);
    expect(maBaiCuaTrang('/customers', nhom)).toEqual(['customers']);
    expect(maBaiCuaTrang('/customers/abc', nhom)).toEqual(['customer', 'customers']);
    expect(maBaiCuaTrang('/contracts/abc', nhom)).toEqual(['contracts']);
    expect(maBaiCuaTrang('/dunning', nhom)).toEqual(['dunning', 'receivables']);
    expect(maBaiCuaTrang('/receivables/abc', nhom)).toEqual(['receivables']);
    expect(maBaiCuaTrang('/settings/email', nhom)).toEqual(['settings']);
  });
});
