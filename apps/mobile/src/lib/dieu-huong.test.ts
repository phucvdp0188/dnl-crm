import { describe, expect, it } from 'vitest';
import { manHinhGoc, tabHienThi } from './dieu-huong';
import type { Me } from './phien';

const me = (p: Partial<Me> = {}) =>
  ({ actor_type: 'staff', must_change_password: false, permissions: [], ...p }) as Me;

describe('manHinhGoc', () => {
  it('theo trạng thái phiên', () => {
    expect(manHinhGoc({ trang_thai: 'dang_tai' })).toBe('tai');
    expect(manHinhGoc({ trang_thai: 'loi_khoi_dong' })).toBe('loi_khoi_dong');
    expect(manHinhGoc({ trang_thai: 'khach' })).toBe('dang_nhap');
    expect(manHinhGoc({ trang_thai: 'da_dang_nhap', me: me() })).toBe('tabs');
  });
  it('bắt đổi mật khẩu trước khi vào tab', () => {
    expect(manHinhGoc({ trang_thai: 'da_dang_nhap', me: me({ must_change_password: true }) })).toBe(
      'doi_mat_khau',
    );
  });
  it('khách hàng, nhà cung cấp bị chặn kể cả khi phải đổi mật khẩu', () => {
    for (const a of ['customer', 'supplier'] as const) {
      expect(
        manHinhGoc({
          trang_thai: 'da_dang_nhap',
          me: me({ actor_type: a, must_change_password: true }),
        }),
      ).toBe('chi_nhan_vien');
    }
  });
});

describe('tabHienThi', () => {
  it('ẩn tab thiếu quyền, luôn có Thông báo và Tôi', () => {
    expect(tabHienThi({ permissions: [] })).toEqual({
      viec: false,
      'co-hoi': false,
      khach: false,
      'thong-bao': true,
      toi: true,
    });
    expect(tabHienThi({ permissions: ['KH_XEM'] })).toMatchObject({
      viec: true,
      khach: true,
      'co-hoi': false,
    });
    expect(tabHienThi({ permissions: ['CO_HOI'] })).toMatchObject({
      'co-hoi': true,
      khach: false,
    });
  });
});
