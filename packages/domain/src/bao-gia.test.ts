import { describe, expect, it } from 'vitest';
import {
  bao_gia_gui_duoc,
  bao_gia_qua_han,
  bao_gia_sua_duoc,
  bao_gia_tu_choi_duoc,
  chon_dong_gia,
  gia_co_dinh,
  han_link,
  hoa_hong_ncc_hop_le,
  quyet_dinh_khach,
  ti_le_vat,
  tinh_bao_gia,
  trang_thai_cong_khai,
  trang_thai_sau_gui,
  type DongBaoGiaNhap,
} from './bao-gia.js';

const dong = (x: Partial<DongBaoGiaNhap>): DongBaoGiaNhap => ({
  don_gia: 0,
  so_luong: 1,
  tuy_chon: false,
  ncc_thu: false,
  thue_vat: null,
  thue_vat_danh_muc: null,
  ...x,
});

describe('tính tiền (Business.js:quote_save_)', () => {
  it('vatRate_: chỉ mã có phần trăm', () => {
    expect(['vat_0', 'vat_8', 'vat_10', 'kct', 'kkknt', null].map(ti_le_vat)).toEqual([
      0, 8, 10, 0, 0, 0,
    ]);
  });

  it('thành tiền và VAT làm tròn theo từng dòng; thuế riêng của danh mục được giữ', () => {
    const t = tinh_bao_gia(
      [
        dong({ don_gia: 1_000_005, so_luong: 1 }),
        dong({ don_gia: 333_333, so_luong: 1.5, thue_vat_danh_muc: 'vat_10' }),
        dong({ don_gia: 500_000, thue_vat: 'kct', thue_vat_danh_muc: 'vat_10' }),
      ],
      { thue_vat: 'vat_8' },
    );
    expect(t.dong.map((d) => [d.thanh_tien, d.tien_vat, d.thue_vat])).toEqual([
      [1_000_005, 80_000, null],
      [500_000, 50_000, 'vat_10'],
      [500_000, 0, 'kct'],
    ]);
    expect([t.tong_truoc_thue, t.tien_vat, t.tong_tien, t.gia_tri_gt]).toEqual([
      2_000_005, 130_000, 2_130_005, 0,
    ]);
  });

  it('dòng tùy chọn và dòng NCC thu trực tiếp không cộng vào tổng', () => {
    const t = tinh_bao_gia(
      [
        dong({ don_gia: 2_000_000, so_luong: null }),
        dong({ don_gia: 900_000, tuy_chon: true }),
        dong({ don_gia: 1_000_000, ncc_thu: true, tuy_chon: true, thue_vat_danh_muc: 'vat_10' }),
      ],
      { thue_vat: null },
    );
    expect(t.thue_vat).toBe('vat_8');
    expect(t.dong[0]!.so_luong).toBe(1);
    expect(t.dong[1]).toMatchObject({ tien_vat: 72_000, tuy_chon: true });
    expect(t.dong[2]).toMatchObject({ tuy_chon: false, tien_vat: 100_000, gia_ncc: 1_100_000 });
    expect([t.tong_truoc_thue, t.tien_vat, t.tong_tien, t.gia_tri_gt]).toEqual([
      2_000_000, 160_000, 2_160_000, 1_100_000,
    ]);
  });

  it('dòng NCC không khai thuế thì theo báo giá, rồi cài đặt', () => {
    const t = tinh_bao_gia([dong({ don_gia: 100, ncc_thu: true })], {
      thue_vat: null,
      thue_vat_mac_dinh: 'vat_10',
    });
    expect(t.dong[0]).toMatchObject({ thue_vat: 'vat_10', tien_vat: 10 });
  });

  it('hoa hồng NCC: phần trăm hoặc số tiền', () => {
    expect(['10%', '150000', ' 7.5 %'].every(hoa_hong_ncc_hop_le)).toBe(true);
    expect(['mười', '-5', ''].some(hoa_hong_ncc_hop_le)).toBe(false);
  });
});

describe('giá gợi ý (Billing.js:bestMatch_, priceFixed_)', () => {
  const rows = [
    { khach_hang_id: null, linh_vuc: null, don_gia: 100, kich_hoat: true },
    { khach_hang_id: null, linh_vuc: 'xay_dung', don_gia: 200, kich_hoat: true },
    { khach_hang_id: 'k1', linh_vuc: null, don_gia: 300, kich_hoat: true },
  ];

  it('riêng khách > theo lĩnh vực > chung', () => {
    expect(gia_co_dinh(rows, { id: 'k1', linh_vuc: 'xay_dung' })).toBe(300);
    expect(gia_co_dinh(rows, { id: 'k2', linh_vuc: 'xay_dung' })).toBe(200);
    expect(gia_co_dinh(rows, { id: null, linh_vuc: null })).toBe(100);
  });

  it('dòng ngừng kích hoạt bị bỏ; không còn dòng nào thì 0', () => {
    const tat = rows.map((r) => ({ ...r, kich_hoat: false }));
    expect(gia_co_dinh(tat, { id: 'k1', linh_vuc: null })).toBe(0);
    expect(chon_dong_gia(tat, { id: 'k1', linh_vuc: null })).toHaveLength(1);
  });
});

describe('trạng thái và link công khai (Manage.js:qo_*)', () => {
  it('trạng thái được sửa, gửi, từ chối', () => {
    expect(bao_gia_sua_duoc('khach_dong_y')).toBe(false);
    expect(bao_gia_gui_duoc('khach_dong_y')).toBe(true);
    expect(bao_gia_gui_duoc('chap_nhan')).toBe(false);
    expect(bao_gia_tu_choi_duoc('tu_choi')).toBe(false);
    expect(bao_gia_sua_duoc(null)).toBe(false);
    expect(trang_thai_sau_gui('yeu_cau_sua')).toBe('da_gui');
    expect(trang_thai_sau_gui('khach_dong_y')).toBe('khach_dong_y');
  });

  it('hạn link theo ngày hiệu lực còn hạn, không thì N ngày', () => {
    expect(han_link('2026-12-31', '2026-11-28')).toBe('2026-12-31');
    expect(han_link('2026-11-01', '2026-11-28')).toBe('2026-12-28');
    expect(han_link(null, '2026-11-28', 7)).toBe('2026-12-05');
    expect(han_link(null, '2026-11-28', 0)).toBe('2026-12-28');
  });

  it('quá hạn thì Hết hiệu lực; chỉ Đã gửi còn hạn mới được phản hồi', () => {
    const p = { hieu_luc_den: '2026-12-01', han_link: '2026-12-01', hom_nay: '2026-11-28' };
    expect(trang_thai_cong_khai({ ...p, trang_thai: 'da_gui' })).toEqual({
      trang_thai: 'da_gui',
      cho_phep_phan_hoi: true,
    });
    expect(trang_thai_cong_khai({ ...p, trang_thai: 'da_gui', hom_nay: '2026-12-02' })).toEqual({
      trang_thai: 'het_hieu_luc',
      cho_phep_phan_hoi: false,
    });
    expect(trang_thai_cong_khai({ ...p, trang_thai: 'khach_dong_y' }).cho_phep_phan_hoi).toBe(
      false,
    );
    expect(
      trang_thai_cong_khai({
        ...p,
        trang_thai: 'chap_nhan',
        hieu_luc_den: null,
        hom_nay: '2027-01-01',
      }).trang_thai,
    ).toBe('chap_nhan');
  });

  it('quyết định của khách bắt buộc tên hoặc lý do', () => {
    expect(quyet_dinh_khach({ quyet_dinh: 'dong_y', ten: '  An ' })).toEqual({
      trang_thai: 'khach_dong_y',
      ten: 'An',
      y_kien: '',
    });
    expect(quyet_dinh_khach({ quyet_dinh: 'tu_choi', y_kien: 'giá cao' }).trang_thai).toBe(
      'tu_choi',
    );
    expect(() => quyet_dinh_khach({ quyet_dinh: 'dong_y' })).toThrow('họ tên');
    expect(() => quyet_dinh_khach({ quyet_dinh: 'yeu_cau_sua', ten: 'An' })).toThrow('nội dung');
  });

  it('chỉ Nháp, Đã gửi mới tự hết hiệu lực', () => {
    expect(bao_gia_qua_han('da_gui', '2026-11-27', '2026-11-28')).toBe(true);
    expect(bao_gia_qua_han('da_gui', '2026-11-28', '2026-11-28')).toBe(false);
    expect(bao_gia_qua_han('khach_dong_y', '2026-01-01', '2026-11-28')).toBe(false);
    expect(bao_gia_qua_han('nhap', null, '2026-11-28')).toBe(false);
  });
});
