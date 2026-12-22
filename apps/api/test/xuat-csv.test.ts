import { describe, expect, it } from 'vitest';
import { dungCsv, oCsv } from '../src/sales/xuat.service.js';

describe('CSV xuất', () => {
  it('chống chèn công thức và escape dấu phẩy, nháy, xuống dòng', () => {
    expect(oCsv('=SUM(A1)')).toBe("'=SUM(A1)");
    expect(oCsv('+84')).toBe("'+84");
    expect(oCsv('-1')).toBe("'-1");
    expect(oCsv('@x')).toBe("'@x");
    expect(oCsv('a,b')).toBe('"a,b"');
    expect(oCsv('nói "hay"')).toBe('"nói ""hay"""');
    expect(oCsv('dòng 1\ndòng 2')).toBe('"dòng 1\ndòng 2"');
    expect(oCsv(null)).toBe('');
    // Số âm là số, không bị coi là công thức.
    expect(oCsv(-5)).toBe('-5');
  });
  it('có BOM và dòng kết thúc CRLF', () => {
    expect(dungCsv(['a', 'b'], [[1, 'x']])).toBe('\uFEFFa,b\r\n1,x\r\n');
  });
});
