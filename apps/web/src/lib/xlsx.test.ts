import ExcelJS from 'exceljs';
import { describe, expect, it } from 'vitest';
import { crc32, taoXlsx, tenCot, tenSheetHopLe, thoatXml } from './xlsx';

async function doc(b: Uint8Array) {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(Buffer.from(b) as never);
  return wb;
}

describe('xlsx', () => {
  it('crc32 khớp giá trị chuẩn', () => {
    expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926);
  });

  it('tên cột kiểu Excel', () => {
    expect([0, 25, 26, 27, 701, 702].map(tenCot)).toEqual(['A', 'Z', 'AA', 'AB', 'ZZ', 'AAA']);
  });

  it('tên sheet hợp lệ và không trùng', () => {
    const ds: string[] = [];
    expect(tenSheetHopLe('Ma trận [tháng]: 12/2026?', ds)).toBe('Ma trận  tháng   12 2026');
    expect(tenSheetHopLe('', ds)).toBe('Sheet');
    expect(tenSheetHopLe('abc', ['ABC'])).toBe('abc (2)');
    expect(tenSheetHopLe('x'.repeat(40), [])).toHaveLength(31);
  });

  it('thoát XML và bỏ ký tự điều khiển', () => {
    expect(thoatXml('a&b<c>"d"\u0001e')).toBe('a&amp;b&lt;c&gt;&quot;d&quot;e');
  });

  it('đọc lại bằng exceljs: nhiều sheet, số là số, chuỗi giữ nguyên', async () => {
    const b = taoXlsx([
      {
        ten: 'Công nợ',
        hang: [
          [{ v: 'Mã', dam: true }, { v: 'Còn lại', dam: true }, 'MST'],
          ['CN-001', { v: 1234567, tien: true }, '0101234567'],
          ['=SUM(A1:A2)', 5, '+84 912 345 678'],
          ['Tiếng Việt có dấu & <ký tự>', null, '@x'],
          [
            { v: 'Tổng', dam: true },
            { v: 1234572, dam: true, tien: true },
          ],
        ],
        coDinhHang: 1,
        coDinhCot: 1,
      },
      { ten: 'Tổng hợp', hang: [['Số dòng', 3]] },
    ]);
    const wb = await doc(b);
    expect(wb.worksheets.map((s) => s.name)).toEqual(['Công nợ', 'Tổng hợp']);
    const s = wb.getWorksheet('Công nợ')!;
    expect(s.getCell('A1').value).toBe('Mã');
    expect(s.getCell('A1').font?.bold).toBe(true);
    expect(s.getCell('B2').value).toBe(1234567);
    expect(s.getCell('B2').numFmt).toBe('#,##0');
    expect(s.getCell('C2').value).toBe('0101234567');
    // Chuỗi bắt đầu bằng = + @ vẫn là chữ, không phải công thức.
    expect(s.getCell('A3').value).toBe('=SUM(A1:A2)');
    expect(s.getCell('A3').type).toBe(ExcelJS.ValueType.String);
    expect(s.getCell('C3').value).toBe('+84 912 345 678');
    expect(s.getCell('A4').value).toBe('Tiếng Việt có dấu & <ký tự>');
    expect(s.getCell('B4').value).toBeNull();
    expect(s.getCell('B5').value).toBe(1234572);
    expect(s.views[0]).toMatchObject({ state: 'frozen', xSplit: 1, ySplit: 1 });
    expect(wb.getWorksheet('Tổng hợp')!.getCell('B1').value).toBe(3);
  });

  it('bảng rỗng vẫn mở được', async () => {
    const wb = await doc(taoXlsx([{ ten: 'Rỗng', hang: [] }]));
    expect(wb.worksheets).toHaveLength(1);
  });
});
