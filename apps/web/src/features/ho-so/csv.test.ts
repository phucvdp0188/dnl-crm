import { describe, expect, it } from 'vitest';
import { bangThanhBanGhi, docCsv, taoCsv } from './csv';

describe('docCsv', () => {
  it('đọc dấu phẩy, ngoặc kép, xuống dòng trong ô và BOM', () => {
    expect(docCsv('\uFEFFa,b\r\n"x, y","dòng 1\nlà ""z"""\n')).toEqual([
      ['a', 'b'],
      ['x, y', 'dòng 1\nlà "z"'],
    ]);
  });
  it('nhận dấu chấm phẩy của Excel Việt Nam', () => {
    expect(docCsv('a;b\n1;2')).toEqual([
      ['a', 'b'],
      ['1', '2'],
    ]);
  });
  it('bỏ dòng trống, giữ số 0 đầu', () => {
    expect(docCsv('mst\n\n0101234567\n')).toEqual([['mst'], ['0101234567']]);
  });
});

describe('bangThanhBanGhi', () => {
  it('tên cột thường hóa, ô thiếu thành rỗng', () => {
    const { cot, dong } = bangThanhBanGhi([[' Ma_Khach ', 'KY'], ['KH1']]);
    expect(cot).toEqual(['ma_khach', 'ky']);
    expect(dong).toEqual([{ ma_khach: 'KH1', ky: '' }]);
  });
});

describe('taoCsv', () => {
  it('thêm BOM, đặt ngoặc khi cần và chặn công thức', () => {
    expect(taoCsv([['a,b', '=1+1', 'c']])).toBe('\uFEFF"a,b",\'=1+1,c');
  });
});
