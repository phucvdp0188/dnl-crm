import { describe, expect, it } from 'vitest';
import { dongBaoHiem, dongGoi, dongNoThue, docNgay, docTab, mauMuc } from './quy-tac';

describe('docNgay', () => {
  it('nhận yyyy-MM-dd và dd/MM/yyyy, từ chối ngày không có thật', () => {
    expect(docNgay('2026-03-05')).toBe('2026-03-05');
    expect(docNgay('5/3/2026')).toBe('2026-03-05');
    expect(docNgay('31/02/2026')).toBe('loi');
    expect(docNgay('abc')).toBe('loi');
    expect(docNgay('')).toBeNull();
  });
});

describe('dongNoThue', () => {
  const ok = { ma_khach: 'KH0001', loai_thue: 'GTGT', ky: '2026-Q3', so_phai_nop: '12.000.000' };
  it('nhận nhãn không phân biệt hoa thường và tiền có dấu chấm ngăn nghìn', () => {
    const r = dongNoThue(ok);
    expect(r.loi).toEqual([]);
    expect(r.body).toEqual({ loai_thue: 'gtgt', ky: '2026-Q3', so_phai_nop: 12_000_000 });
  });
  it('báo lỗi từng cột, không dựng body', () => {
    const r = dongNoThue({ ma_khach: '', loai_thue: 'xyz', ky: '2026-13', so_phai_nop: '-5' });
    expect(r.body).toBeNull();
    expect(r.loi.join('|')).toMatch(/ma_khach/);
    expect(r.loi.join('|')).toMatch(/loai_thue/);
    expect(r.loi.join('|')).toMatch(/ky/);
    expect(r.loi.join('|')).toMatch(/so_phai_nop/);
  });
  it('chỉ gửi trường có giá trị', () => {
    const r = dongNoThue({ ...ok, so_da_nop: '0', han_nop: '30/10/2026', ghi_chu: ' x ' });
    expect(r.body).toMatchObject({ so_da_nop: 0, han_nop: '2026-10-30', ghi_chu: 'x' });
  });
});

describe('dongBaoHiem', () => {
  it('kỳ phải là năm-tháng, khoản tùy chọn', () => {
    expect(dongBaoHiem({ ma_khach: 'KH1', ky: '2026-11', so_phai_nop: '100' }).body).toEqual({
      ky: '2026-11',
      so_phai_nop: 100,
    });
    expect(dongBaoHiem({ ma_khach: 'KH1', ky: '2026-Q3', so_phai_nop: '100' }).body).toBeNull();
  });
  it('đọc các trường số tùy chọn', () => {
    const r = dongBaoHiem({
      ma_khach: 'KH1',
      ky: '2026-11',
      khoan: 'Kinh phí công đoàn',
      so_phai_nop: '1',
      so_lao_dong: '5',
      tien_lai: '10',
    });
    expect(r.body).toMatchObject({ khoan: 'kinh_phi_cong_doan', so_lao_dong: 5, tien_lai: 10 });
  });
});

describe('dongGoi', () => {
  it('số trong gói từ 1 và ngày mua bắt buộc', () => {
    expect(dongGoi({ ma_khach: 'KH1', goi_so_luong: '0', ngay_mua: '' }).body).toBeNull();
    expect(dongGoi({ ma_khach: 'KH1', goi_so_luong: '500', ngay_mua: '2026-01-15' }).body).toEqual({
      goi_so_luong: 500,
      ngay_mua: '2026-01-15',
    });
  });
});

describe('tab và nhãn', () => {
  it('tab lạ rơi về chứng từ', () => {
    expect(docTab('khong-co')).toBe('chung-tu');
    expect(docTab('no-thue')).toBe('no-thue');
  });
  it('mức cảnh báo gói hóa đơn', () => {
    expect(mauMuc('het_so')).toBe('xau');
    expect(mauMuc('duoi_50')).toBe('canh');
    expect(mauMuc('con_du')).toBe('tot');
    expect(mauMuc(null)).toBe('thuong');
  });
});
