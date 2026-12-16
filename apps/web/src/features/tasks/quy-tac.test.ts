import { describe, expect, it } from 'vitest';
import type { S } from '../../lib/kieu';
import {
  bodySua,
  ghepKy,
  kiemSua,
  kiemTao,
  tachChecklist,
  thanhBodyTao,
  tuViec,
  type NhapViecMoi,
} from './quy-tac';

const t = {
  tieu_de: 'Nộp hồ sơ',
  uu_tien: 'cao',
  han_xu_ly: '2026-03-10',
  nguoi_thuc_hien: 'u1',
  nguoi_giam_sat: null,
  danh_muc: null,
  file_dinh_kem: null,
  ghi_chu: null,
  checklist: [{ noi_dung: 'A' }, { noi_dung: 'B' }],
} as unknown as S['Task'];

describe('công việc: body sửa', () => {
  it('không đổi thì rỗng', () => {
    const g = tuViec(t);
    expect(bodySua(g, g)).toEqual({});
  });
  it('chỉ trường đã đổi; checklist tách dòng, bỏ dòng trống và trùng', () => {
    const g = tuViec(t);
    expect(tachChecklist(' A \n\nB\nA\n')).toEqual(['A', 'B']);
    expect(bodySua({ ...g, han_xu_ly: '', checklist: 'A\nB\nC' }, g)).toEqual({
      han_xu_ly: null,
      checklist: ['A', 'B', 'C'],
    });
    expect(bodySua({ ...g, ghi_chu: 'x' }, g)).toEqual({ ghi_chu: 'x' });
  });
});

describe('công việc: kiểm trước khi gửi', () => {
  it('tiêu đề và người thực hiện bắt buộc', () => {
    const g = tuViec(t);
    expect(kiemSua({ ...g, tieu_de: ' ' })).toMatch(/tiêu đề/);
    expect(kiemSua({ ...g, nguoi_thuc_hien: '' })).toMatch(/người thực hiện/);
    expect(kiemSua(g)).toBeNull();
  });
});

const moi: NhapViecMoi = {
  mau_id: '',
  tieu_de: 'Việc',
  khach_hang_id: 'k1',
  du_an_id: '',
  nguoi_thuc_hien: 'u1',
  nguoi_giam_sat: '',
  nguoi_phoi_hop: [],
  han_xu_ly: '',
  uu_tien: '',
  danh_muc: '',
  loai_bc: '',
  loai_ky: '',
  ky_gia_tri: '',
  ky_quy: '1',
  checklist: '',
  ghi_chu: '',
};

describe('công việc: tạo mới', () => {
  it('ghép kỳ theo loại', () => {
    expect(ghepKy('thang', '2026-03', '1')).toBe('2026-03');
    expect(ghepKy('quy', '2026', '2')).toBe('2026-Q2');
    expect(ghepKy('nam', '2026', '1')).toBe('2026');
    expect(ghepKy('ngay', '2026-03-05', '1')).toBe('2026-03-05');
    expect(ghepKy('thang', '2026-13', '1')).toBe('');
    expect(ghepKy('', '2026', '1')).toBe('');
  });
  it('ô trống không gửi; có loại phiếu thì bắt buộc kỳ', () => {
    expect(thanhBodyTao(moi, true, false)).toEqual({
      tieu_de: 'Việc',
      khach_hang_id: 'k1',
      nguoi_thuc_hien: 'u1',
    });
    expect(kiemTao({ ...moi, loai_bc: 'Tờ khai' }, true)).toMatch(/kỳ/);
    expect(kiemTao({ ...moi, loai_bc: 'Tờ khai' }, false)).toBeNull();
    expect(kiemTao({ ...moi, tieu_de: '' }, true)).toMatch(/tiêu đề/);
    expect(kiemTao({ ...moi, tieu_de: '', mau_id: 'm' }, true)).toBeNull();
    expect(kiemTao({ ...moi, khach_hang_id: '' }, true)).toMatch(/khách hàng hoặc dự án/);
  });
  it('mẫu có phiếu mà bỏ trống hoặc thiếu quyền thì gửi loai_bc null', () => {
    expect(thanhBodyTao({ ...moi, mau_id: 'm' }, true, true).loai_bc).toBeNull();
    expect(thanhBodyTao({ ...moi, mau_id: 'm', loai_bc: 'X' }, false, true).loai_bc).toBeNull();
  });
});
