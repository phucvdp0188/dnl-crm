import { describe, expect, it } from 'vitest';
import {
  bodySuaDoiTac,
  bodySuaNguoiGt,
  bodyTaoDoiTac,
  bodyTaoNguoiGt,
  docTienCoDau,
  docTyLe,
  kiemChot,
  kiemNguoiGt,
  kiemPhieu,
  thanhChot,
  tuDoiTac,
  tuNguoiGt,
} from './quy-tac';

describe('đọc số', () => {
  it('tiền có dấu', () => {
    expect(docTienCoDau('')).toBeNull();
    expect(docTienCoDau('1.200.000')).toBe(1_200_000);
    expect(docTienCoDau('-20.000')).toBe(-20_000);
    expect(docTienCoDau('-')).toBeUndefined();
    expect(docTienCoDau('12.5')).toBeUndefined();
  });

  it('tỷ lệ 0–100', () => {
    expect(docTyLe('7,5')).toBe(7.5);
    expect(docTyLe('100')).toBe(100);
    expect(docTyLe('101')).toBeUndefined();
    expect(docTyLe('abc')).toBeUndefined();
    expect(docTyLe('')).toBeNull();
  });
});

describe('đối tác', () => {
  it('tạo: bỏ trường trống, nợ đầu kỳ mặc định 0', () => {
    expect(bodyTaoDoiTac({ ...tuDoiTac(), ten_dt: ' NCC A ' })).toEqual({
      ten_dt: 'NCC A',
      trang_thai: 'dang_hop_tac',
      cong_no_dau_ky: 0,
    });
  });

  it('sửa: chỉ gửi trường đã đổi, xóa được bằng null', () => {
    const goc = { ...tuDoiTac(), ten_dt: 'A', sdt: '0900000001', cong_no_dau_ky: '100' };
    expect(bodySuaDoiTac({ ...goc, sdt: '' }, goc)).toEqual({ sdt: null });
  });
});

describe('người giới thiệu', () => {
  const v = { ...tuNguoiGt(), ho_ten: 'B' };

  it('cách tính NCC thu cần mức', () => {
    expect(kiemNguoiGt({ ...v, hhgt_kieu: 'so_tien_moi_don' })).toMatch(/số tiền/);
    expect(kiemNguoiGt({ ...v, hhgt_kieu: 'gia_ncc_ban', hhgt_muc: '2,5' })).toBeNull();
    expect(kiemNguoiGt({ ...v, hhgt_kieu: 'khong_tinh' })).toBeNull();
  });

  it('tạo kèm cờ thêm vào danh bạ; đổi sang không tính thì bỏ mức', () => {
    expect(bodyTaoNguoiGt({ ...v, ty_le_hh: '7,5' }, true)).toEqual({
      ho_ten: 'B',
      trang_thai: 'dang_hop_tac',
      ty_le_hh: 7.5,
      them_lien_he: true,
    });
    const goc = { ...v, hhgt_kieu: 'gia_ncc_ban', hhgt_muc: '2' };
    expect(bodySuaNguoiGt({ ...goc, hhgt_kieu: 'khong_tinh' }, goc)).toEqual({
      hhgt_kieu: 'khong_tinh',
      hhgt_muc: null,
    });
  });
});

describe('phiếu và chốt kỳ', () => {
  it('phiếu cần số tiền và không ở tương lai', () => {
    const p = { so_tien: '1.000', ngay: '', hinh_thuc: 'chuyen_khoan', ghi_chu: '' };
    expect(kiemPhieu(p, '2026-01-01')).toBeNull();
    expect(kiemPhieu({ ...p, so_tien: '0' }, '2026-01-01')).toMatch(/số tiền/);
    expect(kiemPhieu({ ...p, ngay: '2026-01-02' }, '2026-01-01')).toMatch(/tương lai/);
  });

  it('điều chỉnh chỉ gửi khi chốt một người', () => {
    const c = { tu_ngay: '', den_ngay: '2026-08-31', ngt_code: '', dieu_chinh: '-5', ghi_chu: '' };
    expect(thanhChot(c)).toEqual({ den_ngay: '2026-08-31' });
    expect(thanhChot({ ...c, ngt_code: 'GT0001' })).toEqual({
      den_ngay: '2026-08-31',
      ngt_code: 'GT0001',
      dieu_chinh: -5,
    });
    expect(kiemChot({ ...c, tu_ngay: '2026-09-01' })).toMatch(/trước/);
  });
});
