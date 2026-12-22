import { describe, expect, it } from 'vitest';
import { SoIssue } from '../issue.js';
import { hau_trung_no_cu, type BanGhi } from './cong-no.js';

describe('hau_trung_no_cu (S57, cong_no_no_cu_uq)', () => {
  const dong = (code: string, o: BanGhi = {}): BanGhi => ({
    code,
    khach_hang_id: 'k1',
    ky: '2024-Q4',
    tong_tien: '3000000',
    nguon: 'no_cu',
    luu_tru: false,
    ...o,
  });

  it('dòng nợ cũ trùng khách + kỳ + tổng tiền: giữ dòng đầu, dòng sau thành nhập tay kèm cảnh báo', () => {
    const issues = new SoIssue('transform');
    const ds = [
      dong('CN1'),
      dong('CN2'),
      dong('CN3', { tong_tien: '1' }),
      dong('CN4', { khach_hang_id: 'k2' }),
    ];
    hau_trung_no_cu(ds, issues);
    expect(ds.map((d) => d.nguon)).toEqual(['no_cu', 'nhap_tay', 'no_cu', 'no_cu']);
    expect(issues.ds).toHaveLength(1);
    expect(issues.ds[0]!.ma_loi).toBe('trung_khoa_no_cu');
  });

  it('dòng đã lưu trữ không tính; nguồn khác không đụng tới', () => {
    const issues = new SoIssue('transform');
    const ds = [dong('CN1', { luu_tru: true }), dong('CN2'), dong('CN3', { nguon: 'phi_dinh_ky' })];
    hau_trung_no_cu(ds, issues);
    expect(ds.map((d) => d.nguon)).toEqual(['no_cu', 'no_cu', 'phi_dinh_ky']);
    expect(issues.ds).toHaveLength(0);
  });
});
