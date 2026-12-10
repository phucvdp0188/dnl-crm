import { describe, expect, it } from 'vitest';
import { canNgayHen, daChot, docMoc, soDuKhach, soTrongKhoang } from './quy-tac-van-hanh';

describe('soDuKhach', () => {
  it('trống là không gửi, sai dạng là lỗi', () => {
    expect(soDuKhach('  ')).toBeUndefined();
    expect(soDuKhach('abc')).toBeNull();
    expect(soDuKhach('12.5')).toBeNull();
    expect(soDuKhach('1000000000000000')).toBeNull();
  });
  it('nhận dấu ngăn nghìn, số 0 và số âm', () => {
    expect(soDuKhach('1.200.000 ₫')).toBe(1_200_000);
    expect(soDuKhach('0')).toBe(0);
    expect(soDuKhach('-50,000')).toBe(-50_000);
  });
});

describe('cấu hình', () => {
  it('docMoc sắp xếp, bỏ trùng, chặn giá trị sai', () => {
    expect(docMoc('30, 7;15 7')).toEqual([7, 15, 30]);
    expect(docMoc('')).toBeNull();
    expect(docMoc('0, 7')).toBeNull();
    expect(docMoc('400')).toBeNull();
    expect(docMoc('1,2,3,4,5,6,7,8,9,10,11')).toBeNull();
  });
  it('soTrongKhoang', () => {
    expect(soTrongKhoang('3', 1, 60)).toBe(3);
    expect(soTrongKhoang('61', 1, 60)).toBeNull();
    expect(soTrongKhoang('', 0, 60)).toBeNull();
    expect(soTrongKhoang('1.5', 0, 60)).toBeNull();
  });
});

it('trạng thái chốt và kết quả cần ngày hẹn', () => {
  expect(daChot('khach_dong_y')).toBe(true);
  expect(daChot('da_gui')).toBe(false);
  expect(canNgayHen('cam_ket_tra')).toBe(true);
  expect(canNgayHen('khong_dat')).toBe(false);
});
