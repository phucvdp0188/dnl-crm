/** Quy tắc đề xuất không có trong hệ cũ (chủ dự án duyệt 2026-12-25). */
import { describe, expect, it } from 'vitest';
import {
  dung_cap_duyet,
  type NguoiDanhBa,
  TRU_TAM_UNG,
  can_chi_tien,
  can_chon_tam_ung,
  chuan_bieu_mau,
  co_thu_lai,
  con_du_tam_ung,
  duoc_xem,
  kiem_nguoi_chi,
  luc_ghi_no,
  quyet_toan_tam_ung,
  type BuocDuyet,
} from './de-xuat.js';

describe('ghi nợ chi hộ', () => {
  it('loại cần chi thì ghi khi đã chi, không cần chi thì ghi khi duyệt', () => {
    expect(luc_ghi_no(true)).toBe('chi');
    expect(luc_ghi_no(false)).toBe('duyet');
  });

  it('"không thu lại khách" không tạo nợ', () => {
    const d = { chi_ho: true, ma_kh: 'k', so_tien: 1000 };
    expect(co_thu_lai({ ...d, du_lieu: { ThuLai: 'Không' } })).toBe(false);
    expect(co_thu_lai({ ...d, du_lieu: {} })).toBe(true);
    expect(co_thu_lai({ ...d, chi_ho: false, du_lieu: {} })).toBe(false);
  });
});

describe('chi tiền', () => {
  it('chỉ đề xuất đã duyệt, loại cần chi, có số tiền', () => {
    const d = { can_chi: true, so_tien: 1, trang_thai: 'da_duyet' as const };
    expect(can_chi_tien(d)).toBe(true);
    expect(can_chi_tien({ ...d, trang_thai: 'da_chi' })).toBe(false);
    expect(can_chi_tien({ ...d, can_chi: false })).toBe(false);
    expect(can_chi_tien({ ...d, so_tien: null })).toBe(false);
  });

  it('không tự xác nhận chi', () => {
    expect(() => kiem_nguoi_chi({ nguoi_tao: 'a' }, 'a')).toThrow('Không tự xác nhận chi');
    expect(() => kiem_nguoi_chi({ nguoi_tao: 'a' }, 'b')).not.toThrow();
  });
});

describe('tạm ứng – hoàn ứng', () => {
  it('chỉ hoàn ứng nhận bằng cách trừ tạm ứng mới phải chọn phiếu', () => {
    expect(can_chon_tam_ung('hoan_ung', { HinhThuc: TRU_TAM_UNG })).toBe(true);
    expect(can_chon_tam_ung('hoan_ung', { HinhThuc: 'Tiền mặt' })).toBe(false);
    expect(can_chon_tam_ung(null, { HinhThuc: TRU_TAM_UNG })).toBe(false);
  });

  it.each([
    ['chi vượt tạm ứng', 1500, 1000, false, { tru: 1000, chi: 500, thu: 0 }],
    ['chi ít hơn, giữ dư', 600, 1000, false, { tru: 600, chi: 0, thu: 0 }],
    ['chi ít hơn, quyết toán hết', 600, 1000, true, { tru: 600, chi: 0, thu: 400 }],
    ['chi đúng bằng', 1000, 1000, true, { tru: 1000, chi: 0, thu: 0 }],
  ])('%s', (_ten, so_tien, con_du, het, ra) => {
    expect(quyet_toan_tam_ung({ so_tien, con_du, het })).toEqual(ra);
  });

  it('tạm ứng đã hết thì chặn', () => {
    expect(() => quyet_toan_tam_ung({ so_tien: 1, con_du: 0, het: false })).toThrow(
      'đã được quyết toán hết',
    );
  });

  it('còn dư trừ cả phần đã trừ và phần đã thu lại', () => {
    expect(
      con_du_tam_ung(1000, [
        { tru: 300, thu: 0 },
        { tru: 200, thu: 500 },
      ]),
    ).toBe(0);
    expect(con_du_tam_ung(1000, [])).toBe(1000);
  });
});

describe('biểu mẫu: chặn đầu vào sai', () => {
  const tien = [{ k: 'SoTien', t: 'Số tiền', type: 'money' as const }];
  it('số tiền dạng số có phần lẻ bị chặn, không nhân mười', () => {
    expect(() => chuan_bieu_mau(tien, { SoTien: 1000.5 })).toThrow('số nguyên đồng');
    expect(chuan_bieu_mau(tien, { SoTien: 1000 }).so_tien).toBe(1000);
  });
  it('giá trị không phải chuỗi hay số bị chặn', () => {
    expect(() => chuan_bieu_mau(tien, { SoTien: { a: 1 } })).toThrow('không hợp lệ');
  });
  it('ngày không có thật bị chặn', () => {
    const f = [{ k: 'TuNgay', t: 'Từ ngày', type: 'date' as const }];
    expect(() => chuan_bieu_mau(f, { TuNgay: '2026-02-31' })).toThrow('chưa đúng ngày');
  });
});

describe('ai xem được đề xuất', () => {
  const buoc: BuocDuyet[] = [{ ten: 'A', ai: 'QLTT', nguoi: ['ql'], kq: '', gc: '' }];
  const d = { nguoi_tao: 'nv', trang_thai: 'cho_duyet' as const, buoc };
  const u = { id: 'x', la_admin: false, xem_nguoi_tao: false, dx_chi: false };
  it('người lạ không xem; người duyệt, người tạo, Admin, DX_XEM trong phạm vi xem được', () => {
    expect(duoc_xem(d, u)).toBe(false);
    expect(duoc_xem(d, { ...u, id: 'ql' })).toBe(true);
    expect(duoc_xem(d, { ...u, id: 'nv' })).toBe(true);
    expect(duoc_xem(d, { ...u, la_admin: true })).toBe(true);
    expect(duoc_xem(d, { ...u, xem_nguoi_tao: true })).toBe(true);
  });
  it('người chi chỉ thấy khi đã duyệt hoặc đã chi', () => {
    expect(duoc_xem(d, { ...u, dx_chi: true })).toBe(false);
    expect(duoc_xem({ ...d, trang_thai: 'da_duyet' }, { ...u, dx_chi: true })).toBe(true);
  });
});

describe('Quản lý duy nhất tự gửi (chủ dự án chốt 2026-12-25)', () => {
  const nguoi = (id: string, vai_tro: NguoiDanhBa['vai_tro'], hoat_dong = true): NguoiDanhBa => ({
    id,
    vai_tro,
    hoat_dong,
    quyen: new Set(),
    quan_ly_truc_tiep: null,
  });
  const luong = [{ ten: '', ai: 'QLTT' }];
  const nguoiDuyet = (req: string, ds: NguoiDanhBa[]) =>
    dung_cap_duyet(luong, req, ds)
      .filter((s) => !s.kq)
      .flatMap((s) => s.nguoi);

  it('chuyển cho mọi Admin đang hoạt động', () => {
    const ds = [nguoi('ql', 'QL'), nguoi('a1', 'AD'), nguoi('a2', 'AD'), nguoi('a3', 'AD', false)];
    expect(nguoiDuyet('ql', ds)).toEqual(['a1', 'a2']);
  });

  it('còn Quản lý khác thì chuyển Quản lý đó, không chuyển Admin', () => {
    const ds = [nguoi('ql', 'QL'), nguoi('ql2', 'QL'), nguoi('a1', 'AD')];
    expect(nguoiDuyet('ql', ds)).toEqual(['ql2']);
  });

  it('không còn ai khác để duyệt thì giữ như cũ: không có cấp chờ', () => {
    expect(nguoiDuyet('ql', [nguoi('ql', 'QL'), nguoi('a1', 'AD', false)])).toEqual([]);
    expect(nguoiDuyet('a1', [nguoi('a1', 'AD')])).toEqual([]);
  });
});
