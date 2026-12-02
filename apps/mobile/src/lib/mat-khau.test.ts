import { describe, expect, it } from 'vitest';
import { kiemDangNhap, kiemDoiMatKhau, thongBaoKhoa } from './mat-khau';

describe('kiemDangNhap', () => {
  it('đòi đủ hai ô', () => {
    expect(kiemDangNhap(' ', 'x')).toBe('Nhập tên đăng nhập.');
    expect(kiemDangNhap('an', '')).toBe('Nhập mật khẩu.');
    expect(kiemDangNhap('an', 'x')).toBeNull();
  });
});

describe('kiemDoiMatKhau', () => {
  it('quy tắc: ≥ 8 ký tự, khác mật khẩu cũ, nhập lại khớp', () => {
    expect(kiemDoiMatKhau('', 'abcdefgh', 'abcdefgh')).toBe('Nhập mật khẩu hiện tại.');
    expect(kiemDoiMatKhau('cu', 'ngan', 'ngan')).toBe('Mật khẩu mới tối thiểu 8 ký tự.');
    expect(kiemDoiMatKhau('abcdefgh', 'abcdefgh', 'abcdefgh')).toBe(
      'Mật khẩu mới phải khác mật khẩu hiện tại.',
    );
    expect(kiemDoiMatKhau('cu', 'abcdefgh', 'abcdefgx')).toBe(
      'Hai lần nhập mật khẩu mới chưa khớp.',
    );
    expect(kiemDoiMatKhau('cu', 'abcdefgh', 'abcdefgh')).toBeNull();
  });
});

describe('thongBaoKhoa', () => {
  it('làm tròn lên số phút', () => {
    expect(thongBaoKhoa(61)).toContain('2 phút');
    expect(thongBaoKhoa(undefined)).toContain('thử lại sau');
  });
});
