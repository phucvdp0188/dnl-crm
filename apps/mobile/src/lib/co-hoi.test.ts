import { describe, expect, it } from 'vitest';
import { nhomTheoGiaiDoan } from './co-hoi';

const ch = (id: string, giai_doan: string) => ({ id, giai_doan });

describe('nhomTheoGiaiDoan', () => {
  it('theo thứ tự giai đoạn, kèm tổng, bỏ giai đoạn trống', () => {
    const r = nhomTheoGiaiDoan(
      [ch('a', 'tu_van'), ch('b', 'moi'), ch('c', 'tu_van')],
      ['moi', 'tu_van', 'thang'],
      {
        moi: { so: 1, gia_tri: 100 },
        tu_van: { so: 2, gia_tri: 500 },
        thang: { so: 0, gia_tri: 0 },
      },
    );
    expect(r.map((m) => m.khoa)).toEqual(['dau-moi', 'b', 'dau-tu_van', 'a', 'c']);
    expect(r[2]).toMatchObject({ kieu: 'dau', so: 2, gia_tri: 500 });
  });
  it('thiếu tổng thì lấy số dòng', () => {
    const r = nhomTheoGiaiDoan([ch('a', 'moi')], ['moi'], {});
    expect(r[0]).toMatchObject({ so: 1, gia_tri: 0 });
  });
  it('dòng có giai đoạn lạ không được hiện', () => {
    expect(nhomTheoGiaiDoan([ch('a', 'la')], ['moi'], {})).toEqual([]);
  });
});
