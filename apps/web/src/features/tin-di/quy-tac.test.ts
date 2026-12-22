import { describe, expect, it } from 'vitest';
import { guiLaiDuoc, nhanLoai } from './quy-tac';

describe('tin đi', () => {
  const t = { loai: 'nhac_no', trang_thai: 'loi', co_noi_dung: true } as const;

  it('gửi lại tin lỗi hoặc không rõ, còn nội dung, trừ tin giữ kết nối', () => {
    expect(guiLaiDuoc(t)).toBe(true);
    expect(guiLaiDuoc({ ...t, trang_thai: 'khong_ro' })).toBe(true);
    expect(guiLaiDuoc({ ...t, trang_thai: 'da_gui' })).toBe(false);
    expect(guiLaiDuoc({ ...t, co_noi_dung: false })).toBe(false);
    expect(guiLaiDuoc({ ...t, loai: 'giu_ket_noi' })).toBe(false);
  });

  it('nhãn loại: hệ thống, bảng kênh, lạ thì giữ mã', () => {
    expect(nhanLoai('nhac_no')).toBe('Nhắc nợ');
    expect(nhanLoai('chungTu')).toBe('Chứng từ còn thiếu');
    expect(nhanLoai('la_hoac')).toBe('la_hoac');
  });
});
