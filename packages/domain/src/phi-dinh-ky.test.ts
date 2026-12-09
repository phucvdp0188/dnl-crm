import { describe, expect, it } from 'vitest';
import {
  doc_giam_gia_quy,
  gia_co_dinh_dich_vu,
  han_thanh_toan,
  han_thu_quy,
  kiem_cau_hinh_bac_thang,
  phu_thu_xnk,
  ty_le_phu_thu_xnk,
  type DongBacThang,
  type DongGiaDichVu,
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

describe('thứ tự dòng cấu hình giá (ADR-007 `thu_tu`)', () => {
  const KHACH = { id: 'KH001', linh_vuc: 'thuong_mai' };
  const g = (p: Partial<DongGiaDichVu> & { don_gia: number }): DongGiaDichVu => ({
    ma_dv: 'KT01',
    ten_dv: 'Kế toán',
    cach_tinh_phi: 'co_dinh',
    nhom_dv: null,
    chu_ky_thu: 'thang',
    ...p,
  });

  it('dòng có thu_tu nhỏ hơn thắng, không phụ thuộc thứ tự mảng', () => {
    expect(
      gia_co_dinh_dich_vu(
        [g({ don_gia: 2_000_000, thu_tu: 7 }), g({ don_gia: 1_000_000, thu_tu: 3 })],
        'KT01',
        KHACH,
      ),
    ).toBe(1_000_000);
  });

  it('dòng không có thu_tu xếp SAU mọi dòng đã chuyển từ Sheet', () => {
    // Trộn `thu_tu` với chỉ số mảng sẽ cho 9.000.000 (dòng mới ở chỉ số 0 thắng thu_tu 3).
    expect(
      gia_co_dinh_dich_vu(
        [g({ don_gia: 9_000_000 }), g({ don_gia: 1_000_000, thu_tu: 3 })],
        'KT01',
        KHACH,
      ),
    ).toBe(1_000_000);
  });

  it('cùng thu_tu thì giữ thứ tự mảng; không có thu_tu nào thì y nguyên thứ tự mảng', () => {
    expect(
      gia_co_dinh_dich_vu(
        [g({ don_gia: 5_000_000, thu_tu: 2 }), g({ don_gia: 6_000_000, thu_tu: 2 })],
        'KT01',
        KHACH,
      ),
    ).toBe(5_000_000);
    expect(
      gia_co_dinh_dich_vu([g({ don_gia: 4_000_000 }), g({ don_gia: 8_000_000 })], 'KT01', KHACH),
    ).toBe(4_000_000);
  });
});

// Hai hàm hạn cố ý khác nhau ở chỗ số 0: `setting_('HanThanhToanNgay', 10)` của hệ cũ coi 0 là
// giá trị đã lưu, còn `quyDue_` dùng chuỗi `||` nên 0 rơi về mặc định.
describe('ngày 0 trong cấu hình hạn (giữ đúng hệ cũ)', () => {
  const KHONG_LE = new Set<string>();

  it('han_thanh_toan: han_thanh_toan_ngay = 0 KHÔNG rơi về ngày 10', () => {
    // `ngay_trong_thang` kẹp về [1, số ngày của tháng] nên ra ngày 01 của tháng sau.
    // Hệ cũ `ymd_` chỉ kẹp đầu trên: `setDate(0)` cho ra ngày cuối **tháng trước** (2026-09-30).
    // Cấu hình 0 là vô nghĩa và bộ A không có vector nào; ghi ở đây để biết hệ mới làm gì.
    expect(han_thanh_toan('2026-09', KHONG_LE, { han_thanh_toan_ngay: 0 })).toBe('2026-10-01');
    expect(han_thanh_toan('2026-09', KHONG_LE, {})).toBe('2026-10-12');
    expect(han_thanh_toan('2026-09', KHONG_LE, { han_thanh_toan_ngay: 15 })).toBe('2026-10-15');
  });

  it('han_thu_quy: han_thu_ngay = 0 rơi về cài đặt rồi về ngày 10', () => {
    expect(han_thu_quy({ han_thu_ngay: 0 }, '2026-09', KHONG_LE, { han_thu_quy_ngay: 20 })).toBe(
      '2026-10-20',
    );
    expect(han_thu_quy({ han_thu_ngay: 0 }, '2026-09', KHONG_LE, {})).toBe('2026-10-12');
    // Kẹp [1, 28]: ngày 31 thành 28.
    expect(han_thu_quy({ han_thu_ngay: 31 }, '2026-09', KHONG_LE, {})).toBe('2026-10-28');
  });
});
