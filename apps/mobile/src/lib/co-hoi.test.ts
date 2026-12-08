import { describe, expect, it } from 'vitest';
import { gopTrangCoHoi, nhomTheoGiaiDoan } from './co-hoi';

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

describe('gopTrangCoHoi', () => {
  const trang = (ids: string[], next: string | null, tong = 5) => ({
    rows: ids.map((id) => ch(id, 'moi')),
    tong: { moi: { so: tong, gia_tri: 10 } },
    giai_doan: ['moi'],
    total: tong,
    next_cursor: next,
  });
  it('nối các trang theo thứ tự, tổng lấy ở trang đầu', () => {
    const r = gopTrangCoHoi([trang(['a', 'b'], 'x', 5), trang(['c'], null, 6)]);
    expect(r.rows.map((x) => x.id)).toEqual(['a', 'b', 'c']);
    expect(r.tong.moi?.so).toBe(5);
    expect(r.total).toBe(5);
  });
  it('bỏ dòng trùng giữa hai trang (cursor offset lệch)', () => {
    const r = gopTrangCoHoi([trang(['a', 'b'], 'x'), trang(['b', 'c'], null)]);
    expect(r.rows.map((x) => x.id)).toEqual(['a', 'b', 'c']);
  });
  it('chưa có dữ liệu thì rỗng', () => {
    expect(gopTrangCoHoi(undefined)).toEqual({ rows: [], giai_doan: [], tong: {}, total: 0 });
  });
});
