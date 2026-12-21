import { describe, expect, it } from 'vitest';
import { han_viec_hddt, khoa_viec_hddt, muc_hddt, tinh_hddt, type GoiHddt } from './hddt.js';

const goi = (
  id: string,
  ngay_mua: string,
  so_luong: number,
  x: Partial<GoiHddt> = {},
): GoiHddt => ({
  id,
  code: id,
  ngay_mua,
  so_luong,
  da_dung_dau_ky: 0,
  ngung: false,
  ...x,
});
const hd = (ky: string, so_dau_ra: number) => ({ ky, so_dau_ra });

describe('muc_hddt (Assets.js:hddt_level_)', () => {
  it('ranh giới', () => {
    expect([0, 1, 9, 10, 19, 20, 49, 50].map(muc_hddt)).toEqual([
      'het_so',
      'duoi_10',
      'duoi_10',
      'duoi_20',
      'duoi_20',
      'duoi_50',
      'duoi_50',
      'con_du',
    ]);
  });
});

describe('tinh_hddt (Assets.js:hddt_calc_)', () => {
  it('trừ gói cũ trước, chỉ tính từ tháng của gói đầu', () => {
    const r = tinh_hddt(
      [goi('moi', '2026-03-01', 300), goi('cu', '2026-01-15', 100, { da_dung_dau_ky: 10 })],
      [hd('2025-12', 999), hd('2026-01', 40), hd('2026-02', 60), hd('2026-03', 20)],
    );
    expect(r.theo_goi.get('cu')).toEqual({ da_dung: 100, con_lai: 0, muc: 'het_so' });
    expect(r.theo_goi.get('moi')).toEqual({ da_dung: 30, con_lai: 270, muc: 'con_du' });
    expect(r).toMatchObject({
      tong_con_lai: 270,
      muc: 'con_du',
      binh_quan_thang: 40,
      du_kien_het_thang: 6.8,
    });
    expect(r.goi_moi_nhat?.id).toBe('moi');
  });

  it('dùng vượt gói cuối thì còn lại âm', () => {
    const r = tinh_hddt([goi('a', '2026-01-01', 50)], [hd('2026-01', 80)]);
    expect(r.theo_goi.get('a')).toEqual({ da_dung: 80, con_lai: -30, muc: 'het_so' });
    expect(r.du_kien_het_thang).toBe(0);
  });

  it('gói ngừng dùng không tính', () => {
    const r = tinh_hddt([goi('a', '2026-01-01', 50, { ngung: true })], []);
    expect(r.theo_goi.get('a')).toEqual({ da_dung: null, con_lai: null, muc: null });
    expect(r).toMatchObject({ tong_con_lai: null, muc: null, goi_moi_nhat: null });
  });
});

describe('việc nhắc (hddt_reminders_)', () => {
  it('khóa và hạn', () => {
    expect(khoa_viec_hddt('HDDT00001', 'duoi_50')).toBe('HDDT@HDDT00001@Dưới 50 số');
    expect(han_viec_hddt('het_so', '2026-12-20')).toBe('2026-12-20');
    expect(han_viec_hddt('duoi_10', '2026-12-20')).toBe('2026-12-22');
    expect(han_viec_hddt('duoi_50', '2026-12-20')).toBe('2026-12-27');
  });
});
