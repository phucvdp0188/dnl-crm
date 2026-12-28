import { describe, expect, it } from 'vitest';
import { doiChon, hanGoiY, khoanHien, tongNo, type KhoanNo } from './khoan-no-quy-tac';

const k = (id: string, p: Partial<KhoanNo> = {}): KhoanNo => ({
  loai: 'thue',
  id,
  ten: 'GTGT',
  ky: null,
  han_nop: null,
  con_no: 100,
  ...p,
});
const ds = [
  k('a'),
  k('b', { han_nop: '2026-03-20', con_no: 50 }),
  k('c', { con_no: 0 }),
  k('d', { loai: 'bao_hiem', han_nop: '2026-03-10' }),
];

describe('ô chọn khoản nợ', () => {
  it('chỉ hiện khoản còn nợ đúng loại, khoản đang chọn luôn hiện, hạn sớm trước', () => {
    expect(khoanHien(ds, 'thue', []).map((x) => x.id)).toEqual(['b', 'a']);
    expect(khoanHien(ds, 'thue', [{ loai: 'thue', id: 'c' }]).map((x) => x.id)).toEqual([
      'b',
      'a',
      'c',
    ]);
    expect(khoanHien(ds, null, []).map((x) => x.id)).toEqual(['d', 'b', 'a']);
  });

  it('tổng nợ và hạn gợi ý theo khoản đang chọn', () => {
    const chon = doiChon(doiChon([], ds[0]!, true), ds[1]!, true);
    expect(tongNo(ds, chon)).toBe(150);
    expect(hanGoiY(ds, chon, '2026-03-01')).toBe('2026-03-18');
    expect(hanGoiY(ds, chon, '2026-03-19')).toBe('2026-03-19');
    expect(hanGoiY(ds, doiChon(chon, ds[1]!, false), '2026-03-01')).toBeNull();
  });
});
