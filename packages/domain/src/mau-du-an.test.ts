import { describe, expect, it } from 'vitest';
import { kiem_sau_buoc, tach_sau_buoc } from './mau-du-an.js';

const b = (thu_tu: number, sau_buoc: string | null = null) => ({ thu_tu, sau_buoc });

describe('kiem_sau_buoc', () => {
  it('tách số, bỏ khoảng trắng', () => {
    expect(tach_sau_buoc('2, 3;4')).toEqual([2, 3, 4]);
    expect(tach_sau_buoc(null)).toEqual([]);
  });
  it('hợp lệ: trống, tham chiếu bước có thật, tự tham chiếu bị bỏ qua như hệ cũ', () => {
    expect(() => kiem_sau_buoc(b(3, '1,2'), [b(1), b(2, '1')])).not.toThrow();
    expect(() => kiem_sau_buoc(b(1), [])).not.toThrow();
    expect(() => kiem_sau_buoc(b(2, '2'), [b(1)])).not.toThrow();
  });
  it('từ chối bước lạ, số sai', () => {
    expect(() => kiem_sau_buoc(b(2, '9'), [b(1)])).toThrow(/Không có bước/);
    expect(() => kiem_sau_buoc(b(2, 'a'), [b(1)])).toThrow(/số thứ tự/);
    expect(() => kiem_sau_buoc(b(2, '0'), [b(1)])).toThrow();
  });
  it('từ chối vòng', () => {
    expect(() => kiem_sau_buoc(b(1, '2'), [b(2, '1')])).toThrow(/vòng/);
    expect(() => kiem_sau_buoc(b(1, '3'), [b(2, '1'), b(3, '2')])).toThrow(/vòng/);
  });
});
