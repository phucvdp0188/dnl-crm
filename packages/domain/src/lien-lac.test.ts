import { describe, expect, it } from 'vitest';
import { chuan_email, chuan_mst, chuan_sdt, khoa_mst, khoa_sdt } from './lien-lac.js';

describe('khoa_sdt (Leads.js:phoneKey_)', () => {
  it.each([
    ['0901 234 567', '0901234567'],
    ['+84 901.234.567', '0901234567'],
    ['84901234567', '0901234567'],
    ['0901234567 / 0912000000', '0901234567'],
    ['12345678', ''],
    ['', ''],
  ])('%s → %s', (vao, ra) => {
    expect(khoa_sdt(vao)).toBe(ra);
  });
});

describe('kiểm tra định dạng (ux_validContact_, kh_checkMST_)', () => {
  it('email nhiều địa chỉ', () => {
    expect(chuan_email('a@x.vn; b@y.com')).toBe('a@x.vn, b@y.com');
    expect(() => chuan_email('a@x')).toThrow(/không đúng định dạng/);
  });

  it('SĐT giữ nguyên chuỗi nhập', () => {
    expect(chuan_sdt(' 0901.234.567 ')).toBe('0901.234.567');
    expect(() => chuan_sdt('123')).toThrow(/Số điện thoại/);
    expect(() => chuan_sdt('09abc34567')).toThrow(/Số điện thoại/);
  });

  it.each(['0101234567', '0101234567-001', '012345678901', '0101234567001'])('MST %s', (m) => {
    expect(chuan_mst(m)).toBe(m);
  });

  it('MST bỏ cách/chấm, giữ số 0 đầu, từ chối sai dạng', () => {
    expect(chuan_mst('010.123 4567')).toBe('0101234567');
    expect(khoa_mst(null)).toBe('');
    expect(chuan_mst('  ')).toBe('');
    expect(() => chuan_mst('12345')).toThrow(/Mã số thuế/);
  });
});
