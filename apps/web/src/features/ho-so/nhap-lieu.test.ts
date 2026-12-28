import { describe, expect, it } from 'vitest';
import { dsQuyTac, kieuCuaKy, laPhieuThue } from './nhap-lieu';

describe('nhập liệu hồ sơ', () => {
  it('quy tắc riêng đứng trước quy tắc mặc định, dòng hỏng bị bỏ', () => {
    const ds = dsQuyTac([
      { gia_tri: '842 | Thuế GTGT | ct40-ct41', mo_ta: null },
      { gia_tri: 'thiếu', mo_ta: null },
    ]);
    expect(ds[0]).toMatchObject({ ma: '842', ct: 'ct40-ct41', rieng: true });
    expect(ds[1]?.mau).toBe('01/GTGT');
  });

  it('kiểu kỳ theo dạng gõ', () => {
    expect(['2026-09', '2026-Q3', '2026', '2026-09-30', 'quý 3'].map(kieuCuaKy)).toEqual([
      'M',
      'Q',
      'Y',
      'D',
      '',
    ]);
  });

  it('phiếu khai thuế', () => {
    expect(laPhieuThue('Tờ khai thuế GTGT')).toBe(true);
    expect(laPhieuThue('Báo cáo tài chính')).toBe(false);
    expect(laPhieuThue('Tờ khai BHXH')).toBe(false);
  });
});
