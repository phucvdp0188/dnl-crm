import { describe, expect, it } from 'vitest';
import {
  chuoiBoLoc,
  docBoLoc,
  doiNv,
  duongDanKhach,
  duongDanThe,
  huongDoi,
  locTuThe,
  nhanPhanTram,
} from './bo-loc';

const sp = (s: string) => new URLSearchParams(s);

describe('bộ lọc trên URL', () => {
  it('mặc định: đang hợp tác, tháng này', () => {
    const l = docBoLoc(sp(''));
    expect(l).toMatchObject({ nv: '', mang: '', khach_tt: 'dang_hop_tac', ky: 'm0' });
    expect(chuoiBoLoc(l)).toBe('');
  });
  it('giá trị lạ về mặc định, ngày tùy chọn chỉ giữ khi ky=tuy', () => {
    expect(docBoLoc(sp('ky=zz&khach_tt=x&mang=y')).ky).toBe('m0');
    expect(docBoLoc(sp('ky=m1&tu=2026-01-01')).tu).toBe('');
    const l = docBoLoc(sp('ky=tuy&tu=2026-01-01&den=2026-01-31&mang=phap_ly'));
    expect(chuoiBoLoc(l)).toBe('mang=phap_ly&ky=tuy&tu=2026-01-01&den=2026-01-31');
  });
  it('bấm tên NV lọc, bấm lại bỏ lọc', () => {
    const l = docBoLoc(sp(''));
    const a = doiNv(l, 'u1');
    expect(a.nv).toBe('u1');
    expect(doiNv(a, 'u1').nv).toBe('');
    expect(doiNv(a, 'u2').nv).toBe('u2');
    expect(doiNv(a, null).nv).toBe('');
  });
});

describe('thẻ → màn web', () => {
  it('giữ query của API, việc luôn tắt "của tôi" để xem đúng phạm vi thẻ', () => {
    const d = duongDanThe('viec_qua_han', {
      duong_dan: '/v1/tasks',
      query: { khach_tt: 'dang_hop_tac', mo: 'true', qua_han: 'true' },
    });
    expect(d).toBe('/tasks?khach_tt=dang_hop_tac&mo=true&qua_han=true&cua_toi=false');
    const e = duongDanThe('viec_qua_han', {
      duong_dan: '/v1/tasks',
      query: { khach_tt: 'tat_ca', nguoi_thuc_hien: 'u1' },
    });
    expect(e).toBe('/tasks?khach_tt=tat_ca&nguoi_thuc_hien=u1&cua_toi=false');
  });
  it('thẻ chưa có danh sách riêng mở màn liên quan, thẻ lạ không có liên kết', () => {
    expect(duongDanThe('bc_cho_toi_duyet', { duong_dan: null, query: null })).toBe('/reports');
    expect(duongDanThe('khong_co', { duong_dan: null, query: null })).toBeNull();
  });
});

describe('tham số từ liên kết Tổng quan', () => {
  it('đọc nv, mảng, trạng thái khách; bỏ giá trị lạ', () => {
    const nv = '0f8b2c1e-1111-4222-8333-944455556666';
    const sp = new URLSearchParams(`nv=${nv}&mang=phap_ly&khach_tt=tat_ca`);
    expect(locTuThe(sp)).toEqual({ nv, mang: 'phap_ly', khach_tt: 'tat_ca' });
    expect(locTuThe(new URLSearchParams('nv=abc&mang=khac&khach_tt=x'))).toEqual({
      nv: undefined,
      mang: undefined,
      khach_tt: undefined,
    });
  });

  it('ghép query của khối khách với nhóm được bấm', () => {
    expect(duongDanKhach({})).toBe('/customers');
    expect(duongDanKhach({ mang: 'ke_toan' }, { nhom_ql: 'tam_dung' })).toBe(
      '/customers?mang=ke_toan&nhom_ql=tam_dung',
    );
  });
});

describe('so với kỳ trước', () => {
  it('null là gạch ngang', () => {
    expect(nhanPhanTram(null)).toBe('—');
    expect(nhanPhanTram(12)).toBe('+12%');
    expect(nhanPhanTram(-5)).toBe('-5%');
    expect(nhanPhanTram(0)).toBe('0%');
    expect(huongDoi(0)).toBe('giu');
    expect(huongDoi(3)).toBe('len');
    expect(huongDoi(-3)).toBe('xuong');
  });
});
