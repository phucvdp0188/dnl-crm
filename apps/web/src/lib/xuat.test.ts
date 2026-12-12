import { describe, expect, it, vi } from 'vitest';
import { bangPhang, layHetTrang, TOI_DA_DONG_XUAT, XuatQuaLon } from './xuat';

const trang = (rows: number[], next: string | null) => ({ rows, next_cursor: next });

describe('layHetTrang', () => {
  it('đi hết các trang theo con trỏ, giữ thứ tự', async () => {
    const tai = vi.fn(async (c?: string) =>
      c === undefined ? trang([1, 2], 'a') : c === 'a' ? trang([3], 'b') : trang([4], null),
    );
    expect(await layHetTrang(tai)).toEqual([1, 2, 3, 4]);
    expect(tai.mock.calls.map((x) => x[0])).toEqual([undefined, 'a', 'b']);
  });

  it('quá trần thì báo, không cắt cụt', async () => {
    const tai = async (c?: string) => trang([1, 2, 3], c ? null : 'a');
    await expect(layHetTrang(tai, 5)).rejects.toBeInstanceOf(XuatQuaLon);
    expect(TOI_DA_DONG_XUAT).toBe(5000);
  });

  it('con trỏ lặp thì dừng', async () => {
    await expect(layHetTrang(async () => trang([1], 'x'), 100)).rejects.toThrow(/lặp/);
  });
});

describe('bangPhang', () => {
  it('tiêu đề đậm, dòng tổng ở cuối', () => {
    const t = bangPhang('A', ['x', 'y'], [[1, 2]], ['T', 3]);
    expect(t.hang).toHaveLength(3);
    expect(t.hang[0]).toEqual([
      { v: 'x', dam: true },
      { v: 'y', dam: true },
    ]);
    expect(t.hang[2]).toEqual(['T', 3]);
    expect(t.coDinhHang).toBe(1);
  });
});
