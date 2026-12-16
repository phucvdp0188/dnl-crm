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
  locMaTran,
  moTaLoc,
  o_gon,
  viecTrongNhom,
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

describe('locMaTran', () => {
  const dong = (ten: string, loai: 'kt' | 'ngung' | 'gp', st: 'over7' | 'done') => ({
    khach_hang_id: ten,
    ma_khach_hang: `KH-${ten}`,
    ten_khach_hang: `Công ty ${ten}`,
    loai,
    xong: 0,
    tong: 1,
    nang_nhat: st,
    o: { ct: { st, viec_id: null } },
  });
  const hang = [dong('Đại Phát', 'kt', 'over7'), dong('Bình Minh', 'gp', 'done')];
  const ten = (loc: Partial<{ q: string; st: string; loai: string }>) =>
    locMaTran(hang, { q: '', st: '', loai: '', ...loc }).map((h) => h.khach_hang_id);

  it('tìm không dấu, lọc loại khách và trạng thái ô', () => {
    expect(ten({ q: 'dai phat' })).toEqual(['Đại Phát']);
    expect(ten({ loai: 'gp' })).toEqual(['Bình Minh']);
    // "Quá hạn" gồm cả quá hạn trên 7 ngày.
    expect(ten({ st: 'over' })).toEqual(['Đại Phát']);
    expect(ten({ st: 'done', loai: 'kt' })).toEqual([]);
  });
});

// Golden theo `AppBangViec.html:gSt`.
describe('lưới gọn', () => {
  it('một việc quá hạn là đủ; xong hết mới là xong; còn lại là đang làm', () => {
    expect(o_gon(['done', 'over', 'doing'])).toBe('qua_han');
    expect(o_gon(['over7'])).toBe('qua_han');
    expect(o_gon(['done', 'late'])).toBe('xong');
    expect(o_gon(['done', 'todo'])).toBe('dang');
    expect(o_gon(['ret'])).toBe('dang');
    expect(o_gon(['soon'])).toBe('dang');
    expect(o_gon(['wait'])).toBe('dang');
  });

  it('KPS, chưa tới kỳ và ô trống không tính', () => {
    expect(o_gon([])).toBe('khong');
    expect(o_gon(['na', 'kps', 'q'])).toBe('khong');
    expect(o_gon(['done', 'kps', 'q'])).toBe('xong');
  });

  it('hộp nhóm liệt kê các cột khách có ô, bỏ ô "—"', () => {
    const h = {
      o: { a: { st: 'done' as const, viec_id: null }, b: { st: 'na' as const, viec_id: null } },
    };
    expect(viecTrongNhom(h, [{ id: 'a' }, { id: 'b' }, { id: 'c' }]).map((x) => x.c.id)).toEqual([
      'a',
    ]);
  });

  it('mô tả bộ lọc bằng nhãn, không bằng mã', () => {
    expect(moTaLoc({ q: '', st: '', loai: '' })).toBe('');
    expect(moTaLoc({ q: 'an', st: 'over', loai: '' })).toBe('Tìm "an"; Trạng thái ô: Quá hạn');
  });
});
