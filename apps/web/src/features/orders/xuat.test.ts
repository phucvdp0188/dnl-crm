import { describe, expect, it } from 'vitest';
import type { S } from '../../lib/kieu';
import { bangXuatDon, tongDon } from './xuat';

const don = (code: string, tong: number, con: number) =>
  ({
    code,
    ten_khach_hang: 'Khách B',
    ngay_dang_ky: '2026-12-01',
    trang_thai: 'dang_thuc_hien',
    trang_thai_tt: 'chua_thanh_toan',
    tong_tien: tong,
    con_lai: con,
  }) as unknown as S['OrderListItem'];

describe('xuất đơn hàng', () => {
  it('dòng tổng bằng tổng các dòng', () => {
    const rows = [don('DH-1', 1_500_000, 1_500_000), don('DH-2', 500_000, 0)];
    expect(tongDon(rows)).toEqual({ tong_tien: 2_000_000, con_lai: 1_500_000 });
    const { hang } = bangXuatDon(rows);
    expect(hang).toHaveLength(4);
    expect(hang[1]![2]).toBe('01/12/2026');
    expect(hang[3]![0]).toEqual({ v: 'Tổng (2 đơn)', dam: true });
    expect(hang[3]![5]).toEqual({ v: 2_000_000, tien: true, dam: true });
  });

  it('không có đơn thì chỉ có tiêu đề và dòng tổng bằng 0', () => {
    const { hang } = bangXuatDon([]);
    expect(hang).toHaveLength(2);
    expect(hang[1]![5]).toEqual({ v: 0, tien: true, dam: true });
  });
});
