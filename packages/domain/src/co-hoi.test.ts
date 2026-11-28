import { describe, expect, it } from 'vitest';
import {
  chuyen_giai_doan,
  giai_doan_khi_tao,
  giai_doan_sau_hoat_dong,
  nguon_mac_dinh,
  ten_co_hoi_mac_dinh,
} from './co-hoi.js';
import { cong_ngay, ngay_viet_nam } from './ky.js';

const hom_nay = '2026-11-28';

describe('chuyen_giai_doan (Leads.js:ch_stage_)', () => {
  it('cùng giai đoạn thì không làm gì', () => {
    expect(chuyen_giai_doan({ hien_tai: 'tu_van', moi: 'tu_van', hom_nay })).toBeNull();
  });

  it('Thua bắt buộc lý do', () => {
    expect(() => chuyen_giai_doan({ hien_tai: 'moi', moi: 'thua', ly_do: '  ', hom_nay })).toThrow(
      /lý do không thành công/,
    );
  });

  it('Thua: ngày chốt, lý do, xóa hẹn, nhật ký', () => {
    expect(
      chuyen_giai_doan({
        hien_tai: 'bao_gia',
        moi: 'thua',
        ly_do: ' Giá cao ',
        ghi_chu: 'Hẹn dịp khác',
        hom_nay,
      }),
    ).toEqual({
      thay_doi: {
        giai_doan: 'thua',
        ngay_chot: hom_nay,
        ly_do_thua: 'Giá cao',
        ngay_hen_tiep: null,
      },
      nhat_ky: 'Báo giá → Thua. Lý do: Giá cao. Hẹn dịp khác',
    });
  });

  it('Thắng: ngày chốt, xóa hẹn, không đụng lý do thua', () => {
    expect(chuyen_giai_doan({ hien_tai: 'thua', moi: 'thang', hom_nay })!.thay_doi).toEqual({
      giai_doan: 'thang',
      ngay_chot: hom_nay,
      ngay_hen_tiep: null,
    });
  });

  it('mở lại từ Thua: xóa ngày chốt và lý do', () => {
    expect(chuyen_giai_doan({ hien_tai: 'thua', moi: 'tu_van', hom_nay })!.thay_doi).toEqual({
      giai_doan: 'tu_van',
      ngay_chot: null,
      ly_do_thua: null,
    });
  });

  it('giữa hai giai đoạn mở: không đụng lý do và hẹn', () => {
    expect(chuyen_giai_doan({ hien_tai: 'moi', moi: 'dam_phan', hom_nay })!.thay_doi).toEqual({
      giai_doan: 'dam_phan',
      ngay_chot: null,
    });
  });
});

describe('ghi hoạt động và tạo cơ hội', () => {
  it('chỉ Mới + liên hệ thật mới sang Tư vấn (ch_activity_)', () => {
    expect(giai_doan_sau_hoat_dong('moi', 'goi_dien')).toBe('tu_van');
    expect(giai_doan_sau_hoat_dong('moi', 'ghi_chu')).toBeNull();
    expect(giai_doan_sau_hoat_dong('bao_gia', 'zalo')).toBeNull();
  });

  it('tạo: không cho thẳng Thắng/Thua', () => {
    expect(giai_doan_khi_tao(undefined)).toBe('moi');
    expect(giai_doan_khi_tao('thang')).toBe('moi');
    expect(giai_doan_khi_tao('bao_gia')).toBe('bao_gia');
  });

  it('tên và nguồn mặc định', () => {
    expect(ten_co_hoi_mac_dinh([], 'Anh A')).toBe('Tư vấn dịch vụ – Anh A');
    expect(ten_co_hoi_mac_dinh(['Kế toán', 'Chữ ký số'], 'Cty B')).toBe(
      'Kế toán + Chữ ký số – Cty B',
    );
    expect(nguon_mac_dinh({ ngt_code: 'NGT1', co_khach: true })).toBe('gioi_thieu');
    expect(nguon_mac_dinh({ ngt_code: null, co_khach: true })).toBe('khach_cu');
    expect(nguon_mac_dinh({ ngt_code: null, co_khach: false })).toBeNull();
  });

  it('ngày theo giờ Việt Nam', () => {
    expect(ngay_viet_nam(new Date('2026-11-27T18:00:00Z'))).toBe('2026-11-28');
    expect(cong_ngay('2026-03-01', -30)).toBe('2026-01-30');
  });
});
