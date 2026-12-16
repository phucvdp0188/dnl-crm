import { describe, expect, it } from 'vitest';
import type { S } from '../../lib/kieu';
import { bangXuatViec } from './xuat';

const viec = (o: Partial<S['TaskListItem']>) =>
  ({
    code: 'CV-1',
    tieu_de: 'Nộp tờ khai',
    ten_khach_hang: 'Khách C',
    ten_nguoi_thuc_hien: 'An',
    han_xu_ly: '2026-12-10',
    qua_han: false,
    trang_thai: 'dang_lam',
    checklist_xong: 1,
    checklist_tong: 2,
    ...o,
  }) as S['TaskListItem'];

describe('xuất công việc', () => {
  it('mỗi việc một dòng, dòng cuối đếm số việc', () => {
    const { hang } = bangXuatViec([viec({}), viec({ code: 'CV-2', qua_han: true, tieu_de: null })]);
    expect(hang).toHaveLength(4);
    expect(hang[1]).toEqual([
      'CV-1',
      'Nộp tờ khai',
      'Khách C',
      'An',
      '10/12/2026',
      '',
      '1/2',
      'Đang làm',
    ]);
    expect(hang[2]![1]).toBe('CV-2');
    expect(hang[2]![5]).toBe('Quá hạn');
    expect(hang[3]).toEqual([
      { v: 'Số việc', dam: true },
      { v: 2, dam: true },
    ]);
  });
});
