import { describe, expect, it } from 'vitest';
import { day_thang } from './dai-thang.js';
import { chu_so_hoa_don, chuan_so_hoa_don, ghep_bang_ke } from './hoa-don-dau-ra.js';
import { khoa_no_cu, phan_tich_no_cu } from './no-cu.js';
import { dung_thu_gia_han } from './mau-thu-gia-han.js';

const khach = [
  { id: 'k1', code: 'KH0001', ten: 'Công ty TNHH ABC', mst: '0123456789' },
  { id: 'k2', code: 'KH0002', ten: 'Công ty Alpha', mst: null },
  { id: 'k3', code: 'KH0003', ten: 'Alpha TNHH', mst: null },
];

describe('phan_tich_no_cu', () => {
  const chay = (dong: object[], da_co = new Set<string>()) =>
    phan_tich_no_cu({ dong, khach, da_co, hom_nay: '2026-12-22' });

  it('khớp theo mã, MST, tên; kỳ nhiều dạng; tiền chuỗi', () => {
    const r = chay([
      { ma_khach: 'kh0001', ky: 'Q4/2024', so_tien: '1.200.000' },
      { mst: '0123456789', ky: '12/2024', so_tien: 500000, da_thu: 100000 },
      { ten_khach: 'ABC', ky: 2024, so_tien: 1 },
    ]);
    expect(r.dong.map((d) => d.trang_thai)).toEqual(['moi', 'moi', 'moi']);
    expect(r.dong.map((d) => d.khop_theo)).toEqual(['ma', 'mst', 'ten']);
    expect(r.dong.map((d) => d.ky)).toEqual(['2024-Q4', '2024-12', '2024']);
    expect(r.so_moi).toBe(3);
    expect(r.tong_con_lai_moi).toBe(1_200_000 + 400_000 + 1);
  });

  it('chạy lại: dòng đã có là da_co, trùng trong file là trung_file', () => {
    const da_co = new Set([khoa_no_cu('k1', '2024-12', 500000)]);
    const r = chay(
      [
        { ma_khach: 'KH0001', ky: '2024-12', so_tien: 500000 },
        { ma_khach: 'KH0001', ky: '2024-11', so_tien: 700000 },
        { ma_khach: 'KH0001', ky: '2024-11', so_tien: 700000 },
      ],
      da_co,
    );
    expect(r.dong.map((d) => d.trang_thai)).toEqual(['da_co', 'moi', 'trung_file']);
  });

  it('báo lỗi từng dòng, kỳ mặc định là năm trước', () => {
    const r = chay([
      { ten_khach: 'Công ty Alpha', so_tien: 1 },
      { ten_khach: 'Không có', so_tien: 1 },
      { ma_khach: 'KH0001', ky: 'abc', so_tien: 1 },
      { ma_khach: 'KH0001', so_tien: 0 },
      { ma_khach: 'KH0001', so_tien: 10, da_thu: 11 },
      {},
    ]);
    expect(r.dong.map((d) => d.loi)).toEqual([
      'Trùng tên 2 khách – ghi thêm MST hoặc mã khách',
      'Chưa có khách này trong app',
      'Kỳ "abc" không hiểu được',
      'Số tiền không hợp lệ',
      'Số đã thu không hợp lệ',
      'Thiếu tên, MST hoặc mã khách',
    ]);
    expect(r.ky_mac_dinh).toBe('2025');
    expect(r.so_loi).toBe(6);
  });
});

describe('day_thang', () => {
  it('dãy liền nhau, đảo thứ tự, qua năm', () => {
    expect(day_thang('2026-11', '2027-01', '2027-02')).toEqual(['2026-11', '2026-12', '2027-01']);
    expect(day_thang('2026-03', '2026-01', '2026-12')).toEqual(['2026-01', '2026-02', '2026-03']);
  });
  it('chặn tương lai, quá 36 tháng, sai dạng', () => {
    expect(() => day_thang('2026-01', '2026-13', '2026-12')).toThrow();
    expect(() => day_thang('2026-01', '2027-01', '2026-12')).toThrow(/tháng hiện tại/);
    expect(() => day_thang('2020-01', '2023-02', '2026-12')).toThrow(/36/);
    expect(day_thang('2020-01', '2022-12', '2026-12')).toHaveLength(36);
  });
});

describe('hóa đơn đầu ra', () => {
  it('chuẩn hóa số và ký hiệu', () => {
    expect(chuan_so_hoa_don('0000063')).toBe('63');
    expect(chu_so_hoa_don('1C26TDN', '63')).toBe('1C26TDN – 63');
  });
  const uv = [
    {
      loai: 'CN' as const,
      id: 'a',
      khach_hang_id: 'k1',
      mst: '0123456789',
      ngay: '2026-09-01',
      tong_tien: 1000,
      da_co_so: false,
    },
    {
      loai: 'CN' as const,
      id: 'b',
      khach_hang_id: 'k1',
      mst: '0123456789',
      ngay: '2026-10-01',
      tong_tien: 1000,
      da_co_so: false,
    },
    {
      loai: 'DH' as const,
      id: 'd',
      khach_hang_id: 'k1',
      mst: '0123456789',
      ngay: '2026-10-05',
      tong_tien: 2000,
      da_co_so: false,
    },
    {
      loai: 'CN' as const,
      id: 'c',
      khach_hang_id: 'k1',
      mst: '0123456789',
      ngay: '2026-08-01',
      tong_tien: 3000,
      da_co_so: true,
    },
  ];
  it('kỳ cũ nhất trước, mỗi khoản dùng một lần, rồi đơn hàng', () => {
    const r = ghep_bang_ke(
      [
        { stt: 1, so: '1', ngay: '2026-10-20', mst_nguoi_mua: '0123456789', tong_tien: 1000 },
        { stt: 2, so: '2', ngay: '2026-10-21', mst_nguoi_mua: '0123456789', tong_tien: 1000 },
        { stt: 3, so: '3', ngay: '2026-10-22', mst_nguoi_mua: '0123456789', tong_tien: 1000 },
        { stt: 4, so: '4', ngay: '2026-10-22', mst_nguoi_mua: '0123456789', tong_tien: 2000 },
        { stt: 5, so: '5', ngay: '2026-10-22', mst_nguoi_mua: '0123456789', tong_tien: 3000 },
        { stt: 6, so: '', ngay: '2026-10-22', mst_nguoi_mua: '0123456789', tong_tien: 3000 },
      ],
      uv,
    );
    expect(r.map((x) => [x.trang_thai, x.id])).toEqual([
      ['khop', 'a'],
      ['khop', 'b'],
      ['khong_khop', null],
      ['khop', 'd'],
      ['da_ghi', 'c'],
      ['loi', null],
    ]);
  });
});

describe('dung_thu_gia_han', () => {
  it('nêu số ngày còn lại và lời nhắn', () => {
    const t = dung_thu_gia_han({
      ten_khach: 'ABC',
      ten_dich_vu: 'Chữ ký số',
      den_ngay: '2027-01-05',
      con_lai_ngay: 10,
      loi_nhan: 'Gọi 0900',
      ten_cong_ty: 'DNL',
    });
    expect(t.tieu_de).toBe('Nhắc gia hạn Chữ ký số');
    expect(t.noi_dung).toContain('sẽ hết hạn ngày 05/01/2027 (còn 10 ngày)');
    expect(t.noi_dung).toContain('Gọi 0900');
    expect(
      dung_thu_gia_han({
        ten_khach: 'A',
        ten_dich_vu: 'X',
        den_ngay: '2026-01-01',
        con_lai_ngay: -3,
        ten_cong_ty: 'D',
      }).noi_dung,
    ).toContain('đã hết hạn từ 01/01/2026');
  });
});
