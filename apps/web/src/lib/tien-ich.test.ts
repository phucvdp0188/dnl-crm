import { describe, expect, it } from 'vitest';
import { docTien, hoacNull, ngay, nhan, thoiDiem, tien } from './dinh-dang';
import { taoKhoaGhi } from './khoa-ghi';
import { bieuTuongThongBao, duongSauDangNhap, duongTuThongBao } from './lien-ket';
import { thayDoi } from './thay-doi';

describe('định dạng', () => {
  it('tiền, ngày, giờ Việt Nam', () => {
    expect(tien(1234567)).toBe('1.234.567 ₫');
    expect(tien(0)).toBe('0 ₫');
    expect(tien(null)).toBe('—');
    expect(ngay('2026-03-05')).toBe('05/03/2026');
    expect(ngay(null)).toBe('—');
    expect(thoiDiem('2026-03-05T20:00:00Z')).toContain('06/03/2026');
  });

  it('ô nhập và nhãn enum', () => {
    expect(docTien('1.500.000 ₫')).toBe(1500000);
    expect(docTien('')).toBeNull();
    expect(hoacNull('  ')).toBeNull();
    expect(nhan('GD_CH', 'thang')).toBe('Thắng');
    expect(nhan('GD_CH', null)).toBe('—');
  });
});

describe('Idempotency-Key', () => {
  it('giữ khi gửi lại cùng nội dung, đổi khi nội dung đổi hoặc đã ghi xong', () => {
    let n = 0;
    const k = taoKhoaGhi(() => `k${++n}`);
    expect(k.cho({ a: 1 })).toBe('k1');
    expect(k.cho({ a: 1 })).toBe('k1');
    expect(k.cho({ a: 2 })).toBe('k2');
    k.xong();
    expect(k.cho({ a: 2 })).toBe('k3');
  });
});

describe('PATCH và liên kết', () => {
  it('chỉ giữ trường đã đổi', () => {
    expect(thayDoi({ a: 'x', b: null, c: [1] }, { a: 'x', b: 'cu', c: [1] })).toEqual({ b: null });
  });

  it('link thông báo và đường dẫn sau đăng nhập chỉ trong nội bộ', () => {
    const id = '0f8fad5b-d9cb-469f-a165-70867728950e';
    expect(duongTuThongBao(`orders/${id}`)).toBe(`/orders/${id}`);
    expect(duongTuThongBao('leads')).toBe('/leads');
    expect(duongTuThongBao(`/staff-reports/${id}`)).toBe(`/staff-reports/${id}`);
    expect(duongTuThongBao(`/staff-handovers/${id}`)).toBe(`/staff-handovers/${id}`);
    expect(duongTuThongBao(`reconciliations/${id}`)).toBe(`/reconciliations/${id}`);
    expect(duongTuThongBao(`payment-extensions/${id}`)).toBe(`/payment-extensions/${id}`);
    expect(duongTuThongBao('debt-risk')).toBe('/debt-risk');
    // Cảnh báo sao lưu (K30).
    expect(duongTuThongBao('system-health')).toBe('/system-health');
    // Nhắc khách sắp mất Zalo (menu 06).
    expect(duongTuThongBao('zalo-expiring')).toBe('/zalo-expiring');
    expect(duongTuThongBao('zns')).toBe('/zns');
    expect(duongTuThongBao(`requests/${id}`)).toBe(`/requests/${id}`);
    expect(duongTuThongBao(`surveys/${id}`)).toBe(`/surveys/${id}`);
    // Thông báo nhắc tên và trao đổi (S37) trỏ về công việc, dự án.
    expect(duongTuThongBao(`tasks/${id}`)).toBe(`/tasks/${id}`);
    expect(duongTuThongBao(`projects/${id}`)).toBe(`/projects/${id}`);
    expect(duongTuThongBao(`reports/${id}`)).toBe(`/reports/${id}`);
    expect(bieuTuongThongBao('bc')).not.toBe(bieuTuongThongBao('cv'));
    expect(bieuTuongThongBao('cn')).not.toBe(bieuTuongThongBao('cv'));
    expect(duongTuThongBao('https://xau.example')).toBeNull();
    expect(duongTuThongBao(null)).toBeNull();
    expect(duongSauDangNhap('/orders')).toBe('/orders');
    expect(duongSauDangNhap('//xau.example')).toBe('/');
    expect(duongSauDangNhap('/\\xau.example')).toBe('/');
    expect(duongSauDangNhap('https://xau.example')).toBe('/');
    expect(duongSauDangNhap(null)).toBe('/');
  });
});
