import { describe, expect, it } from 'vitest';
import type { S } from '../../lib/kieu';
import { LOC_MA_TRAN_TRONG } from './quy-tac';
import { bangXuatBangViec } from './xuat';

const d = {
  ky: '2026-11',
  ten_nhan_vien: 'An',
  nhom: [{ id: 'g1', ten: 'Thuế' }],
  cot: [
    { id: 'c1', ten: 'GTGT', nhom: 'g1' },
    { id: 'c2', ten: 'TNCN', nhom: 'g1' },
  ],
  tong_cot: { c1: { xong: 1, tong: 2 }, c2: { xong: 0, tong: 1 } },
  hang: [
    {
      khach_hang_id: 'k1',
      ma_khach_hang: 'KH1',
      ten_khach_hang: 'Công ty Một',
      loai: 'kt',
      xong: 1,
      tong: 2,
      o: { c1: { st: 'done' }, c2: { st: 'over' } },
    },
    {
      khach_hang_id: 'k2',
      ma_khach_hang: 'KH2',
      ten_khach_hang: 'Công ty Hai',
      loai: 'gp',
      xong: 0,
      tong: 1,
      o: { c1: { st: 'na' } },
    },
  ],
  tong: { viec: 3, xong: 1, dung_han: 1, dang_lam: 0, qua_han: 1, ty_le: 50 },
  diem: { diem: 80, xep_loai: 'B', tam_tinh: true, nhom: [] },
} as unknown as S['WorkBoard'];

describe('xuất Bảng việc', () => {
  it('đủ khách khi không lọc; hai sheet', () => {
    const [mt, th] = bangXuatBangViec(d, LOC_MA_TRAN_TRONG);
    expect(mt!.ten).toBe('Ma trận 11-2026');
    expect(mt!.hang).toHaveLength(4);
    expect(mt!.hang[1]!.slice(3)).toEqual(['1/2', '0/1']);
    expect(mt!.hang[2]!.slice(0, 3)).toEqual(['Công ty Một', 'KH1', '1/2']);
    expect(mt!.hang[2]!.slice(3)).toEqual(['Xong', 'Quá hạn']);
    expect(mt!.hang[3]!.slice(3)).toEqual(['—', '—']);
    expect(th!.hang[2]).toEqual([{ v: 'Số khách trong file', dam: true }, 2]);
  });

  it('chỉ xuất các khách qua bộ lọc đang chọn', () => {
    const [mt, th] = bangXuatBangViec(d, { q: 'hai', st: '', loai: '' });
    expect(mt!.hang).toHaveLength(3);
    expect(mt!.hang[2]![0]).toBe('Công ty Hai');
    expect(th!.hang[2]).toEqual([{ v: 'Số khách trong file', dam: true }, '1/2']);
    const [loc] = bangXuatBangViec(d, { q: '', st: 'over', loai: '' });
    expect(loc!.hang).toHaveLength(3);
    expect(loc!.hang[2]![0]).toBe('Công ty Một');
  });
});
