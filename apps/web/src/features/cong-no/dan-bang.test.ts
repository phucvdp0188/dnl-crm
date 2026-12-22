import { describe, expect, it } from 'vitest';
import { chuoiO, docBangChu, docBangKe, docNoCu } from './dan-bang';

describe('dán bảng từ Excel', () => {
  it('nhận tab, CSV và tiêu đề tiếng Việt; giữ số 0 đầu', () => {
    const tab = docNoCu(
      docBangChu('Mã số thuế\tSố tiền\tKỳ\tCột lạ\n0100000001\t1.200.000\tQ4/2024\tx\n\n'),
    );
    expect(tab).toEqual({
      loi: null,
      dong: [{ mst: '0100000001', so_tien: '1.200.000', ky: 'Q4/2024' }],
    });
    const csv = docNoCu(docBangChu('\uFEFFma_khach;so_tien;da_thu\nKH0001;500;\n'));
    expect(csv).toEqual({ loi: null, dong: [{ ma_khach: 'KH0001', so_tien: '500' }] });
  });

  it('báo thiếu cột, chỉ tiêu đề, ô quá dài', () => {
    expect(docNoCu(docBangChu('mst\tky\n1\t2024')).loi).toContain('số tiền');
    expect(docNoCu(docBangChu('so_tien\tky\n1\t2024')).loi).toContain('hoặc');
    expect(docNoCu(docBangChu('mst\tso_tien')).loi).toContain('tiêu đề');
    expect(docNoCu(docBangChu(`mst\tso_tien\n1\t${'x'.repeat(301)}`)).loi).toContain('Dòng 2');
    expect(docNoCu([]).loi).toBe('Chưa có dữ liệu.');
  });

  it('bảng kê: đổi ngày, tiền; dòng hỏng liệt kê riêng và giữ số dòng', () => {
    const r = docBangKe(
      docBangChu(
        'Ký hiệu\tSố hóa đơn\tNgày lập\tMST người mua\tTổng tiền thanh toán\n' +
          'C26TAA\t0000012\t05/12/2026\t0100000001\t1.100.000\n' +
          'C26TAA\t13\thôm qua\t\tabc\n',
      ),
    );
    expect(r.loi).toBeNull();
    if (r.loi !== null) return;
    expect(r.kq.dong).toEqual([
      {
        so: '0000012',
        ky_hieu: 'C26TAA',
        ngay: '2026-12-05',
        mst_nguoi_mua: '0100000001',
        tong_tien: 1100000,
      },
    ]);
    expect(r.kq.soDong).toEqual([2]);
    expect(r.kq.loi).toEqual([
      { so: 3, ly_do: 'ngày không đọc được; thiếu MST người mua; tổng tiền không đọc được' },
    ]);
  });

  it('ô Excel: ngày, công thức, chữ định dạng', () => {
    expect(chuoiO(new Date(Date.UTC(2026, 11, 5)))).toBe('2026-12-05');
    expect(chuoiO({ formula: 'A1', result: 1500 })).toBe('1500');
    expect(chuoiO({ richText: [{ text: 'a' }, { text: 'b' }] })).toBe('ab');
    expect(chuoiO({ text: 'link', hyperlink: 'x' })).toBe('link');
    expect(chuoiO(null)).toBe('');
  });
});
