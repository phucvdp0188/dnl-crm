import { describe, expect, it } from 'vitest';
import {
  doc_giam_gia_quy,
  kiem_cau_hinh_bac_thang,
  phu_thu_xnk,
  ty_le_phu_thu_xnk,
  type DongBacThang,
} from './phi-dinh-ky.js';

function bac(p: Partial<DongBacThang> & { tu_so_hd: number }): DongBacThang {
  return { ma_dv: 'KT01', den_so_hd: null, muc_phi: 1_000_000, ...p };
}

describe('kiem_cau_hinh_bac_thang (Q2, Q5)', () => {
  const ma = (ds: DongBacThang[], chu_ky?: string | null) =>
    kiem_cau_hinh_bac_thang(ds, chu_ky).map((x) => x.ma);

  it('khung đúng không có lỗi', () => {
    expect(
      ma([
        bac({ tu_so_hd: 0, den_so_hd: 0, chi_khi_khong_hd: true, muc_phi: 500_000 }),
        bac({ tu_so_hd: 1, den_so_hd: 20 }),
        bac({ tu_so_hd: 21, den_so_hd: 50 }),
        bac({ tu_so_hd: 51, den_so_hd: null, moi_them_hd: 5, phi_them: 400_000 }),
      ]),
    ).toEqual([]);
  });

  it('khung rỗng chỉ báo lỗi chu kỳ', () => {
    expect(ma([])).toEqual([]);
    expect(ma([], 'nam')).toEqual(['chu_ky_nam_khong_tinh_duoc']);
  });

  it('chu kỳ năm luôn bị chặn (Q5)', () => {
    expect(ma([bac({ tu_so_hd: 0 })], 'nam')).toContain('chu_ky_nam_khong_tinh_duoc');
    expect(ma([bac({ tu_so_hd: 0 })], 'quy')).not.toContain('chu_ky_nam_khong_tinh_duoc');
  });

  it('không phủ từ 0', () => {
    expect(ma([bac({ tu_so_hd: 5, den_so_hd: 10 })])).toContain('khong_phu_tu_0');
    // Có bậc "không có hóa đơn" thì bậc dương được bắt đầu từ 1.
    expect(
      ma([
        bac({ tu_so_hd: 0, den_so_hd: 0, chi_khi_khong_hd: true }),
        bac({ tu_so_hd: 1, den_so_hd: 10 }),
      ]),
    ).not.toContain('khong_phu_tu_0');
    expect(
      ma([
        bac({ tu_so_hd: 0, den_so_hd: 0, chi_khi_khong_hd: true }),
        bac({ tu_so_hd: 2, den_so_hd: 10 }),
      ]),
    ).toContain('khong_phu_tu_0');
  });

  it('đến nhỏ hơn từ', () => {
    expect(ma([bac({ tu_so_hd: 10, den_so_hd: 5 })])).toContain('den_nho_hon_tu');
  });

  it('phí thêm mà thiếu bước, hoặc bước mà thiếu phí', () => {
    expect(ma([bac({ tu_so_hd: 0, phi_them: 400_000 })])).toContain('phi_them_thieu_buoc');
    expect(ma([bac({ tu_so_hd: 0, moi_them_hd: 5 })])).toContain('phi_them_thieu_buoc');
    expect(ma([bac({ tu_so_hd: 0, moi_them_hd: 5, phi_them: 400_000 })])).not.toContain(
      'phi_them_thieu_buoc',
    );
  });

  it('nhiều bậc "trở lên"', () => {
    expect(ma([bac({ tu_so_hd: 0 }), bac({ tu_so_hd: 10 })])).toContain('nhieu_bac_tro_len');
  });

  it('chồng lấn và lỗ hổng', () => {
    expect(
      ma([bac({ tu_so_hd: 0, den_so_hd: 20 }), bac({ tu_so_hd: 15, den_so_hd: 50 })]),
    ).toContain('chong_lan');
    expect(
      ma([bac({ tu_so_hd: 0, den_so_hd: 20 }), bac({ tu_so_hd: 30, den_so_hd: 50 })]),
    ).toContain('lo_hong');
    expect(ma([bac({ tu_so_hd: 0, den_so_hd: 20 }), bac({ tu_so_hd: 21, den_so_hd: 50 })])).toEqual(
      [],
    );
    // Bậc "trở lên" ở giữa thì không xét tiếp phần sau nó.
    expect(
      ma([bac({ tu_so_hd: 0, den_so_hd: null }), bac({ tu_so_hd: 30, den_so_hd: 50 })]),
    ).toEqual([]);
  });
});

describe('phụ thu XNK', () => {
  it('phụ thu riêng của khách thắng mặc định; 0 nghĩa là miễn (Q7)', () => {
    expect(ty_le_phu_thu_xnk({ id: 'KH1', phu_thu_xnk: 110 }, { phu_thu_xnk_mac_dinh: 1000 })).toBe(
      110,
    );
    expect(ty_le_phu_thu_xnk({ id: 'KH1', phu_thu_xnk: 0 }, { phu_thu_xnk_mac_dinh: 1000 })).toBe(
      0,
    );
    expect(
      ty_le_phu_thu_xnk({ id: 'KH1', phu_thu_xnk: null }, { phu_thu_xnk_mac_dinh: 1000 }),
    ).toBe(1000);
    expect(ty_le_phu_thu_xnk({ id: 'KH1' })).toBe(0);
    expect(ty_le_phu_thu_xnk({ id: 'KH1', phu_thu_xnk: -5 })).toBe(0);
    expect(ty_le_phu_thu_xnk({ id: 'KH1' }, { phu_thu_xnk_mac_dinh: null })).toBe(0);
  });

  it('tiền phụ thu làm tròn về đồng', () => {
    expect(phu_thu_xnk(1_000_000, 1000)).toBe(100_000);
    expect(phu_thu_xnk(1_234_567, 110)).toBe(13_580);
    expect(phu_thu_xnk(1_000_000, 0)).toBe(0);
  });
});

describe('doc_giam_gia_quy', () => {
  it('phần trăm, số tiền, chuỗi lạ và trống', () => {
    expect(doc_giam_gia_quy('5%')).toEqual({ loai: 'phan_tram', gia_tri: 500 });
    expect(doc_giam_gia_quy('5,5%')).toEqual({ loai: 'phan_tram', gia_tri: 550 });
    expect(doc_giam_gia_quy('250.000 đ')).toEqual({ loai: 'tien', gia_tri: 250_000 });
    expect(doc_giam_gia_quy('900000')).toEqual({ loai: 'tien', gia_tri: 900_000 });
    // 🐞 hệ cũ: chỉ giữ chữ số nên "1,5tr" thành 15 đồng.
    expect(doc_giam_gia_quy('1,5tr')).toEqual({ loai: 'tien', gia_tri: 15 });
    expect(doc_giam_gia_quy('')).toBeNull();
    expect(doc_giam_gia_quy(null)).toBeNull();
    expect(doc_giam_gia_quy('0%')).toBeNull();
    expect(doc_giam_gia_quy('rác')).toBeNull();
  });
});
