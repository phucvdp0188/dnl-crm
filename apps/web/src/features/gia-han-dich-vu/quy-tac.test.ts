import { describe, expect, it } from 'vitest';
import { thayDoi } from '../../lib/thay-doi';
import {
  bodyLienHe,
  boTrong,
  chuConLai,
  dongLichSu,
  mauConLai,
  nhanTinhTrang,
  quyenGiaHan,
  rongThanhNull,
  tuDv,
} from './quy-tac';

describe('quyền gia hạn dịch vụ', () => {
  it('ghi nhận liên hệ cần cả GH_XEM và TK_SUA', () => {
    expect(quyenGiaHan(['GH_XEM']).lienHe).toBe(false);
    expect(quyenGiaHan(['TK_SUA']).lienHe).toBe(false);
    expect(quyenGiaHan(['GH_XEM', 'TK_SUA']).lienHe).toBe(true);
  });
  it('chỉ GIA_NHAP thấy đối tác', () => {
    expect(quyenGiaHan(['TK_SUA']).doiTac).toBe(false);
    expect(quyenGiaHan(['GIA_NHAP']).doiTac).toBe(true);
  });
});

describe('số ngày còn lại', () => {
  it('nhãn và màu theo ngưỡng của domain', () => {
    expect([-3, 0, 29, 30, null].map(chuConLai)).toEqual([
      'Quá hạn 3 ngày',
      'Hết hạn hôm nay',
      'Còn 29 ngày',
      'Còn 30 ngày',
      '—',
    ]);
    expect([0, 29, 30, null].map(mauConLai)).toEqual(['xau', 'canh', 'thuong', 'thuong']);
    expect(nhanTinhTrang('da_thay_the')).toBe('Đã thay thế');
    expect(nhanTinhTrang('sap_het_han')).toBe('Sắp hết hạn');
  });
});

describe('thân yêu cầu', () => {
  it('liên hệ: bỏ trường trống, không gửi thân rỗng', () => {
    expect(bodyLienHe({ trang_thai_lh: '', kenh: '', ghi_chu: '  ' })).toHaveProperty('loi');
    expect(bodyLienHe({ trang_thai_lh: 'da_goi', kenh: '', ghi_chu: ' hẹn ' })).toEqual({
      body: { trang_thai_lh: 'da_goi', ghi_chu: 'hẹn' },
    });
  });
  it('PATCH chỉ gửi trường đã đổi; không đụng doi_tac_code khi API không trả', () => {
    const goc = tuDv(undefined);
    const v = { ...goc, ten_dv: 'Tên miền' };
    expect(thayDoi(rongThanhNull(v), rongThanhNull(goc))).toEqual({ ten_dv: 'Tên miền' });
    expect(boTrong(rongThanhNull(v))).not.toHaveProperty('doi_tac_code');
  });
  it('đọc mục lịch sử tự do', () => {
    expect(dongLichSu({ luc: '2026-01-01', thay_cho: 'CKS00001', goi: 2 })).toMatchObject({
      luc: '2026-01-01',
      ghi_chu: 'Thay cho CKS00001',
      serial: '',
    });
  });
});
