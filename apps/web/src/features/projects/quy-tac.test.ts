import { describe, expect, it } from 'vitest';
import type { S } from '../../lib/kieu';
import { bodySua, kiemSua, tuDuAn } from './quy-tac';

const p = {
  ten_da: 'Thành lập',
  quan_ly_da: 'u1',
  thanh_vien: ['b', 'a'],
  ngay_bat_dau: '2026-03-01',
  han_hoan_thanh: '2026-04-01',
  gia_tri: 1000,
  dt_ly_do: null,
  mo_ta: null,
  ket_luan: null,
  bao_gia_id: null,
  don_hang_id: null,
} as unknown as S['Project'];

describe('dự án: body sửa', () => {
  it('không đổi thì rỗng; thành viên khác thứ tự không tính là đổi', () => {
    const g = tuDuAn(p);
    expect(bodySua({ ...g, thanh_vien: ['a', 'b'] }, g, true)).toEqual({});
  });
  it('chỉ gửi trường đã đổi', () => {
    const g = tuDuAn(p);
    expect(bodySua({ ...g, ten_da: 'Mới', mo_ta: 'x', thanh_vien: ['a'] }, g, true)).toEqual({
      ten_da: 'Mới',
      mo_ta: 'x',
      thanh_vien: ['a'],
    });
  });
  it('người không được sửa chỉ gửi kết luận', () => {
    const g = tuDuAn(p);
    expect(bodySua({ ...g, ten_da: 'Mới', ket_luan: 'Xong' }, g, false)).toEqual({
      ket_luan: 'Xong',
    });
    expect(bodySua({ ...g, ten_da: 'Mới' }, g, false)).toEqual({});
  });
});

describe('dự án: kiểm trước khi gửi', () => {
  const g = tuDuAn(p);
  it('quản lý bắt buộc', () => {
    expect(kiemSua({ ...g, quan_ly_da: '' }, g, p)).toMatch(/quản lý/);
  });
  it('ngày bắt đầu sau hạn', () => {
    expect(kiemSua({ ...g, ngay_bat_dau: '2026-05-01' }, g, p)).toMatch(/Ngày bắt đầu/);
  });
  it('đổi doanh thu tay cần lý do; có báo giá hoặc đơn thì không', () => {
    expect(kiemSua({ ...g, gia_tri: '2000' }, g, p)).toMatch(/lý do/);
    expect(kiemSua({ ...g, gia_tri: '2000', dt_ly_do: 'Điều chỉnh' }, g, p)).toBeNull();
    expect(kiemSua({ ...g, gia_tri: '2000' }, g, { ...p, don_hang_id: 'd1' })).toBeNull();
    expect(kiemSua(g, g, p)).toBeNull();
  });
});

describe('dự án: ô doanh thu kiểm chặt', () => {
  const g = tuDuAn(p);
  it('số âm, thập phân, chữ bị chặn; rỗng và ₫ qua', () => {
    for (const x of ['-5.000.000', '12.5', 'abc']) {
      expect(kiemSua({ ...g, gia_tri: x }, g, { ...p, don_hang_id: 'd' }), x).toMatch(/số nguyên/);
    }
    expect(kiemSua({ ...g, gia_tri: '' }, g, { ...p, don_hang_id: 'd' })).toBeNull();
    expect(kiemSua({ ...g, gia_tri: '5.000.000 ₫' }, g, { ...p, don_hang_id: 'd' })).toBeNull();
  });
});
