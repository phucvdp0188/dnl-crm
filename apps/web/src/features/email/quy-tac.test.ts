import { describe, expect, it } from 'vitest';
import { docDuTru, ketQuaThu } from './quy-tac';

describe('cài đặt email', () => {
  const r = { ok: true, loi: null, chuyen_huong: false, gia: false, tin_id: null };

  it('kết quả thư thử: thật, giả, chuyển hướng', () => {
    expect(ketQuaThu(r)).toEqual({ tot: true, cau: 'Đã gửi thư thử.' });
    expect(ketQuaThu({ ...r, gia: true }).cau).toContain('không gửi gì ra ngoài');
    expect(ketQuaThu({ ...r, chuyen_huong: true }).cau).toContain('chuyển hướng');
  });

  it('kết quả thư thử: lỗi có câu riêng, lạ thì kèm mã', () => {
    expect(ketQuaThu({ ...r, ok: false, loi: 'het_han_muc' })).toEqual({
      tot: false,
      cau: 'Đã hết hạn mức gửi hôm nay.',
    });
    expect(ketQuaThu({ ...r, ok: false, loi: 'smtp_550' }).cau).toContain('smtp_550');
  });

  it('dự trữ chỉ nhận số nguyên 0–10000', () => {
    expect(docDuTru(' 25 ')).toBe(25);
    expect(docDuTru('0')).toBe(0);
    for (const sai of ['', '-1', '1.5', '10001', 'abc']) expect(docDuTru(sai)).toBeNull();
  });
});
