import { describe, expect, it } from 'vitest';
import type { S } from '../../lib/kieu';
import { bodySua, kiemSua, tachChecklist, tuViec } from './quy-tac';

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
