import { describe, expect, it } from 'vitest';
import { chuyen_so_lieu } from './bao-cao-nv.js';

describe('chuyển số liệu báo cáo công việc', () => {
  it('đổi khóa và nhãn trạng thái, không tính lại', () => {
    const s = chuyen_so_lieu(
      {
        tu: '2026-09-01',
        den: '2026-09-31',
        tinhLuc: '2026-10-01 08:00:00',
        khach: { tong: 5, dangHopTac: 4 },
        congViec: { hoanThanh: 9, tyLeDungHan: null, theoDanhMuc: { Khác: 9 } },
        dsHoanThanh: [{ MaCV: 'CV000001', TrangThai: 'Hoàn thành', QuaHan: true }],
      },
      '2026-09-01',
      '2026-09-30',
    );
    expect(s.khach).toEqual({ tong: 5, dang_hop_tac: 4 });
    expect(s.cong_viec).toMatchObject({ hoan_thanh: 9, ty_le_dung_han: null });
    expect(s.ds_hoan_thanh[0]).toMatchObject({
      ma: 'CV000001',
      trang_thai: 'hoan_thanh',
      qua_han: true,
      han_xu_ly: null,
    });
    expect(s.den).toBe('2026-09-31');
  });
});
