import { describe, expect, it } from 'vitest';
import { dungLuong, duongBanGhi } from './quy-tac';

describe('sức khỏe hệ thống', () => {
  it('liên kết tới bản ghi chỉ cho bảng có trang', () => {
    expect(duongBanGhi('crm.khach_hang', 'x')).toBe('/customers/x');
    expect(duongBanGhi('sys.users', 'x')).toBe('/users/x');
    expect(duongBanGhi('fin.thanh_toan', 'x')).toBeNull();
  });

  it('dung lượng theo MB, GB', () => {
    expect(dungLuong(12 * 1024 ** 2)).toBe('12 MB');
    expect(dungLuong(1.5 * 1024 ** 3)).toBe('1,5 GB');
  });
});
