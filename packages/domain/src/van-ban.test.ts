import { describe, expect, it } from 'vitest';
import { bao_gia_tao_phien_ban_duoc, ma_phien_ban_bao_gia } from './bao-gia.js';
import {
  chon_mau,
  kiem_van_ban_sua,
  kiem_van_ban_tao_phien_ban,
  so_phu_luc_ke_tiep,
} from './van-ban.js';

const m = (code: string, o: Partial<Parameters<typeof chon_mau>[0][number]> = {}) => ({
  id: code,
  code,
  loai_vb: 'hop_dong',
  ap_dung: null,
  mac_dinh: false,
  kich_hoat: true,
  ...o,
});

describe('quy tắc khóa văn bản (C8)', () => {
  it('Nháp sửa, Đã gửi phải tạo bản mới, Đã ký khóa', () => {
    expect(() => kiem_van_ban_sua('nhap')).not.toThrow();
    expect(() => kiem_van_ban_sua('da_gui')).toThrow(/phiên bản mới/);
    expect(() => kiem_van_ban_sua('da_ky')).toThrow(/phụ lục/);
    expect(() => kiem_van_ban_tao_phien_ban('da_gui')).not.toThrow();
    expect(() => kiem_van_ban_tao_phien_ban('da_ky')).toThrow(/phụ lục/);
    expect(() => kiem_van_ban_tao_phien_ban('thay_the')).toThrow();
  });
  it('báo giá: đã gửi hoặc khách yêu cầu sửa thì tạo phiên bản', () => {
    expect(bao_gia_tao_phien_ban_duoc('da_gui')).toBe(true);
    expect(bao_gia_tao_phien_ban_duoc('yeu_cau_sua')).toBe(true);
    expect(bao_gia_tao_phien_ban_duoc('nhap')).toBe(false);
    expect(bao_gia_tao_phien_ban_duoc('chap_nhan')).toBe(false);
    expect(ma_phien_ban_bao_gia('BG00001', 1)).toBe('BG00001');
    expect(ma_phien_ban_bao_gia('BG00001', 3)).toBe('BG00001-v3');
  });
});

describe('chon_mau', () => {
  it('ưu tiên mẫu đúng nhóm dịch vụ, rồi mặc định chung, bỏ mẫu tắt', () => {
    const ds = [
      m('MVB001'),
      m('MVB002', { mac_dinh: true }),
      m('MVB003', { ap_dung: 'phap_ly' }),
      m('MVB004', { kich_hoat: false, mac_dinh: true }),
    ];
    expect(chon_mau(ds, { loai_vb: 'hop_dong', nhom_dv: ['phap_ly'] })?.code).toBe('MVB003');
    expect(chon_mau(ds, { loai_vb: 'hop_dong', nhom_dv: ['ke_toan'] })?.code).toBe('MVB002');
    expect(chon_mau(ds, { loai_vb: 'bao_gia', nhom_dv: [] })).toBeNull();
  });
});

describe('so_phu_luc_ke_tiep', () => {
  it('đếm tiếp, không dùng lại số', () => {
    expect(so_phu_luc_ke_tiep('001/2026/HĐDV-DNL', [])).toBe('001/2026/HĐDV-DNL/PL01');
    expect(so_phu_luc_ke_tiep('001/2026/HĐDV-DNL', ['x/PL01', 'x/PL03'])).toBe(
      '001/2026/HĐDV-DNL/PL04',
    );
  });
});
