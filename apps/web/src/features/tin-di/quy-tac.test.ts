import { describe, expect, it } from 'vitest';
import { guiLaiDuoc, nhanLoai } from './quy-tac';

describe('tin đi', () => {
  const t = { kenh: 'email', trang_thai: 'loi', co_noi_dung: true } as const;

  it('chỉ gửi lại email lỗi hoặc không rõ, còn nội dung', () => {
    expect(guiLaiDuoc(t)).toBe(true);
    expect(guiLaiDuoc({ ...t, trang_thai: 'khong_ro' })).toBe(true);
    expect(guiLaiDuoc({ ...t, trang_thai: 'da_gui' })).toBe(false);
    expect(guiLaiDuoc({ ...t, kenh: 'zalo_tu_van' })).toBe(false);
    expect(guiLaiDuoc({ ...t, co_noi_dung: false })).toBe(false);
  });

  it('nhãn loại: hệ thống, bảng kênh, lạ thì giữ mã', () => {
    expect(nhanLoai('nhac_no')).toBe('Nhắc nợ');
    expect(nhanLoai('chungTu')).toBe('Chứng từ còn thiếu');
    expect(nhanLoai('la_hoac')).toBe('la_hoac');
  });
});
