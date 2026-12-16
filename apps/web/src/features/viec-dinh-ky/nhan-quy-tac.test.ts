import { describe, expect, it } from 'vitest';
import { chonTep, duocBao, lyDoBao } from './nhan-quy-tac';

const f = (name: string, size = 10) => ({ name, size });

describe('nhận chứng từ', () => {
  it('loại tệp sai, quá 20 MB và vượt 10 tệp; vẫn nhận tệp hợp lệ', () => {
    const r = chonTep([f('a.exe'), f('to.pdf', 20 * 1024 * 1024 + 1), f('b.jpg')], 0);
    expect(r.nhan.map((x) => x.name)).toEqual(['b.jpg']);
    expect(r.loi).toHaveLength(2);
    const day = chonTep([f('1.pdf'), f('2.pdf')], 9);
    expect(day.nhan).toHaveLength(1);
    expect(day.loi[0]).toContain('tối đa 10 tệp');
  });

  it('chỉ báo lại khi không có thư đang chờ hay đã gửi và có mục đã nhận', () => {
    const lan = (trang_thai: string, muc = 'da_nhan') =>
      ({ bao: { trang_thai }, muc: [{ trang_thai: muc }] }) as Parameters<typeof duocBao>[0];
    for (const t of ['cho', 'dang_gui', 'da_gui']) expect(duocBao(lan(t))).toBe(false);
    for (const t of ['loi', 'chua_gui', 'khong_yeu_cau']) expect(duocBao(lan(t))).toBe(true);
    expect(duocBao(lan('loi', 'thieu'))).toBe(false);
  });

  it('lý do lạ vẫn hiện mã', () => {
    expect(lyDoBao('email_tat')).toContain('Email đang tắt');
    expect(lyDoBao('smtp_550')).toContain('smtp_550');
    expect(lyDoBao(null)).toBe('');
  });
});
