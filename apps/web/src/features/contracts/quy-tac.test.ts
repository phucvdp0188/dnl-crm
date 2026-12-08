import { describe, expect, it } from 'vitest';
import type { S } from '../../lib/kieu';
import {
  bodySua,
  coTheKichHoat,
  coTheSua,
  coTheThanhLy,
  kiemSua,
  kiemThanhLy,
  thanhBody,
  tuHopDong,
} from './quy-tac';

const hd = {
  so_hd: '001/2026/HĐDV-DNL',
  loai_hd: 'dich_vu_ke_toan',
  mau_vb: null,
  xet_rang: null,
  ngay_ky: '2026-03-01',
  tu_ngay: '2026-03-01',
  den_ngay: '2027-02-28',
  gia_tri: 12000000,
  link_file: null,
  link_ban_ky: null,
  ghi_chu: null,
} as unknown as S['Contract'];

describe('hợp đồng: quy tắc nút', () => {
  it('kích hoạt chỉ khi Nháp, thanh lý chưa thanh lý', () => {
    expect(coTheKichHoat('nhap')).toBe(true);
    expect(coTheKichHoat('hieu_luc')).toBe(false);
    expect(coTheThanhLy('hieu_luc')).toBe(true);
    expect(coTheThanhLy('thanh_ly')).toBe(false);
    expect(coTheSua('thanh_ly')).toBe(false);
    expect(coTheSua('nhap')).toBe(true);
  });
});

describe('hợp đồng: body', () => {
  it('không đổi gì thì body rỗng', () => {
    const g = tuHopDong(hd);
    expect(bodySua(g, g)).toEqual({});
  });
  it('chỉ gửi trường đã đổi; ô trống thành null; tiền thành số', () => {
    const g = tuHopDong(hd);
    expect(bodySua({ ...g, ghi_chu: ' ', gia_tri: '13.000.000 ₫', so_hd: '002' }, g)).toEqual({
      gia_tri: 13000000,
      so_hd: '002',
    });
    expect(bodySua({ ...g, so_hd: '' }, g)).toEqual({ so_hd: null });
    expect(thanhBody(g).gia_tri).toBe(12000000);
  });
});

describe('hợp đồng: kiểm trước khi gửi', () => {
  it('từ ngày sau đến ngày', () => {
    expect(kiemSua({ ...tuHopDong(hd), tu_ngay: '2027-03-01' })).toMatch(/Từ ngày/);
    expect(kiemSua(tuHopDong(hd))).toBeNull();
  });
  it('thanh lý cần lý do và ngày không trước ngày ký', () => {
    expect(kiemThanhLy({ ngay: '', lyDo: ' ' }, '2026-03-01')).toMatch(/lý do/);
    expect(kiemThanhLy({ ngay: '2026-02-01', lyDo: 'x' }, '2026-03-01')).toMatch(/trước ngày ký/);
    expect(kiemThanhLy({ ngay: '', lyDo: 'x' }, '2026-03-01')).toBeNull();
    expect(kiemThanhLy({ ngay: '2026-04-01', lyDo: 'x' }, null)).toBeNull();
  });
});
