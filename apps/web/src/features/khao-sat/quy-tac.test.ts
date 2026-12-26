import { describe, expect, it } from 'vitest';
import {
  duocLayLink,
  duocXuLy,
  sao,
  thanTraLoi,
  tomTatChay,
  TRA_LOI_TRONG,
  trangThaiTuUrl,
} from './quy-tac';

describe('khảo sát', () => {
  it('việc được làm theo trạng thái', () => {
    expect(duocLayLink({ trang_thai: 'cho_tra_loi' })).toBe(true);
    expect(duocLayLink({ trang_thai: 'het_han' })).toBe(false);
    expect(duocXuLy({ trang_thai: 'can_xu_ly' })).toBe(true);
    expect(duocXuLy({ trang_thai: 'da_xu_ly' })).toBe(true);
    expect(duocXuLy({ trang_thai: 'da_tra_loi' })).toBe(false);
    expect(sao(4)).toBe('4★');
    expect(sao(null)).toBe('—');
  });

  it('trạng thái trên địa chỉ', () => {
    expect(trangThaiTuUrl('can_xu_ly')).toBe('can_xu_ly');
    expect(trangThaiTuUrl('toString')).toBe('');
    expect(trangThaiTuUrl(null)).toBe('');
  });

  it('câu trả lời của khách: bắt buộc điểm chung, bỏ phần trống, giữ NPS 0', () => {
    expect(thanTraLoi(TRA_LOI_TRONG)).toBeNull();
    expect(thanTraLoi({ ...TRA_LOI_TRONG, diem: 5 })).toEqual({ diem: 5 });
    expect(
      thanTraLoi({
        diem: 2,
        nps: 0,
        tieu_chi: { 'Đúng hạn': 1 },
        y_kien: ' Chậm ',
        ten: ' ',
      }),
    ).toEqual({ diem: 2, nps: 0, tieu_chi: { 'Đúng hạn': 1 }, y_kien: 'Chậm' });
  });

  it('kết quả chạy tự gửi', () => {
    const r = { bat: true, da_gui: 2, bo_qua: 1, loi: 0, het_han: 0, het_han_muc: false };
    expect(tomTatChay(r)).toBe('Đã gửi 2 phiếu, bỏ qua 1, lỗi 0.');
    expect(tomTatChay({ ...r, bat: false, het_han: 3, het_han_muc: true })).toBe(
      'Tự gửi đang tắt hoặc email đang tắt. Đã gửi 2 phiếu, bỏ qua 1, lỗi 0, 3 phiếu quá hạn được đánh dấu. Đã hết hạn mức thư hôm nay.',
    );
  });
});
