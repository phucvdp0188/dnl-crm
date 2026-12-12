import { describe, expect, it } from 'vitest';
import type { S } from '../../lib/kieu';
import { bangXuatCongNo, khopTong, tongCongNo } from './xuat';

const dong = (o: Partial<S['Receivable']>) =>
  ({
    code: 'CN-1',
    ma_khach_hang: 'KH001',
    ten_khach_hang: 'Công ty A',
    ma_dv: 'KT',
    ky: '2026-11',
    tong_tien: 1_000_000,
    da_thu: 400_000,
    giam_tru: 100_000,
    con_lai: 500_000,
    han_hieu_luc: '2026-12-05',
    tuoi_no: 'trong_han',
    trang_thai: 'thu_mot_phan',
    ...o,
  }) as S['Receivable'];

describe('xuất công nợ', () => {
  const rows = [
    dong({}),
    dong({ code: 'CN-2', tong_tien: 2_000_000, da_thu: 0, giam_tru: 0, con_lai: -50 }),
  ];

  it('tổng khớp tổng trên màn hình', () => {
    const t = tongCongNo(rows);
    expect(t).toEqual({
      so_dong: 2,
      tong_tien: 3_000_000,
      da_thu: 400_000,
      giam_tru: 100_000,
      con_lai: 499_950,
    });
    expect(khopTong(rows, t)).toBe(true);
    expect(khopTong(rows, { ...t, so_dong: 3 })).toBe(false);
    expect(khopTong(rows, { ...t, con_lai: 1 })).toBe(false);
    expect(khopTong(rows, undefined)).toBe(false);
  });

  it('dòng cuối là tổng, tiền là số thật', () => {
    const { hang } = bangXuatCongNo(rows);
    expect(hang).toHaveLength(4);
    expect(hang[1]![5]).toEqual({ v: 1_000_000, tien: true, dam: false });
    const cuoi = hang[3]!;
    expect(cuoi[0]).toEqual({ v: 'Tổng (2 dòng)', dam: true });
    expect(cuoi[5]).toEqual({ v: 3_000_000, tien: true, dam: true });
    expect(cuoi[8]).toEqual({ v: 499_950, tien: true, dam: true });
    expect(hang[2]![11]).toContain('Khách trả thừa');
  });
});
