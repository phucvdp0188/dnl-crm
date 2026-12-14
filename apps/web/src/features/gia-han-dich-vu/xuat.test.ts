import { describe, expect, it } from 'vitest';
import type { S } from '../../lib/kieu';
import { bangXuatGiaHan } from './xuat';

describe('bảng xuất sắp đến hạn', () => {
  it('giữ SĐT, MST dạng chuỗi và ghi số ngày như trên màn', () => {
    const t = bangXuatGiaHan([
      {
        loai: 'cks',
        code: 'CKS00001',
        mst: '0100000001',
        sdt: '0900000000',
        den_ngay: '2026-12-20',
        con_lai: 6,
        trang_thai_lh: 'da_goi',
      } as S['RenewalItem'],
    ]);
    expect(t.hang).toHaveLength(2);
    expect(t.hang[1]).toEqual(
      expect.arrayContaining(['Chữ ký số', '0100000001', '0900000000', '20/12/2026', 'Đã gọi']),
    );
    expect(t.hang[1]).toContain('Còn 6 ngày');
  });
});
