import { describe, expect, it } from 'vitest';
import {
  crc16_emv,
  doc_tlv,
  noi_dung_ck_ascii,
  noi_dung_ck_mac_dinh,
  tim_ngan_hang,
  vietqr_crc_hop_le,
  vietqr_payload,
} from './vietqr.js';

describe('vietqr', () => {
  it('CRC16 CCITT-FALSE của "123456789" là 29B1', () => {
    expect(crc16_emv('123456789')).toBe('29B1');
  });

  it('dựng QR động đúng số tiền, nội dung, tài khoản', () => {
    const p = vietqr_payload({
      bin: '970436',
      so_tai_khoan: '0011001234567',
      so_tien: 1_500_000,
      noi_dung: '0123456789 TT cong no',
    });
    expect(vietqr_crc_hop_le(p)).toBe(true);
    const t = doc_tlv(p);
    expect(t.get('01')).toBe('12');
    expect(t.get('54')).toBe('1500000');
    expect(t.get('53')).toBe('704');
    expect(t.get('58')).toBe('VN');
    expect(doc_tlv(t.get('62')!).get('08')).toBe('0123456789 TT CONG NO');
    const mai = doc_tlv(t.get('38')!);
    expect(mai.get('00')).toBe('A000000727');
    expect(mai.get('02')).toBe('QRIBFTTA');
    const tk = doc_tlv(mai.get('01')!);
    expect(tk.get('00')).toBe('970436');
    expect(tk.get('01')).toBe('0011001234567');
  });

  it('số tiền 0 là QR tĩnh, không có tag 54', () => {
    const p = vietqr_payload({ bin: '970436', so_tai_khoan: '123', so_tien: 0, noi_dung: '' });
    const t = doc_tlv(p);
    expect(t.get('01')).toBe('11');
    expect(t.has('54')).toBe(false);
    expect(t.has('62')).toBe(false);
    expect(vietqr_crc_hop_le(p)).toBe(true);
  });

  it('nội dung bỏ dấu, hoa, tối đa 50 ký tự', () => {
    expect(noi_dung_ck_ascii('Thanh toán công nợ Đỗ Thị Hà - tháng 11/2026')).toBe(
      'THANH TOAN CONG NO DO THI HA THANG 11 2026',
    );
    expect(noi_dung_ck_ascii('a'.repeat(80), 50)).toHaveLength(50);
    expect(noi_dung_ck_mac_dinh('KH0001')).toBe('KH0001 TT CONG NO');
  });

  it('chặn BIN, tài khoản, số tiền sai', () => {
    const ok = { bin: '970436', so_tai_khoan: '1', so_tien: 1, noi_dung: '' };
    expect(() => vietqr_payload({ ...ok, bin: '12' })).toThrow();
    expect(() => vietqr_payload({ ...ok, so_tai_khoan: '' })).toThrow();
    expect(() => vietqr_payload({ ...ok, so_tien: -1 })).toThrow();
  });

  it('bảng ngân hàng tra theo BIN', () => {
    expect(tim_ngan_hang('970436')?.ten).toBe('Vietcombank');
    expect(tim_ngan_hang('000000')).toBeNull();
  });
});
