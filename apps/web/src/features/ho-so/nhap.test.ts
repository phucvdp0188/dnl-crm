import { describe, expect, it } from 'vitest';
import { phanLoaiLoi, phanTichFile, TOI_DA_DONG_NHAP } from './nhap';
import { COT_NO_THUE, dongNoThue } from './quy-tac';

const BAT_BUOC = ['ma_khach', 'loai_thue', 'ky', 'so_phai_nop'];

describe('phanTichFile', () => {
  it('thiếu cột bắt buộc thì báo cả file', () => {
    const r = phanTichFile('ma_khach,ky\nKH1,2026', BAT_BUOC, dongNoThue);
    expect(r.loi).toMatch(/thiếu cột: loai_thue, so_phai_nop/);
  });
  it('đánh số dòng từ 2 và gom mã khách không trùng', () => {
    const csv = [
      COT_NO_THUE.join(','),
      'KH1,gtgt,2026-Q1,100,,,,',
      'KH1,tndn,2026,5,,,,',
      'KH2,x,2026,5,,,,',
    ].join('\n');
    const r = phanTichFile(csv, BAT_BUOC, dongNoThue);
    if (r.loi !== null) throw new Error(r.loi);
    expect(r.dong.map((d) => d.so)).toEqual([2, 3, 4]);
    expect(r.maKhach).toEqual(['KH1', 'KH2']);
    expect(r.dong[2]!.ket.loi.length).toBeGreaterThan(0);
  });
  it('file chỉ có tiêu đề, file trống và file quá nhiều dòng', () => {
    expect(phanTichFile('ma_khach,loai_thue,ky,so_phai_nop', BAT_BUOC, dongNoThue).loi).toMatch(
      /chưa có dữ liệu/,
    );
    expect(phanTichFile('', BAT_BUOC, dongNoThue).loi).toMatch(/trống/);
    const nhieu = [
      'ma_khach,loai_thue,ky,so_phai_nop',
      ...Array(TOI_DA_DONG_NHAP + 1).fill('K,gtgt,2026,1'),
    ].join('\n');
    expect(phanTichFile(nhieu, BAT_BUOC, dongNoThue).loi).toMatch(/tối đa/);
  });
});

describe('phanLoaiLoi', () => {
  it('chỉ 409 ho_so_da_co là trùng', () => {
    expect(phanLoaiLoi({ status: 409, code: 'ho_so_da_co' })).toBe('trung');
    expect(phanLoaiLoi({ status: 409, code: 'version_conflict' })).toBe('loi');
    expect(phanLoaiLoi({ status: 403, code: 'forbidden' })).toBe('loi');
  });
});
