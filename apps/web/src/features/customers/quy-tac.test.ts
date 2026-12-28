import { describe, expect, it } from 'vitest';
import {
  bodyKetThuc,
  bodySua,
  bodySuaDv,
  bodyTao,
  bodyThemDv,
  truongAn,
  tuDichVu,
  tuKhach,
} from './quy-tac';

describe('trường theo loại khách', () => {
  it('cá nhân có CCCD, không có chức vụ', () => {
    const an = truongAn({ ...tuKhach(undefined), loai_kh: 'ca_nhan' });
    expect(an.has('cccd')).toBe(false);
    expect(an.has('chuc_vu_ndd')).toBe(true);
  });

  it('doanh nghiệp ẩn CCCD; hộ kinh doanh ẩn cả chức vụ', () => {
    expect(truongAn(tuKhach(undefined)).has('cccd')).toBe(true);
    const hkd = truongAn({ ...tuKhach(undefined), loai_kh: 'ho_kinh_doanh' });
    expect(hkd.has('cccd')).toBe(true);
    expect(hkd.has('chuc_vu_ndd')).toBe(true);
  });

  it('phụ thu khi có XNK; KPCĐ ẩn khi không có lao động', () => {
    const an = truongAn({ ...tuKhach(undefined), co_xnk: 'true', co_lao_dong: 'false' });
    expect(an.has('phu_thu_xnk')).toBe(false);
    expect(an.has('dong_kpcd')).toBe(true);
  });
});

describe('thân yêu cầu khách', () => {
  it('tạo: bỏ trường trống và trường đang ẩn', () => {
    const body = bodyTao({
      ...tuKhach(undefined),
      ten_dn: 'Công ty Giả',
      cccd: '001',
      co_lao_dong: 'true',
    });
    expect(body).toEqual({
      ten_dn: 'Công ty Giả',
      loai_kh: 'doanh_nghiep',
      co_lao_dong: true,
      la_doi_tac_gui: false,
      zns_tu_choi: false,
    });
  });

  it('sửa: chỉ trường đã đổi; đổi loại khách không xóa CCCD đang ẩn', () => {
    const goc = { ...tuKhach(undefined), ten_dn: 'A', loai_kh: 'ca_nhan', cccd: '001' };
    expect(bodySua({ ...goc, loai_kh: 'doanh_nghiep', cccd: '' }, goc)).toEqual({
      loai_kh: 'doanh_nghiep',
    });
  });
});

describe('dịch vụ của khách', () => {
  const goc = tuDichVu(undefined);
  const nhap = { ...goc, ma_dv: 'KT01', muc_phi_rieng: '1.000.000', ky_thu_phi: 'quy' };

  it('không có KH_PHI thì không gửi trường giá', () => {
    expect(bodyThemDv(nhap, false)).toEqual({ ma_dv: 'KT01', trang_thai: 'dang_dung' });
    expect(bodySuaDv({ ...nhap, ghi_chu: 'x' }, goc, false)).toEqual({ ghi_chu: 'x' });
  });

  it('có KH_PHI thì gửi', () => {
    expect(bodyThemDv(nhap, true)).toMatchObject({ muc_phi_rieng: 1000000, ky_thu_phi: 'quy' });
  });

  it('kết thúc: ngày hôm nay, không trước ngày bắt đầu, giữ ngày đã qua', () => {
    const nay = '2026-12-16';
    expect(bodyKetThuc({ tu_ngay: null, den_ngay: null }, nay).den_ngay).toBe(nay);
    expect(bodyKetThuc({ tu_ngay: '2027-01-01', den_ngay: null }, nay).den_ngay).toBe('2027-01-01');
    expect(bodyKetThuc({ tu_ngay: null, den_ngay: '2026-01-31' }, nay)).toEqual({
      trang_thai: 'ket_thuc',
    });
  });
});
