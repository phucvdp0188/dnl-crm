import { describe, expect, it } from 'vitest';
import type { S } from '../../lib/kieu';
import {
  chiTietO,
  diemSo,
  locKhoaSo,
  nhanO,
  tabBangViec,
  tenKy,
  khoaDuoc,
  thangGoXong,
} from './quy-tac';

const tab = (...permissions: S['MaQuyen'][]) => tabBangViec({ permissions }).map((t) => t.ten);

describe('tab Bảng việc', () => {
  it('theo quyền', () => {
    expect(tab('KH_XEM')).toEqual(['Bảng việc', 'Khóa sổ']);
    expect(tab('KH_XEM', 'BV_DUYET', 'BV_XEMNHOM')).toEqual([
      'Bảng việc',
      'Chờ duyệt',
      'Nhóm',
      'Khóa sổ',
    ]);
    expect(tab('KH_XEM', 'BV_DUYET', 'BV_XEMNHOM', 'BV_XEMCTY')).toContain('Toàn công ty');
  });
});

describe('ô Bảng việc', () => {
  it('ô chờ nói rõ chờ ai', () => {
    expect(nhanO({ st: 'wait', cho: 'duyet' })).toBe('Chờ duyệt');
    expect(nhanO({ st: 'wait', cho: 'khach' })).toBe('Chờ khách');
    expect(nhanO({ st: 'wait' })).toBe('Đang chờ');
    expect(nhanO({ st: 'over7' })).toBe('Quá hạn trên 7 ngày');
  });

  it('dòng phụ: tiến độ, hạn hoặc số ngày trễ; tiền chỉ khi API trả', () => {
    expect(chiTietO({ st: 'doing', viec_id: null, xong: 1, tong: 3, han: '2026-11-20' })).toEqual([
      '1/3',
      'hạn 20/11',
    ]);
    expect(chiTietO({ st: 'late', viec_id: null, tre: 2, han: '2026-11-20' })).toEqual([
      'trễ 2 ngày',
    ]);
    expect(chiTietO({ st: 'done', viec_id: null, han: '2026-11-20' })).toEqual([]);
    expect(chiTietO({ st: 'over', viec_id: null, con_lai: 1500000 })).toEqual(['còn 1.500.000 ₫']);
    expect(chiTietO({ st: 'na', viec_id: null })).toEqual([]);
  });
});

describe('theo dõi khóa sổ', () => {
  const dong = (code: string, ten: string, st: string, nv: string) =>
    ({
      ma_khach_hang: code,
      ten_khach_hang: ten,
      nv_phu_trach: nv,
      o: { st },
    }) as unknown as S['PeriodLockRow'];
  const rows = [
    dong('KH001', 'Công ty Ánh Dương', 'done', 'a'),
    dong('KH002', 'Bình', 'khoa', 'b'),
  ];

  it('lọc theo tên hoặc mã, trạng thái, người phụ trách', () => {
    expect(locKhoaSo(rows, { q: 'ánh', st: '', nv: '' })).toHaveLength(1);
    expect(locKhoaSo(rows, { q: 'kh002', st: '', nv: '' })).toHaveLength(1);
    expect(locKhoaSo(rows, { q: '', st: 'khoa', nv: 'a' })).toHaveLength(0);
    expect(locKhoaSo(rows, { q: '', st: '', nv: '' })).toHaveLength(2);
  });
});

it('định dạng kỳ và điểm', () => {
  expect(tenKy('2026-11')).toBe('11/2026');
  expect(diemSo(87.25)).toBe('87,3');
  expect(diemSo(null)).toBe('—');
});

describe('khóa sổ và ô chọn tháng', () => {
  const dong = (st: string, viec: string | null) =>
    ({ o: { st }, trang_thai_viec: viec }) as Parameters<typeof khoaDuoc>[0];

  it('chỉ chọn được dòng chưa khóa có việc đã xác nhận hoặc không có việc', () => {
    expect(khoaDuoc(dong('done', 'hoan_thanh'))).toBe(true);
    expect(khoaDuoc(dong('none', null))).toBe(true);
    expect(khoaDuoc(dong('kps', 'huy'))).toBe(true);
    expect(khoaDuoc(dong('wait', 'cho_duyet'))).toBe(false);
    expect(khoaDuoc(dong('sua', 'dang_lam'))).toBe(false);
    expect(khoaDuoc(dong('khoa', 'hoan_thanh'))).toBe(false);
  });

  it('chỉ nhận tháng đã gõ xong', () => {
    expect(thangGoXong('2025-03')).toBe(true);
    for (const v of ['', '2025-1', '2025-13', '0002-03', '0025-03', '0202-03']) {
      expect(thangGoXong(v)).toBe(false);
    }
  });
});
