import { describe, expect, it } from 'vitest';
import {
  bodySua,
  cacBuoc,
  linkAnToan,
  loiKy,
  loiLink,
  nhanMucXacNhan,
  tachDong,
  tuPhieu,
} from './quy-tac';

describe('link file', () => {
  it('nhận tham chiếu file đã tải lên đúng dạng', () => {
    expect(loiLink('tep:0b7f4a52-6f0e-4c1e-9d3a-2f6f6f0f0a11\nhttps://a.example/1')).toBeNull();
    expect(loiLink('tep:abc')).toMatch(/không hợp lệ/);
  });
  it('tách theo dòng, bỏ dòng trống', () => {
    expect(tachDong('https://a.example/1\r\n\n https://a.example/2 ')).toEqual([
      'https://a.example/1',
      'https://a.example/2',
    ]);
    expect(tachDong(null)).toEqual([]);
  });

  it('chỉ nhận http(s)', () => {
    expect(loiLink('')).toBeNull();
    expect(loiLink('https://a.example/x\nhttp://b.example')).toBeNull();
    expect(loiLink('javascript:alert(1)')).toContain('không hợp lệ');
    expect(loiLink('/duong/dan')).toContain('không hợp lệ');
    expect(loiLink('https://a.example/co cach')).toContain('không hợp lệ');
    expect(loiLink(Array(31).fill('https://a.example').join('\n'))).toContain('30');
    expect(linkAnToan('javascript:alert(1)')).toBe(false);
  });
});

describe('form', () => {
  const phieu = {
    id: '1',
    code: 'BC001',
    version: 1,
    trang_thai: 'nhap' as const,
    tinh_trang_ps: 'co_phat_sinh',
    han_nop: '2027-01-20',
    file_dinh_kem: ['https://a.example/1'],
    ghi_chu: null,
  };

  it('PATCH chỉ gửi trường đã đổi', () => {
    const goc = tuPhieu(phieu);
    expect(bodySua(goc, goc)).toEqual({});
    expect(bodySua({ ...goc, han_nop: '', ghi_chu: 'x' }, goc)).toEqual({
      han_nop: null,
      ghi_chu: 'x',
    });
  });

  it('kỳ', () => {
    expect(loiKy('2027-01')).toBeNull();
    expect(loiKy('2027-Q4')).toBeNull();
    expect(loiKy('2027')).toBeNull();
    expect(loiKy('01/2027')).not.toBeNull();
  });
});

describe('quy trình', () => {
  it('bước và mục kiểm tra theo cờ', () => {
    expect(cacBuoc({ can_duyet_kh: true })).toEqual(['Trưởng nhóm duyệt', 'Khách duyệt']);
    expect(cacBuoc({ can_nop_cq: true, can_chap_nhan: true, can_xac_nhan: true })).toHaveLength(4);
    expect(nhanMucXacNhan('ky', ['ket_qua', 'ky'])).toContain('khách hàng');
    expect(nhanMucXacNhan('ky', ['mst', 'ky', 'ma_gd'])).toContain('tờ khai');
  });
});
