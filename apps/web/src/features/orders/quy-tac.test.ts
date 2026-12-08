import { describe, expect, it } from 'vitest';
import type { S } from '../../lib/kieu';
import {
  bodySua,
  dauKhiTao,
  docSo,
  dongDaDoi,
  dongMoi,
  dongTuApi,
  kiemDong,
  kiemDongDon,
  tamTinhChuaVat,
  thanhDong,
  tuDon,
} from './quy-tac';

const l = (id: string, ma: string, gia: number) =>
  ({
    id,
    ma_dv: ma,
    ten_dv: `DV ${ma}`,
    so_luong: 2,
    don_gia: gia,
    thue_vat: '8%',
    thoi_han_thang: 12,
    ngay_bat_dau: '2026-03-01',
    ghi_chu: null,
  }) as unknown as S['OrderLine'];

const goc = [dongTuApi(l('a', 'PL04', 1000000)), dongTuApi(l('b', 'KT01', 500000))];

describe('đơn: kiểm dòng', () => {
  it('chưa chọn dịch vụ, số lượng sai, thập phân quá hai chữ số', () => {
    expect(kiemDong(dongMoi(), 0)).toMatch(/chọn dịch vụ/);
    expect(kiemDong({ ...dongMoi(), ma_dv: 'X', so_luong: '0' }, 1)).toMatch(/Dòng 2.*lớn hơn 0/);
    expect(kiemDong({ ...dongMoi(), ma_dv: 'X', so_luong: '1,005' }, 0)).toMatch(/hai chữ số/);
    expect(kiemDong({ ...dongMoi(), ma_dv: 'X', so_luong: '1,5' }, 0)).toBeNull();
    expect(kiemDong({ ...dongMoi(), ma_dv: 'X', thoi_han_thang: '601' }, 0)).toMatch(/tháng/);
  });
  it('đơn cần ít nhất một dòng', () => {
    expect(kiemDongDon([])).toMatch(/ít nhất một/);
    expect(kiemDongDon(goc)).toBeNull();
  });
});

describe('đơn: dòng gửi lên', () => {
  it('không đổi thì dòng cũ chỉ có id và ma_dv, và không gửi dong', () => {
    expect(thanhDong(goc, goc)).toEqual([
      { id: 'a', ma_dv: 'PL04' },
      { id: 'b', ma_dv: 'KT01' },
    ]);
    expect(dongDaDoi(goc, goc)).toBe(false);
    const d = tuDon(undefined, 'u1');
    expect(bodySua(d, d, goc, goc)).toEqual({});
  });
  it('đổi giá một dòng: chỉ trường đó, giữ id', () => {
    const moi = [{ ...goc[0]!, don_gia: '1.200.000' }, goc[1]!];
    expect(thanhDong(moi, goc)[0]).toEqual({ id: 'a', ma_dv: 'PL04', don_gia: 1200000 });
    expect(dongDaDoi(moi, goc)).toBe(true);
  });
  it('xóa dòng (không gửi dòng đó) và thêm dòng mới', () => {
    const moi = [goc[0]!, { ...dongMoi(), ma_dv: 'KT02', don_gia: '300000', so_luong: '1,5' }];
    expect(dongDaDoi(moi, goc)).toBe(true);
    expect(thanhDong(moi, goc)).toEqual([
      { id: 'a', ma_dv: 'PL04' },
      { ma_dv: 'KT02', so_luong: 1.5, don_gia: 300000 },
    ]);
  });
  it('đổi dịch vụ trên dòng cũ là thay đổi', () => {
    expect(dongDaDoi([{ ...goc[0]!, ma_dv: 'KT09' }, goc[1]!], goc)).toBe(true);
  });
});

describe('đơn: đầu đơn', () => {
  it('PATCH chỉ trường đã đổi, kèm dong khi dòng đổi', () => {
    const g = tuDon(undefined, 'u1');
    const body = bodySua(
      { ...g, ghi_chu: 'x', ma_van_don: '' },
      g,
      [{ ...goc[0]!, so_luong: '3' }, goc[1]!],
      goc,
    );
    expect(body.ghi_chu).toBe('x');
    expect('ma_van_don' in body).toBe(false);
    expect(body.dong?.[0]).toEqual({ id: 'a', ma_dv: 'PL04', so_luong: 3 });
  });
  it('tạo: bỏ trường trống', () => {
    expect(dauKhiTao({ ...tuDon(undefined, 'u1'), ghi_chu: 'g' })).toEqual({
      nguoi_phu_trach: 'u1',
      ghi_chu: 'g',
    });
  });
  it('tạm tính chưa VAT', () => {
    expect(tamTinhChuaVat(goc)).toBe(2 * 1000000 + 2 * 500000);
  });
});

describe('đơn: số lượng, đơn giá kiểm chặt, khóa dòng mới', () => {
  it('đơn giá âm, thập phân, chữ bị chặn', () => {
    for (const x of ['-5.000.000', '12.5', 'abc']) {
      expect(kiemDong({ ...dongMoi(), ma_dv: 'X', don_gia: x }, 0), x).toMatch(/đơn giá/);
    }
    expect(kiemDong({ ...dongMoi(), ma_dv: 'X', don_gia: '5.000.000 ₫' }, 0)).toBeNull();
    expect(kiemDong({ ...dongMoi(), ma_dv: 'X', don_gia: '' }, 0)).toBeNull();
  });
  it('số lượng "1.000" mơ hồ bị từ chối; "1,5" và "2" qua', () => {
    expect(docSo('1.000')).toBeUndefined();
    expect(docSo('1,5')).toBe(1.5);
    expect(docSo('2')).toBe(2);
    expect(docSo('-1')).toBeUndefined();
    expect(kiemDong({ ...dongMoi(), ma_dv: 'X', so_luong: '1.000' }, 0)).toMatch(/không hợp lệ/);
  });
  it('khóa dòng mới không trùng', () => {
    expect(dongMoi().khoa).not.toBe(dongMoi().khoa);
  });
});
