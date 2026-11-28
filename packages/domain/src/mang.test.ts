import { describe, expect, it } from 'vitest';
import { ENUM_NGHIEP_VU } from './enum-nghiep-vu.js';
import {
  kiem_mang_phu_trach,
  loai_khach_khi_chuyen,
  phu_trach_khi_chuyen,
  phu_trach_khi_tao,
  truong_nhom_mac_dinh,
  type NhanVien,
} from './khach-hang.js';
import { chi_thuoc_mang, doan_danh_muc_cv, MANG_MAC_DINH, thuoc_mang } from './mang.js';

const nv = (x: Partial<NhanVien>): NhanVien => ({
  id: 'u',
  ho_ten: 'U',
  vai_tro: 'NV',
  mang: null,
  quan_ly: 'ql',
  ...x,
});

describe('mảng (Auth.js:mang_macDinh_, mang_ok_)', () => {
  it('mã trong bảng gán có trong enum', () => {
    for (const m of ['ke_toan', 'phap_ly'] as const) {
      for (const v of MANG_MAC_DINH.NhomDV[m]) expect(ENUM_NGHIEP_VU.NHOM_DV.ma).toContain(v);
      for (const v of MANG_MAC_DINH.LoaiHD[m]) expect(ENUM_NGHIEP_VU.LOAI_HD.ma).toContain(v);
    }
  });

  it('giá trị chưa gán là dùng chung', () => {
    expect(thuoc_mang('phap_ly', 'NhomDV', 'san_pham_so')).toBe(true);
    expect(thuoc_mang('phap_ly', 'NhomDV', 'thue')).toBe(false);
    expect(thuoc_mang(null, 'NhomDV', 'thue')).toBe(true);
    expect(chi_thuoc_mang('NhomDV', 'phap_ly')).toBe('phap_ly');
    expect(chi_thuoc_mang('NhomDV', 'khac')).toBeNull();
  });

  it('đoán danh mục việc (cv_guessCat_)', () => {
    expect(doan_danh_muc_cv('Nộp tờ khai thuế', null)).toBe('Thuế');
    expect(doan_danh_muc_cv('Xin giấy phép', null)).toBe('Pháp lý – ĐKKD');
    expect(doan_danh_muc_cv('Gọi khách', null)).toBe('');
  });
});

describe('phụ trách khách (kh_save_, ch_convert_)', () => {
  it('Nhân viên tạo thì tự phụ trách', () => {
    expect(phu_trach_khi_tao(nv({ id: 'a' }), { nv_phu_trach: 'khac' })).toEqual({
      nv_phu_trach: 'a',
      nv_phap_ly: null,
    });
  });

  it('Trưởng nhóm giữ người được chọn, mặc định là mình', () => {
    const tn = nv({ id: 't', vai_tro: 'TN' });
    expect(phu_trach_khi_tao(tn, { nv_phu_trach: 'x' }).nv_phu_trach).toBe('x');
    expect(phu_trach_khi_tao(tn, {}).nv_phu_trach).toBe('t');
  });

  it('NV pháp lý tạo: là NV pháp lý, kế toán là quản lý', () => {
    expect(phu_trach_khi_tao(nv({ id: 'p', mang: 'phap_ly' }), {})).toEqual({
      nv_phu_trach: 'ql',
      nv_phap_ly: 'p',
    });
  });

  it('trưởng nhóm mặc định', () => {
    expect(truong_nhom_mac_dinh(nv({}))).toBe('ql');
    expect(truong_nhom_mac_dinh(nv({ vai_tro: 'TN' }))).toBe('u');
  });

  it('chặn sai mảng', () => {
    expect(() => kiem_mang_phu_trach(nv({ mang: 'phap_ly' }), 'nv_phu_trach')).toThrow(
      /mảng Pháp lý/,
    );
    expect(() => kiem_mang_phu_trach(nv({ mang: 'ke_toan' }), 'nv_phap_ly')).toThrow(
      /mảng Kế toán/,
    );
    expect(() => kiem_mang_phu_trach(nv({ mang: 'phap_ly' }), 'nv_phap_ly')).not.toThrow();
  });

  it('chuyển cơ hội', () => {
    expect(phu_trach_khi_chuyen(nv({ id: 'o' }), false)).toEqual({ nv_phu_trach: 'o' });
    expect(phu_trach_khi_chuyen(nv({ id: 'o' }), true)).toEqual({
      nv_phu_trach: 'o',
      nv_phap_ly: 'o',
    });
    expect(phu_trach_khi_chuyen(nv({ id: 'o', mang: 'phap_ly' }), false)).toEqual({
      nv_phu_trach: 'ql',
      nv_phap_ly: 'o',
    });
    expect(loai_khach_khi_chuyen(undefined, false)).toEqual({
      loai_kh: 'ca_nhan',
      loai_hinh: 'khac',
    });
    expect(loai_khach_khi_chuyen(undefined, true).loai_kh).toBe('doanh_nghiep');
  });
});
