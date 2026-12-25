import { describe, expect, it } from 'vitest';
import { ghi_sao_luu, mat_so_0, trang_thai_sao_luu } from './suc-khoe.js';

describe('mat_so_0 (Health.js:hl_data_)', () => {
  it('CCCD 11 số, MST 9 số, SĐT 9 số', () => {
    expect(mat_so_0({ cccd: '12345678901', mst: '123456789', sdt: '912345678' })).toEqual([
      'cccd',
      'mst',
      'sdt',
    ]);
    expect(mat_so_0({ mst: '123456789-001' })).toEqual(['mst']);
  });

  it('số đủ hoặc trống thì không báo', () => {
    expect(mat_so_0({ cccd: '012345678901', mst: '0123456789', sdt: '0912345678' })).toEqual([]);
    expect(mat_so_0({ mst: '001099012345' })).toEqual([]);
    expect(mat_so_0({ cccd: null, mst: '', sdt: undefined })).toEqual([]);
  });
});

describe('trạng thái sao lưu', () => {
  const bay_gio = new Date('2026-12-25T06:00:00Z');
  const truoc = (gio: number) => new Date(bay_gio.getTime() - gio * 3_600_000);

  it('chưa ghi nhận, đúng hạn, quá 36 giờ', () => {
    expect(trang_thai_sao_luu(null, bay_gio)).toBe('chua_ghi_nhan');
    expect(trang_thai_sao_luu(ghi_sao_luu(null, 'ok', truoc(36)), bay_gio)).toBe('ok');
    expect(trang_thai_sao_luu(ghi_sao_luu(null, 'ok', truoc(37)), bay_gio)).toBe('qua_han');
  });

  it('lần lỗi giữ mốc thành công cũ', () => {
    const cu = ghi_sao_luu(null, 'ok', truoc(24));
    const moi = ghi_sao_luu(cu, 'loi', truoc(1));
    expect(moi.thanh_cong_cuoi).toBe(cu.lan_cuoi);
    expect(trang_thai_sao_luu(moi, bay_gio)).toBe('loi');
  });
});
