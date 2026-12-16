import { describe, expect, it } from 'vitest';
import { hanToken, moTaCuaSo } from './quy-tac';

const NOW = Date.parse('2026-12-17T00:00:00Z');
const sau = (ngay: number) => new Date(NOW + ngay * 86_400_000).toISOString();

describe('hạn token Zalo', () => {
  it('chưa kết nối', () => {
    expect(hanToken(null, NOW, 'refresh').nhan).toBe('Chưa có');
  });

  it('access hết hạn chỉ cảnh báo, refresh hết hạn phải kết nối lại', () => {
    expect(hanToken(sau(-1), NOW, 'access').mau).toBe('canh');
    expect(hanToken(sau(-1), NOW, 'refresh')).toMatchObject({ mau: 'xau' });
    expect(hanToken(sau(-1), NOW, 'refresh').nhan).toContain('kết nối lại');
  });

  it('refresh dưới 7 ngày thì cảnh báo; access còn hạn là bình thường', () => {
    expect(hanToken(sau(6), NOW, 'refresh').mau).toBe('canh');
    expect(hanToken(sau(8), NOW, 'refresh').mau).toBe('tot');
    expect(hanToken(sau(1), NOW, 'access').mau).toBe('tot');
  });
});

describe('cửa sổ tư vấn', () => {
  const c = { da_lien_ket: true, mo: true, con_gio: 30, het_luc: sau(1) };
  it('mở, đóng, chưa liên kết', () => {
    expect(moTaCuaSo(c)).toContain('còn 30 giờ');
    expect(moTaCuaSo({ ...c, mo: false })).toContain('Đã đóng');
    expect(moTaCuaSo({ ...c, da_lien_ket: false })).toBe('Chưa liên kết');
    expect(moTaCuaSo({ ...c, con_gio: null })).toBe('Đang mở');
  });
});
