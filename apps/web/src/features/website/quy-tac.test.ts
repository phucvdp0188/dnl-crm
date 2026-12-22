import { describe, expect, it } from 'vitest';
import { bodyWebsite, canhBaoNguoiNhan, nhanKetNoi } from './quy-tac';

const AN = { id: 'a', ho_ten: 'Nhân viên An' };

describe('cài đặt website', () => {
  it('chưa có khóa thì báo trước, dù công tắc đang bật', () => {
    expect(nhanKetNoi({ co_khoa: false, bat: true }).nhan).toBe('Chưa có khóa');
    expect(nhanKetNoi({ co_khoa: true, bat: true }).nhan).toBe('Đang nhận khách');
    expect(nhanKetNoi({ co_khoa: true, bat: false }).nhan).toBe('Đang tắt');
  });

  it('cảnh báo khi không có ai nhận hoặc người đã chọn không còn hoạt động', () => {
    expect(canhBaoNguoiNhan({ nguoi_nhan_id: null, nguoi_nhan_thuc_te: null })).toContain(
      'Không có ai nhận',
    );
    expect(canhBaoNguoiNhan({ nguoi_nhan_id: 'b', nguoi_nhan_thuc_te: AN })).toContain(
      'Nhân viên An',
    );
    expect(canhBaoNguoiNhan({ nguoi_nhan_id: 'a', nguoi_nhan_thuc_te: AN })).toBeNull();
    expect(canhBaoNguoiNhan({ nguoi_nhan_id: null, nguoi_nhan_thuc_te: AN })).toBeNull();
  });

  it('chỉ gửi trường đã đổi; chọn mặc định gửi null', () => {
    const goc = { bat: true, nguoi_nhan_id: 'a' };
    expect(bodyWebsite(goc, {})).toBeNull();
    expect(bodyWebsite(goc, { bat: true, nguoi_nhan: 'a' })).toBeNull();
    expect(bodyWebsite(goc, { bat: false })).toEqual({ bat: false });
    expect(bodyWebsite(goc, { nguoi_nhan: '' })).toEqual({ nguoi_nhan_id: null });
    expect(bodyWebsite({ bat: true, nguoi_nhan_id: null }, { nguoi_nhan: '' })).toBeNull();
  });
});
