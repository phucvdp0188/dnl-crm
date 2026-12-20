import { describe, expect, it } from 'vitest';
import { cu_phap_nop, dong_bh_chuyen_ky, han_nop_bh, tinh_no } from './ho-so.js';

describe('tinh_no (Api.js:api_save_)', () => {
  it('cộng tiền phạt, cho phép âm', () => {
    expect(tinh_no({ so_phai_nop: 1000, so_da_nop: 400, tien_phat: 50 })).toEqual({
      con_no: 650,
      trang_thai: 'con_no',
    });
    expect(tinh_no({ so_phai_nop: 1000, so_da_nop: 1200, tien_phat: 0 })).toEqual({
      con_no: -200,
      trang_thai: 'da_nop_du',
    });
  });

  it('giữ dòng đã chuyển kỳ sau', () => {
    expect(tinh_no({ so_phai_nop: 1000, so_da_nop: 0, tien_phat: 0 }, true)).toEqual({
      con_no: 0,
      trang_thai: 'da_chuyen_ky_sau',
    });
  });
});

describe('han_nop_bh (TaxData.js:nb_han_)', () => {
  it('tháng sau kỳ, kẹp cuối tháng, qua năm', () => {
    expect(han_nop_bh('2026-01', 30)).toBe('2026-02-28');
    expect(han_nop_bh('2028-01', 30)).toBe('2028-02-29');
    expect(han_nop_bh('2026-12', 20)).toBe('2027-01-20');
    expect(han_nop_bh('2026-05', 30)).toBe('2026-06-30');
  });
});

describe('dong_bh_chuyen_ky (TaxData.js:nb_c12Save_)', () => {
  const dong = (id: string, ky: string, khoan: string | null, trang_thai = 'con_no') => ({
    id,
    ky,
    khoan,
    trang_thai,
  });
  it('chỉ BHXH còn nợ của kỳ trước', () => {
    const ds = [
      dong('a', '2026-01', 'bhxh_bhyt_bhtn'),
      dong('b', '2026-02', null),
      dong('c', '2026-02', 'kinh_phi_cong_doan'),
      dong('d', '2026-02', 'bhxh_bhyt_bhtn', 'da_nop_du'),
      dong('e', '2026-03', 'bhxh_bhyt_bhtn'),
    ];
    expect(dong_bh_chuyen_ky(ds, '2026-03').map((r) => r.id)).toEqual(['a', 'b']);
  });
});

describe('cu_phap_nop (Bosung.js:cq_cuPhap_)', () => {
  it('thay biến, bỏ dấu tên khách', () => {
    expect(
      cu_phap_nop('BHXH {MaDonVi} {{TenKH}} {MST} T{Thang} {Nam}', {
        ma_don_vi: 'TA0001',
        ten_dn: 'Công ty TNHH Đại Phát',
        mst: '0312345678',
        ky: '2026-03',
      }),
    ).toBe('BHXH TA0001 CONG TY TNHH DAI PHAT 0312345678 T03/2026 2026');
  });
  it('cú pháp trống', () => {
    expect(cu_phap_nop(null, { ma_don_vi: null, ten_dn: null, mst: null, ky: '2026-03' })).toBe('');
  });
});
