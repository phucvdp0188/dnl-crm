import { describe, expect, it } from 'vitest';
import type { S } from '../../lib/kieu';
import {
  bodySua,
  dongThoiGian,
  kiemSua,
  kiemTao,
  thanhBodyTao,
  tuDuAn,
  type NhapDuAnMoi,
} from './quy-tac';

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

const moi: NhapDuAnMoi = {
  khach_hang_id: 'k',
  loai_da: 'Thành lập',
  ten_da: '',
  quan_ly_da: 'u1',
  thanh_vien: [],
  ngay_bat_dau: '',
  han_hoan_thanh: '',
  gia_tri: '',
  dt_ly_do: '',
  bao_gia_id: '',
  don_hang_id: '',
  ngay_nhan_hs: '',
  phu_trach_hs: '',
  ck_so: '',
  ck_don_vi: 'ngay_lam_viec',
  ck_nguon: '',
  mo_ta: '',
  sinh_viec: true,
};

describe('dự án: tạo mới và cam kết', () => {
  it('không có số cam kết thì không gửi đơn vị, nguồn', () => {
    const b = thanhBodyTao(moi);
    expect(b).not.toHaveProperty('ck_don_vi');
    expect(b).not.toHaveProperty('gia_tri');
    expect(thanhBodyTao({ ...moi, ck_so: '5', ngay_nhan_hs: '2026-03-02' })).toMatchObject({
      ck_so: 5,
      ck_don_vi: 'ngay_lam_viec',
      ngay_nhan_hs: '2026-03-02',
    });
  });
  it('chặn số cam kết sai và doanh thu tay thiếu lý do', () => {
    expect(kiemTao({ ...moi, ck_so: '0' })).toMatch(/cam kết/);
    expect(kiemTao({ ...moi, gia_tri: '1.000' })).toMatch(/lý do/);
    expect(kiemTao({ ...moi, gia_tri: '1.000', don_hang_id: 'd' })).toBeNull();
  });
  it('sửa: chỉ gửi trường cam kết đã đổi', () => {
    const g = tuDuAn(p);
    expect(bodySua({ ...g, ck_so: '3' }, g, true)).toEqual({ ck_so: 3 });
  });
});

describe('dự án: dòng thời gian', () => {
  const v = (id: string, code: string, tu: string | null, den: string | null, cho: string[] = []) =>
    ({
      id,
      code,
      tieu_de: code,
      bat_dau: tu,
      han_xu_ly: den,
      cho_viec: cho,
      trang_thai: 'chua_bat_dau',
      qua_han: false,
    }) as S['TaskListItem'];

  it('bước 3 đợi bước 1 và 2; vị trí thanh theo ngày', () => {
    const ds = dongThoiGian([
      v('c', 'CV-10', '2026-03-03', '2026-03-04', ['b', 'a']),
      v('a', 'CV-8', '2026-03-01', '2026-03-01'),
      v('b', 'CV-9', '2026-03-02', null),
    ]);
    expect(ds.map((d) => [d.buoc, d.id, d.cho])).toEqual([
      [1, 'a', []],
      [2, 'b', []],
      [3, 'c', [1, 2]],
    ]);
    expect([ds[0]!.trai, ds[0]!.rong]).toEqual([0, 25]);
    expect([ds[2]!.trai, ds[2]!.rong]).toEqual([50, 50]);
  });
  it('việc không có ngày thì không có thanh', () => {
    expect(dongThoiGian([v('a', 'CV-1', null, null)])[0]).toMatchObject({ trai: null, rong: null });
  });
});
