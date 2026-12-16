import { describe, expect, it } from 'vitest';
import { bodyPhanMem, docChiTiet, docTab, locKhach, tuPhanMem } from './quy-tac';
import { bangThang } from './xuat';

describe('PMKT', () => {
  it('tab lạ trên URL về Tháng', () => {
    expect(docTab(null)).toBe('thang');
    expect(docTab('x')).toBe('thang');
    expect(docTab('phan-mem')).toBe('phan-mem');
  });

  it('lọc theo mã, tên khách và nhân viên', () => {
    const rows = [
      { ma_khach_hang: 'KH001', ten_khach_hang: 'Ánh Dương', nv: 'a' },
      { ma_khach_hang: 'KH002', ten_khach_hang: 'Bình Minh', nv: 'b' },
    ];
    const loc = (q: string, nv: string) => locKhach(rows, { q, nv }, (r) => r.nv);
    expect(loc('ánh', '')).toHaveLength(1);
    expect(loc('kh002', '')).toHaveLength(1);
    expect(loc('', 'b')[0]!.ma_khach_hang).toBe('KH002');
    expect(loc('ánh', 'b')).toHaveLength(0);
  });

  it('tài khoản chi tiết đọc theo dòng, sai dạng thì báo', () => {
    expect(docChiTiet('1121: Ngân hàng A\n\n 131.1 : Khách lẻ ')).toEqual({
      tk: { '1121': 'Ngân hàng A', '131.1': 'Khách lẻ' },
    });
    expect(docChiTiet('1121')).toHaveProperty('loi');
  });

  it('ô trống gửi null; tài khoản đối chiếu phải nằm trong tài khoản sử dụng', () => {
    const v = { ...tuPhanMem(null), tai_khoan: ['131', '111'], tk_doi_chieu: ['131', '999'] };
    expect(bodyPhanMem(v)).toMatchObject({
      phan_mem: null,
      han_ban_quyen: null,
      tai_khoan: ['111', '131'],
      tk_doi_chieu: ['131'],
    });
  });

  it('file Excel tab Tháng có đúng các dòng đưa vào', () => {
    const o = { st: 'done', tre: true, han: '2026-11-20' };
    const t = bangThang('2026-10', [
      {
        ma_khach_hang: 'KH001',
        ten_khach_hang: 'A',
        o,
        chung_tu: { da_nhan: 1, tong: 2, thieu: ['Sổ phụ'] },
        hoa_don: null,
        tien_do: { xong: 0, tong: 0 },
        doi_chieu: null,
        khoa: null,
      },
    ] as unknown as Parameters<typeof bangThang>[1]);
    expect(t.hang).toHaveLength(2);
    expect(t.hang[1]).toContain('Đã xác nhận (gửi trễ)');
    expect(t.hang[1]).toContain('20/11/2026');
  });
});
