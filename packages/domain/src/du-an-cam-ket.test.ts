import { describe, expect, it } from 'vitest';
import { canh_bao_cam_ket, so_ngay_lam_viec_con_lai } from './du-an.js';
import { ngay_hoan_thanh_du_kien } from './lich-lam-viec.js';

const LE = new Set(['2026-09-02']);

describe('hạn cam kết', () => {
  it('đếm từ ngày đủ hồ sơ, bỏ cuối tuần và ngày lễ', () => {
    // Thứ Sáu 28/08: 28, 31/08, 01/09, (nghỉ 02/09), 03/09, 04/09.
    expect(ngay_hoan_thanh_du_kien('2026-08-28', 5, 'ngay_lam_viec', LE)).toBe('2026-09-04');
  });
  it('số ngày làm việc còn lại, âm khi đã qua', () => {
    expect(so_ngay_lam_viec_con_lai('2026-09-04', '2026-09-01', LE)).toBe(2);
    expect(so_ngay_lam_viec_con_lai('2026-09-01', '2026-09-04', LE)).toBe(-2);
    expect(so_ngay_lam_viec_con_lai('2026-09-05', '2026-09-04', LE)).toBe(0);
  });
  it('sắp đến, trễ, dự án đã đóng', () => {
    const p = { han_cam_ket: '2026-09-04', trang_thai: 'dang_thuc_hien', ngay_le: LE };
    expect(canh_bao_cam_ket({ ...p, hom_nay: '2026-08-31' })).toMatchObject({ sap_cam_ket: true });
    expect(canh_bao_cam_ket({ ...p, hom_nay: '2026-08-27' })).toMatchObject({ sap_cam_ket: false });
    expect(canh_bao_cam_ket({ ...p, hom_nay: '2026-09-07' })).toMatchObject({ tre_cam_ket: true });
    expect(canh_bao_cam_ket({ ...p, trang_thai: 'hoan_thanh', hom_nay: '2026-09-07' })).toEqual({
      tre_cam_ket: false,
      sap_cam_ket: false,
      ck_con_lai: null,
    });
  });
});
