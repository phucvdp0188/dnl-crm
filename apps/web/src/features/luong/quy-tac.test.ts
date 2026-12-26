import { describe, expect, it } from 'vitest';
import { soThapPhan, thangTruoc, tienCoDau, viecTrenPhieu } from './quy-tac';

type P = Parameters<typeof viecTrenPhieu>[0];
const phieu = (
  quyen: Partial<P['quyen']>,
  chot: Partial<NonNullable<P['chot']>> | null,
  dot2 = 0,
): P =>
  ({
    quyen: { chot: false, xac_nhan: false, mo_chot: false, ...quyen },
    chot: chot && { trang_thai: 'da_chot', ma_tt1: null, ma_tt2: null, ...chot },
    phieu: { tong: { dot1: 1000, dot2 } },
  }) as unknown as P;

describe('nút trên phiếu lương', () => {
  it('không có quyền chốt thì không chốt, điều chỉnh, chi', () => {
    const v = viecTrenPhieu(phieu({}, {}));
    expect(v).toMatchObject({ chot: false, dieuChinh: false, tinhLai: false, phuCap: false });
    expect(v.chi).toEqual([]);
  });
  it('chưa chốt: chỉ chốt, phụ cấp riêng', () => {
    const v = viecTrenPhieu(phieu({ chot: true }, null));
    expect(v).toMatchObject({ chot: true, dieuChinh: false, phuCap: true });
    expect(v.chi).toEqual([]);
  });
  it('NV đã xác nhận: không sửa, vẫn chi đợt chưa chi và có tiền', () => {
    const v = viecTrenPhieu(phieu({ chot: true }, { trang_thai: 'nv_xac_nhan' }, 500));
    expect(v).toMatchObject({ chot: false, dieuChinh: false, tinhLai: false, phuCap: false });
    expect(v.chi).toEqual([1, 2]);
    expect(viecTrenPhieu(phieu({ chot: true }, { ma_tt1: 'PT1' })).chi).toEqual([]);
  });
});

describe('ô nhập', () => {
  it('tháng trước, kể cả đầu năm', () => {
    expect(thangTruoc('2026-01-05')).toBe('2025-12');
    expect(thangTruoc('2026-12-26')).toBe('2026-11');
  });
  it('tiền có dấu', () => {
    expect(tienCoDau('-1.500.000')).toBe(-1_500_000);
    expect(tienCoDau('2000000 ₫')).toBe(2_000_000);
    expect(tienCoDau('1.5')).toBeNull();
    expect(tienCoDau('')).toBeNull();
  });
  it('số thập phân', () => {
    expect(soThapPhan('23,5', 31)).toBe(23.5);
    expect(soThapPhan('', 31)).toBeNull();
    expect(soThapPhan('32', 31)).toBeUndefined();
    expect(soThapPhan('-1', 31)).toBeUndefined();
  });
});
