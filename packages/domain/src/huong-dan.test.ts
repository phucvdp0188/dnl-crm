import { describe, expect, it } from 'vitest';
import {
  duoc_xem_huong_dan,
  gop_huong_dan,
  HUONG_DAN_MAC_DINH,
  MA_MUC_HUONG_DAN,
} from './huong-dan.js';

describe('duoc_xem_huong_dan (Ux.js:help_okFor_)', () => {
  it.each([
    ['NV', ['tat_ca', 'nhan_vien']],
    ['TN', ['tat_ca', 'nhan_vien', 'quan_ly']],
    ['QL', ['tat_ca', 'nhan_vien', 'quan_ly']],
    ['AD', ['tat_ca', 'nhan_vien', 'quan_ly', 'admin']],
    ['KH', []],
    ['NCC', []],
  ] as const)('%s', (vai_tro, duoc) => {
    const ds = (['tat_ca', 'nhan_vien', 'quan_ly', 'admin'] as const).filter((c) =>
      duoc_xem_huong_dan(vai_tro, c),
    );
    expect(ds).toEqual(duoc);
  });
});

describe('gop_huong_dan', () => {
  it('mã mặc định hợp lệ và không trùng', () => {
    const ma = HUONG_DAN_MAC_DINH.map((m) => m.ma);
    expect(new Set(ma).size).toBe(ma.length);
    expect(ma.filter((m) => !MA_MUC_HUONG_DAN.test(m))).toEqual([]);
  });

  it('bản sửa thay mục mặc định, mục tự thêm xếp sau', () => {
    const ds = gop_huong_dan([
      { ma: 'zz-quy-dinh', tieu_de: 'Quy định', vai_tro: 'tat_ca', noi_dung: 'x', an: false },
      { ma: 'tasks', tieu_de: 'Việc của tôi', vai_tro: 'admin', noi_dung: 'y', an: true },
    ]);
    expect(ds).toHaveLength(HUONG_DAN_MAC_DINH.length + 1);
    expect(ds.find((m) => m.ma === 'tasks')).toMatchObject({
      tieu_de: 'Việc của tôi',
      an: true,
      da_sua: true,
      co_mac_dinh: true,
    });
    expect(ds.find((m) => m.ma === 'leads')).toMatchObject({ da_sua: false, an: false });
    expect(ds.at(-1)).toMatchObject({ ma: 'zz-quy-dinh', co_mac_dinh: false });
  });
});
