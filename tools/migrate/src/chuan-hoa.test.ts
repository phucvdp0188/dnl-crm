import { describe, expect, it } from 'vitest';
import {
  chuan_chuoi_so,
  chuan_co_khong,
  chuan_ky_thang,
  chuan_ky_thu,
  chuan_mat_khau,
  chuan_ngay,
  chuan_so,
  chuan_so_nguyen,
  chuan_thoi_diem,
  chuan_tien,
  loai_ky_thu,
  ngay_dau_ky,
  quy_cua_thang,
  salt_hop_le,
  tach_danh_sach,
} from './chuan-hoa.js';

describe('ngày', () => {
  it.each([
    ['2025-03-07', '2025-03-07'],
    ['2025-3-7', '2025-03-07'],
    ['2025-03-07 14:05:09', '2025-03-07'],
    ['07/03/2025', '2025-03-07'],
    ['7/3/2025 08:00:00', '2025-03-07'],
    ['2024-02-29', '2024-02-29'],
  ])('%s → %s', (vao, ra) => expect(chuan_ngay(vao).gia_tri).toBe(ra));

  it.each(['31/02/2025', '2025-02-30', '2023-02-29', 'hôm qua', '45123', '1899-12-31'])(
    '%s không hợp lệ',
    (vao) => expect(chuan_ngay(vao).gia_tri).toBeUndefined(),
  );

  it('trống → null', () => expect(chuan_ngay('  ').gia_tri).toBeNull());
});

describe('thời điểm (giờ Việt Nam)', () => {
  it('nowStr_ → ISO +07:00', () => {
    expect(chuan_thoi_diem('2025-12-31 23:59:58').gia_tri).toBe('2025-12-31T23:59:58+07:00');
  });
  it('chỉ có ngày → 00:00 giờ VN', () => {
    expect(chuan_thoi_diem('2025-01-02').gia_tri).toBe('2025-01-02T00:00:00+07:00');
  });
  it('giờ sai', () => expect(chuan_thoi_diem('2025-01-02 25:00:00').gia_tri).toBeUndefined());
});

describe('số và tiền', () => {
  it.each([
    ['1,500,000', '1500000', undefined],
    ['1.500.000', '1500000', 'so_dau_cham_nghin'],
    [' 2 000 ', '2000', undefined],
    ['-300', '-300', undefined],
    ['007', '7', undefined],
  ])('%s → %s', (vao, ra, cb) => {
    const r = chuan_so(vao);
    expect(r.gia_tri).toBe(ra);
    expect(r.canh_bao).toBe(cb);
  });

  it('chữ → không đọc được', () => expect(chuan_so('một triệu').gia_tri).toBeUndefined());

  it('tiền lẻ làm tròn nửa lên và cảnh báo', () => {
    expect(chuan_tien('1000.5')).toEqual({ gia_tri: '1001', canh_bao: 'tien_co_phan_le' });
    expect(chuan_tien('1000.4')).toEqual({ gia_tri: '1000', canh_bao: 'tien_co_phan_le' });
    expect(chuan_tien('-1000.5')).toEqual({ gia_tri: '-1001', canh_bao: 'tien_co_phan_le' });
    expect(chuan_tien('1000.00').gia_tri).toBe('1000');
  });

  it('tiền lớn không mất chính xác', () => {
    expect(chuan_tien('123456789012345678').gia_tri).toBe('123456789012345678');
  });

  it('số nguyên', () => {
    expect(chuan_so_nguyen('12').gia_tri).toBe(12);
    expect(chuan_so_nguyen('2.5')).toEqual({ gia_tri: 3, canh_bao: 'so_nguyen_co_phan_le' });
  });
});

describe('MST, SĐT, CCCD giữ số 0 đầu', () => {
  it.each([
    ['mst', '0101234567', '0101234567', undefined],
    ['mst', '0101234567-001', '0101234567-001', undefined],
    ['mst', '101234567', '0101234567', 'mst_dem_so_0'],
    ['mst', '0101234567001', '0101234567-001', 'mst_them_gach'],
    ['mst', '001234567890', '001234567890', undefined],
    ['mst', 'abc', 'abc', 'mst_sai_dinh_dang'],
    ['sdt', '0912345678', '0912345678', undefined],
    ['sdt', '0912.345.678', '0912345678', undefined],
    ['sdt', '912345678', '0912345678', 'sdt_dem_so_0'],
    ['sdt', '+84912345678', '0912345678', 'sdt_bo_84'],
    ['sdt', '9.12345678E+08', '9.12345678E+08', 'sdt_dang_so_mu'],
    ['cccd', '001234567890', '001234567890', undefined],
    ['cccd', '01234567890', '001234567890', 'cccd_dem_so_0'],
    ['cccd', '123456789', '123456789', undefined],
  ] as const)('%s %s → %s', (loai, vao, ra, cb) => {
    const r = chuan_chuoi_so(vao, loai);
    expect(r.gia_tri).toBe(ra);
    expect(r.canh_bao).toBe(cb);
  });
});

describe('khác', () => {
  it('Có/Không', () => {
    expect(chuan_co_khong('Có', null).gia_tri).toBe(true);
    expect(chuan_co_khong('Có'.normalize('NFD'), null).gia_tri).toBe(true);
    expect(chuan_co_khong('Không', true).gia_tri).toBe(false);
    expect(chuan_co_khong('', true).gia_tri).toBe(true);
    expect(chuan_co_khong('', null).gia_tri).toBeNull();
    expect(chuan_co_khong('x', null).gia_tri).toBeUndefined();
  });

  it('danh sách mã như cv_list_', () => {
    expect(tach_danh_sach('ND001, ND002;ND003  ND001')).toEqual(['ND001', 'ND002', 'ND003']);
  });

  it('hash và salt mật khẩu cũ', () => {
    const h = 'a'.repeat(64);
    expect(chuan_mat_khau(`pbkdf2$3000$${h}`)).toEqual({
      hash: `pbkdf2$3000$${h}`,
      algo: 'legacy_pbkdf2',
    });
    expect(chuan_mat_khau(h)).toEqual({ hash: h, algo: 'legacy_sha256' });
    expect(chuan_mat_khau('')).toBeNull();
    expect(chuan_mat_khau('plain')).toBeUndefined();
    expect(salt_hop_le('a1b2c3d4e5f60718')).toBe(true);
    expect(salt_hop_le('1.23456789012346E+15')).toBe(false);
  });
});

describe('kỳ của công nợ (S7-CN)', () => {
  it.each([
    ['2026-05', '2026-05', undefined],
    ['2026-5', '2026-05', 'ky_dem_so_0'],
    ['2026-Q2', '2026-Q2', undefined],
    ['2026Q2', '2026-Q2', 'ky_khac_dang'],
    ['2026', '2026', undefined],
    ['12/2024', '2024-12', 'ky_khac_dang'],
    ['Q4/2024', '2024-Q4', 'ky_khac_dang'],
    ['Quý 4/2024', '2024-Q4', 'ky_khac_dang'],
    ['năm 2024', '2024', 'ky_khac_dang'],
  ])('chuan_ky_thu(%s) = %s', (vao, ra, canh_bao) => {
    const r = chuan_ky_thu(vao);
    expect(r.gia_tri).toBe(ra);
    expect(r.canh_bao).toBe(canh_bao);
  });

  it('ô trống → null (không phải lỗi)', () => expect(chuan_ky_thu('').gia_tri).toBeNull());

  it.each(['thang 13/2026', '2026-13', '2026-Q5', 'quý sau'])(
    'chuan_ky_thu(%s) không đọc được',
    (vao) => expect(chuan_ky_thu(vao).gia_tri).toBeUndefined(),
  );

  it('chuan_ky_thang chỉ nhận kỳ tháng', () => {
    expect(chuan_ky_thang('12/2024').gia_tri).toBe('2024-12');
    expect(chuan_ky_thang('2026-Q2').gia_tri).toBeUndefined();
    expect(chuan_ky_thang('2026').gia_tri).toBeUndefined();
  });

  it.each([
    ['2026-05', 'thang', '2026-05-01'],
    ['2026-Q1', 'quy', '2026-01-01'],
    ['2026-Q2', 'quy', '2026-04-01'],
    ['2026-Q4', 'quy', '2026-10-01'],
    ['2026', 'nam', '2026-01-01'],
  ])('loai_ky_thu/ngay_dau_ky(%s)', (ky, loai, dau) => {
    expect(loai_ky_thu(ky)).toBe(loai);
    expect(ngay_dau_ky(ky)).toBe(dau);
  });

  it('quy_cua_thang', () => {
    expect(quy_cua_thang('2026-05')).toBe('2026-Q2');
    expect(quy_cua_thang('2026-12')).toBe('2026-Q4');
    expect(() => quy_cua_thang('2026-Q2')).toThrow(RangeError);
  });
});
