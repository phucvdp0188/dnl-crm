import { describe, expect, it } from 'vitest';
import { menuTheoQuyen } from '../../components/menu';
import type { S } from '../../lib/kieu';
import {
  bangKetQua,
  kiemPhieu,
  nhapTuPhieu,
  PHIEU_MOI,
  thanhSua,
  thanhTao,
  thieuLyDo,
} from './quy-tac';
import { trangXuatLaiLo } from './xuat';

const phieu = {
  loai: 'thu',
  so_tien: 500_000,
  ngay_tt: '2026-12-01',
  hinh_thuc: 'chuyen_khoan',
  doi_tuong: 'khach_hang',
  ma_doi_tuong: 'KH001',
  ten_doi_tuong: 'Công ty Giả',
  khoan_muc: null,
  ghi_chu: 'cũ',
} as S['CashEntry'];
const goc = nhapTuPhieu(phieu);

describe('form phiếu', () => {
  it('chặn số tiền, ngày tương lai, thiếu mã đối tượng', () => {
    const v = { ...PHIEU_MOI, so_tien: '1.000' };
    expect(kiemPhieu(v, '2026-12-25')).toBeNull();
    expect(kiemPhieu({ ...v, so_tien: '0' }, '2026-12-25')).toBeTruthy();
    expect(kiemPhieu({ ...v, so_tien: '-5' }, '2026-12-25')).toBeTruthy();
    expect(kiemPhieu({ ...v, ngay: '2026-12-26' }, '2026-12-25')).toBeTruthy();
    expect(kiemPhieu({ ...v, doi_tuong: 'doi_tac' }, '2026-12-25')).toBeTruthy();
  });

  it('tạo phiếu: "Khác" gửi tên, không gửi mã', () => {
    const b = thanhTao({ ...PHIEU_MOI, so_tien: '1.200.000', ten_doi_tuong: ' Bưu điện ' });
    expect(b).toMatchObject({
      so_tien: 1_200_000,
      ngay: null,
      ma_doi_tuong: null,
      ten_doi_tuong: 'Bưu điện',
    });
  });

  it('sửa chỉ gửi trường đã đổi và theo mức sửa', () => {
    expect(thanhSua(goc, goc, 'du', '')).toEqual({});
    const v = { ...goc, loai: 'chi' as const, so_tien: '600.000', ghi_chu: 'mới' };
    expect(thanhSua(v, goc, 'du', '')).toEqual({ loai: 'chi', so_tien: 600_000, ghi_chu: 'mới' });
    expect(thanhSua(v, goc, 'tien', ' nhập nhầm ')).toEqual({
      so_tien: 600_000,
      ghi_chu: 'mới',
      ly_do: 'nhập nhầm',
    });
    expect(thanhSua(v, goc, 'ghi_chu', 'x')).toEqual({ ghi_chu: 'mới' });
    // Gõ lại cùng số tiền ở dạng khác không phải là đổi.
    expect(thanhSua({ ...goc, so_tien: '500.000' }, goc, 'tien', '')).toEqual({});
  });

  it('đổi đối tượng gửi đủ ba trường', () => {
    const v = { ...goc, doi_tuong: 'doi_tac' as const, ma_doi_tuong: 'DT001' };
    expect(thanhSua(v, goc, 'du', '')).toEqual({
      doi_tuong: 'doi_tac',
      ma_doi_tuong: 'DT001',
      ten_doi_tuong: null,
    });
  });

  it('cần lý do khi đổi tiền, ngày của phiếu gắn chứng từ', () => {
    expect(thieuLyDo({ so_tien: 1 }, true)).toBe(true);
    expect(thieuLyDo({ so_tien: 1, ly_do: 'a' }, true)).toBe(false);
    expect(thieuLyDo({ ghi_chu: 'a' }, true)).toBe(false);
    expect(thieuLyDo({ so_tien: 1 }, false)).toBe(false);
  });
});

describe('lãi lỗ', () => {
  const tong = (n: number) => ({
    dt: n,
    giam: 0,
    thuan: n,
    gv: 0,
    gop: n,
    cp: 40,
    ln: n - 40,
    thu: n,
    chi: 40,
    bien_ln: 60,
  });
  const d: S['ProfitLoss'] = {
    tu: '2026-10',
    den: '2026-10',
    thang: ['2026-10'],
    thang_so_sanh: ['2025-10'],
    kieu_so_sanh: 'nam',
    doanh_thu: [{ ten: 'Kế toán', thang: [100], tong: 100, so_sanh: 0 }],
    chi_phi: [{ ten: 'Thuê văn phòng', thang: [40], tong: 40, so_sanh: 40 }],
    theo_thang: [tong(100)],
    tong: tong(100),
    tong_so_sanh: tong(0),
    ghi_chu: '',
  };

  it('bảng kết quả và sheet Excel', () => {
    expect(bangKetQua(d).ket_qua.at(-1)).toMatchObject({ ten: 'Lãi (lỗ)', ky: 60, so_sanh: -40 });
    const [th, thang] = trangXuatLaiLo(d);
    expect(th!.hang.length).toBe(1 + 1 + 5 + 1 + 2 + 2);
    expect(thang!.hang[0]).toHaveLength(3);
  });
});

it('menu: Lãi lỗ cần một trong GIA_NHAP, DT_QL; Sổ thu chi cần CN_XEM', () => {
  const co = (q: string[]) => menuTheoQuyen(q).map((m) => m.href);
  expect(co(['GIA_NHAP'])).toContain('/profit-loss');
  expect(co(['DT_QL'])).toContain('/profit-loss');
  expect(co(['CN_XEM'])).not.toContain('/profit-loss');
  expect(co(['CN_XEM'])).toContain('/cash-entries');
  expect(co([])).not.toContain('/cash-entries');
});
