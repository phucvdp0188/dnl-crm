import { describe, expect, it } from 'vitest';
import {
  CAU_HINH_KHAO_SAT_MAC_DINH,
  chuan_tieu_chi,
  doc_cau_hinh_khao_sat,
  ghi_cau_hinh_khao_sat,
} from './khao-sat.js';

describe('cấu hình khảo sát', () => {
  it('trống hoặc JSON hỏng thì dùng mặc định, tự gửi tắt', () => {
    for (const x of ['', 'hỏng', null, undefined, '[]', '{}']) {
      expect(doc_cau_hinh_khao_sat(x)).toEqual(CAU_HINH_KHAO_SAT_MAC_DINH);
    }
    expect(CAU_HINH_KHAO_SAT_MAC_DINH.bat).toBe(false);
  });

  it('chỉ "Có" mới bật; số ngoài khoảng bị kẹp', () => {
    expect(doc_cau_hinh_khao_sat({ bat: 'true' }).bat).toBe(false);
    const c = doc_cau_hinh_khao_sat({ bat: 'Có', nguong: 99, hanNgay: -1, treNgay: 'x' });
    expect([c.bat, c.nguong, c.han_ngay, c.tre_ngay]).toEqual([true, 5, 1, 3]);
  });

  it('ghi rồi đọc lại giữ nguyên', () => {
    const c = { ...CAU_HINH_KHAO_SAT_MAC_DINH, bat: true, dinh_ky_thang: 3 };
    expect(doc_cau_hinh_khao_sat(ghi_cau_hinh_khao_sat(c))).toEqual(c);
  });
});

describe('tiêu chí', () => {
  it('bỏ tiêu chí lạ và điểm ngoài 1–5', () => {
    expect(chuan_tieu_chi({ 'Đúng hạn': 5, 'Tư vấn, hỗ trợ': 9, lạ: 3 })).toEqual({
      'Đúng hạn': 5,
    });
  });
});
