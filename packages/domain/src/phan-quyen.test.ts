import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  MA_QUYEN,
  MA_QUYEN_HE_CU,
  MA_TRAN_MAC_DINH,
  MA_VAI_TRO,
  MO_TA_QUYEN,
  THUOC_TINH_VAI_TRO,
  co_quyen_mac_dinh,
  quyen_hieu_luc,
  la_ma_quyen,
  type MaQuyen,
  type MaVaiTro,
} from './phan-quyen.js';

/** Đọc CSV đơn giản: trường bọc ngoặc kép, không có ngoặc kép lồng. */
function doc_csv(duong_dan: URL): string[][] {
  const noi_dung = readFileSync(fileURLToPath(duong_dan), 'utf8').replace(/^\uFEFF/, '');
  return noi_dung
    .split(/\r?\n/)
    .filter((dong) => dong.trim() !== '')
    .map((dong) => [...dong.matchAll(/"([^"]*)"|([^,]+)/g)].map((m) => m[1] ?? m[2] ?? ''));
}

// Ma trận thật xuất từ sheet CH_PhanQuyen (V6, chỉ cấu hình, không có dữ liệu khách).
const CSV = new URL('../../../docs/input/CH_PhanQuyen.csv', import.meta.url);
const COT_VAI_TRO: Record<string, MaVaiTro> = {
  NhanVien: 'NV',
  TruongNhom: 'TN',
  QuanLy: 'QL',
  KhachHang: 'KH',
};

describe('mã quyền', () => {
  it('có đúng 53 mã (42 hệ cũ + 2 công nợ + 6 Bảng việc + KH_PHI + 2 ZNS), không trùng', () => {
    expect(MA_QUYEN).toHaveLength(53);
    expect(new Set(MA_QUYEN).size).toBe(53);
    expect(MA_QUYEN_HE_CU).toHaveLength(42);
    expect(MA_QUYEN.slice(42)).toEqual([
      'CN_GIAMTRU',
      'CN_DUYET',
      'BV_DUYET',
      'BV_KHOASO',
      'BV_MOKHOA',
      'BV_XEMNHOM',
      'BV_CHOT',
      'BV_XEMCTY',
      'KH_PHI',
      'ZNS_CD',
      'ZNS_DUYET',
    ]);
  });

  it('la_ma_quyen', () => {
    expect(la_ma_quyen('KH_XEM')).toBe(true);
    expect(la_ma_quyen('ADMIN')).toBe(false);
  });
});

describe('ma trận mặc định khớp sheet CH_PhanQuyen thật', () => {
  const [tieu_de, ...dong] = doc_csv(CSV);
  const theo_ma = new Map<string, string[]>();
  for (const d of dong) {
    const cu = theo_ma.get(d[0]!);
    // 6 dòng trùng lặp phải cùng giá trị (V6), rồi bỏ.
    if (cu) expect(d).toEqual(cu);
    else theo_ma.set(d[0]!, d);
  }

  it('48 dòng, 42 mã sau khi bỏ trùng', () => {
    expect(dong).toHaveLength(48);
    expect([...theo_ma.keys()].sort()).toEqual([...MA_QUYEN_HE_CU].sort());
  });

  it('mô tả trùng', () => {
    for (const [ma, d] of theo_ma) expect(MO_TA_QUYEN[ma as MaQuyen]).toBe(d[1]);
  });

  for (const [cot, vai_tro] of Object.entries(COT_VAI_TRO)) {
    it(`cột ${cot} → ${vai_tro}`, () => {
      const i = tieu_de!.indexOf(cot);
      expect(i).toBeGreaterThan(1);
      for (const [ma, d] of theo_ma) {
        expect(co_quyen_mac_dinh(vai_tro, ma as MaQuyen), ma).toBe(d[i] === 'Có');
      }
    });
  }

  it('Admin đủ 53 mã, Nhà cung cấp không có mã nào', () => {
    expect(MA_TRAN_MAC_DINH.AD.size).toBe(53);
    expect(MA_TRAN_MAC_DINH.NCC.size).toBe(0);
  });

  it('Q13: CN_GIAMTRU chỉ Admin, CN_DUYET Admin và Quản lý', () => {
    for (const vt of MA_VAI_TRO) {
      expect(co_quyen_mac_dinh(vt, 'CN_GIAMTRU')).toBe(vt === 'AD');
      expect(co_quyen_mac_dinh(vt, 'CN_DUYET')).toBe(vt === 'AD' || vt === 'QL');
    }
  });

  it('S35: KH_PHI chỉ Quản lý và Admin; ghi đè chỉ áp cho mã trong danh sách cho phép', () => {
    for (const vt of MA_VAI_TRO) {
      expect(co_quyen_mac_dinh(vt, 'KH_PHI')).toBe(vt === 'AD' || vt === 'QL');
    }
    const tn = quyen_hieu_luc(MA_TRAN_MAC_DINH.TN, [
      { ma: 'KH_PHI', hieu_luc: 'cap' },
      { ma: 'ND_QL', hieu_luc: 'cap' },
    ]);
    expect(tn.has('KH_PHI')).toBe(true);
    expect(tn.has('ND_QL')).toBe(false);
    expect(
      quyen_hieu_luc(MA_TRAN_MAC_DINH.QL, [{ ma: 'KH_PHI', hieu_luc: 'thu_hoi' }]).has('KH_PHI'),
    ).toBe(false);
    expect(MA_TRAN_MAC_DINH.TN.has('KH_PHI')).toBe(false);
  });

  it('K35: ZNS_CD, ZNS_DUYET chỉ Quản lý và Admin như hệ cũ', () => {
    for (const vt of ['NV', 'TN', 'QL', 'AD', 'KH', 'NCC'] as const) {
      expect(co_quyen_mac_dinh(vt, 'ZNS_CD')).toBe(vt === 'AD' || vt === 'QL');
      expect(co_quyen_mac_dinh(vt, 'ZNS_DUYET')).toBe(vt === 'AD' || vt === 'QL');
    }
  });

  it('ND_QL và CAIDAT chỉ Admin có', () => {
    for (const vt of MA_VAI_TRO) {
      expect(co_quyen_mac_dinh(vt, 'ND_QL')).toBe(vt === 'AD');
      expect(co_quyen_mac_dinh(vt, 'CAIDAT')).toBe(vt === 'AD');
    }
  });
});

describe('thuộc tính vai trò', () => {
  it('phạm vi như scopeUsers_ / scopeCustomers_', () => {
    expect(THUOC_TINH_VAI_TRO.AD.pham_vi).toBe('tat_ca');
    expect(THUOC_TINH_VAI_TRO.TN.pham_vi).toBe('cay_quan_ly');
    expect(THUOC_TINH_VAI_TRO.QL.pham_vi).toBe('cay_quan_ly');
    expect(THUOC_TINH_VAI_TRO.NV.pham_vi).toBe('ban_than');
    expect(THUOC_TINH_VAI_TRO.KH).toEqual({ loai: 'customer', pham_vi: 'khach_hang' });
    expect(THUOC_TINH_VAI_TRO.NCC).toEqual({ loai: 'supplier', pham_vi: 'khong' });
  });
});

import {
  kiem_sua_ma_tran,
  la_ma_chi_admin,
  ma_cho_phep_vai_tro,
  o_ma_tran_khoa,
} from './phan-quyen.js';

describe('sửa ma trận (S53)', () => {
  const sua = (nguoi_lam: MaVaiTro, vai_tro: MaVaiTro, ma: MaQuyen, co: boolean) =>
    kiem_sua_ma_tran({ nguoi_lam, vai_tro, ma, co });

  it('chỉ Admin sửa', () => {
    for (const v of ['NV', 'TN', 'QL', 'KH', 'NCC'] as const) {
      expect(() => sua(v, 'NV', 'KH_XEM', true)).toThrow(/Chỉ Admin/);
    }
    expect(() => sua('AD', 'NV', 'KH_SUA', true)).not.toThrow();
  });
  it('ND_QL, CAIDAT không gán cho vai trò khác Admin', () => {
    for (const v of ['NV', 'TN', 'QL', 'KH'] as const) {
      for (const m of ['ND_QL', 'CAIDAT'] as const) expect(() => sua('AD', v, m, true)).toThrow();
    }
  });
  it('Admin không bị thu ND_QL, CAIDAT nhưng thu mã khác được', () => {
    expect(() => sua('AD', 'AD', 'ND_QL', false)).toThrow(/tự khóa/);
    expect(() => sua('AD', 'AD', 'CAIDAT', false)).toThrow(/tự khóa/);
    expect(() => sua('AD', 'AD', 'KH_SUA', false)).not.toThrow();
  });
  it('khách chỉ nhận mã mặc định của khách; nhà cung cấp không đổi', () => {
    expect(() => sua('AD', 'KH', 'CN_THU', true)).toThrow();
    expect(() => sua('AD', 'KH', 'KH_SUA', true)).toThrow();
    expect(() => sua('AD', 'KH', 'GIA_NHAP', true)).toThrow();
    expect(() => sua('AD', 'KH', 'TD_GUI', true)).not.toThrow();
    expect(() => sua('AD', 'KH', 'TD_GUI', false)).not.toThrow();
    expect(() => sua('AD', 'NCC', 'KH_XEM', true)).toThrow();
    expect(() => sua('AD', 'NCC', 'KH_XEM', false)).toThrow();
  });
  it('mọi mã quản trị chỉ gán cho Admin; ô khóa', () => {
    expect(la_ma_chi_admin('ND_QL')).toBe(true);
    for (const v of MA_VAI_TRO.filter((x) => x !== 'AD')) {
      expect(ma_cho_phep_vai_tro(v, 'CAIDAT')).toBe(false);
    }
    expect(o_ma_tran_khoa('AD', 'ND_QL')).toBe(true);
    expect(o_ma_tran_khoa('NCC', 'KH_XEM')).toBe(true);
    expect(o_ma_tran_khoa('QL', 'KH_XEM')).toBe(false);
  });
  it('mặc định hợp lệ: mọi ô có trong ma trận mặc định đều được phép', () => {
    for (const v of MA_VAI_TRO) {
      for (const m of MA_TRAN_MAC_DINH[v]) expect(ma_cho_phep_vai_tro(v, m)).toBe(true);
    }
  });
});
