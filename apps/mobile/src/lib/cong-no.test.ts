import { describe, expect, it } from 'vitest';
import { chuHienThi, coQuyenCongNo, mauTuoiNo, nhanTuoiNo } from './cong-no';

describe('công nợ khách', () => {
  it('nhãn tuổi nợ tiếng Việt, mã lạ giữ nguyên', () => {
    expect(nhanTuoiNo('trong_han')).toBe('Trong hạn');
    expect(nhanTuoiNo('tren_60_ngay')).toBe('Quá hạn trên 60 ngày');
    expect(nhanTuoiNo('khac')).toBe('khac');
    expect(nhanTuoiNo(null)).toBe('—');
  });
  it('màu theo mức quá hạn', () => {
    expect(mauTuoiNo('trong_han')).toBe('ok');
    expect(mauTuoiNo('1_30_ngay')).toBe('warn');
    expect(mauTuoiNo('31_60_ngay')).toBe('bad');
  });
  it('nói rõ khi hiển thị một phần', () => {
    expect(chuHienThi(100, 250)).toBe('Đang hiển thị 100 / 250 dòng còn nợ');
    expect(chuHienThi(7, 7)).toBe('7 dòng còn nợ');
    expect(chuHienThi(0, 0)).toBe('0 dòng còn nợ');
  });
  it('quyền CN_XEM', () => {
    expect(coQuyenCongNo(['KH_XEM', 'CN_XEM'])).toBe(true);
    expect(coQuyenCongNo(['KH_XEM'])).toBe(false);
  });
});
