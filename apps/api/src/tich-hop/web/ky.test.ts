import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { loadEnv } from '../../config/env.js';
import { chuKyWebDung, goiYeuCauWeb, kyWeb } from './ky.js';
import { kyThuWeb, noiDungKyThu } from './ky-thu.js';
import { cheTen, docYeuCauTraCuu, LOI_THIEU } from './tra-cuu.js';

const KHOA = 'a'.repeat(64);
const CU = 'b'.repeat(64);

describe('chữ ký plugin (Web.js:web_hmac_)', () => {
  it('HMAC-SHA256 hex của ts.payload', () => {
    const mong = createHmac('sha256', KHOA).update('1700000000.{"action":"ping"}').digest('hex');
    expect(kyWeb(1_700_000_000, '{"action":"ping"}', KHOA)).toBe(mong);
    const y = goiYeuCauWeb({ action: 'ping' }, KHOA, 1_700_000_000);
    expect(y.sig).toBe(mong);
  });

  it('nhận khóa hiện tại hoặc khóa cũ, chữ hoa thường; từ chối còn lại', () => {
    const sig = kyWeb(1, 'x', CU);
    expect(chuKyWebDung(sig.toUpperCase(), 1, 'x', [KHOA, CU])).toBe(sig);
    expect(chuKyWebDung(sig, 1, 'x', [KHOA])).toBeNull();
    expect(chuKyWebDung(sig, 2, 'x', [CU])).toBeNull();
    expect(chuKyWebDung(undefined, 1, 'x', [CU])).toBeNull();
    expect(chuKyWebDung('', 1, 'x', [CU])).toBeNull();
  });
});

describe('tra cứu (W40, W45)', () => {
  it('chuẩn hóa mã, SĐT, khóa đếm lượt', () => {
    expect(docYeuCauTraCuu({ ma: ' da 0001 ', sdt: '+84 901 234 567', ip: '1.2.3.4<' })).toEqual({
      ma: 'DA0001',
      loai: 'DA',
      mst: '',
      sdt: '0901234567',
      ip: '1.2.3.4',
      khoa: 'DA0001',
    });
    // Thêm chữ vào MST không đổi khóa đếm.
    const a = docYeuCauTraCuu({ ma: '0101234567', sdt: '0901234567' });
    const b = docYeuCauTraCuu({ ma: 'MST0101234567X', sdt: '0901234567' });
    expect(b.khoa).toBe(a.khoa);
    // Mã hồ sơ không rơi sang tra MST.
    expect(docYeuCauTraCuu({ ma: 'DA0101234567', sdt: '0901234567' }).mst).toBe('');
  });

  it('thiếu mã hoặc SĐT thì báo như hệ cũ', () => {
    expect(() => docYeuCauTraCuu({ ma: 'DA1', sdt: '0901234567' })).toThrow(LOI_THIEU);
    expect(() => docYeuCauTraCuu({ ma: 'DA0001', sdt: '123' })).toThrow(LOI_THIEU);
    expect(() => docYeuCauTraCuu({ ma: { toString: 1 }, sdt: '0901234567' })).toThrow(LOI_THIEU);
  });

  it('che tên khách', () => {
    expect(cheTen('Công ty TNHH Thương Mại Hoàng Long')).toBe('Công ty TNHH Thương Mại H*** L***');
    expect(cheTen('Lê An')).toBe('Lê An');
    expect(cheTen(null)).toBe('');
  });
});

describe('cấu hình và lệnh ký thử', () => {
  const env = {
    DATABASE_URL: 'postgres://u:p@localhost:5432/d',
    REDIS_URL: 'redis://localhost:6379',
    JWT_ACCESS_SECRET: 'x'.repeat(32),
  };

  it('khóa website phải đủ dài, để trống là chưa kết nối', () => {
    expect(loadEnv({ ...env, WEB_KET_NOI_KHOA: '' }).WEB_KET_NOI_KHOA).toBeUndefined();
    expect(() => loadEnv({ ...env, WEB_KET_NOI_KHOA: 'ngan' })).toThrow('WEB_KET_NOI_KHOA');
  });

  it('không gửi ra ngoài máy khi không phải staging; không có khóa thì dừng', async () => {
    await expect(kyThuWeb(['ping'], {})).rejects.toThrow('WEB_KET_NOI_KHOA');
    await expect(
      kyThuWeb(['lead', '--url', 'https://example.com/v1/integrations/wordpress'], {
        WEB_KET_NOI_KHOA: KHOA,
      }),
    ).rejects.toThrow('staging');
    expect(() => noiDungKyThu('track')).toThrow('--ma');
    expect(noiDungKyThu('woo')).toMatchObject({ action: 'lead', sanPham: [{ sl: 1 }] });
  });
});
