import { describe, expect, it } from 'vitest';
import { dong_bo_viec_tu_phieu, hanh_dong_lich_su } from './bao-cao-thue.js';
import { ENUM_VIEC_DINH_KY, HANH_DONG_TRA_VE } from './enum-viec-dinh-ky.js';

describe('hanh_dong_lich_su (Q9)', () => {
  const ma = (...a: Parameters<typeof hanh_dong_lich_su>) => hanh_dong_lich_su(...a);

  it('chọn mã theo thao tác và kết quả', () => {
    expect(ma({ thao_tac: 'approve', cap: 1, trang_thai_moi: 'cho_gd_duyet' })).toEqual([
      'duyet_tn',
    ]);
    expect(ma({ thao_tac: 'approve', cap: 2, trang_thai_moi: 'da_duyet' })).toEqual(['duyet_gd']);
    expect(ma({ thao_tac: 'approve', cap: 1, trang_thai_moi: 'hoan_tat' })).toEqual([
      'duyet_tn',
      'hoan_tat',
    ]);
    expect(ma({ thao_tac: 'reject', trang_thai_moi: 'tra_ve' })).toEqual(['tra_ve']);
    expect(ma({ thao_tac: 'resolve', trang_thai_moi: 'tra_ve' })).toEqual(['khac']);
    expect(ma({ thao_tac: 'sendKH', trang_thai_moi: 'cho_kh_duyet' })).toEqual(['gui_kh']);
    expect(ma({ thao_tac: 'khDecide', trang_thai_moi: 'da_duyet' })).toEqual(['kh_duyet']);
    expect(ma({ thao_tac: 'khManual', trang_thai_moi: 'tra_ve' })).toEqual(['kh_yeu_cau_sua']);
    expect(ma({ thao_tac: 'filed', trang_thai_moi: 'da_nop_cho_chap_nhan' })).toEqual(['nop_cq']);
    expect(ma({ thao_tac: 'accepted', trang_thai_moi: 'cho_ql_xac_nhan' })).toEqual([
      'cq_chap_nhan',
    ]);
    expect(ma({ thao_tac: 'accepted', trang_thai_moi: 'tra_ve' })).toEqual(['cq_tu_choi']);
    expect(ma({ thao_tac: 'confirm', trang_thai_moi: 'hoan_tat' })).toEqual([
      'ql_xac_nhan',
      'hoan_tat',
    ]);
    expect(ma({ thao_tac: 'confirm', trang_thai_moi: 'da_nop_cho_chap_nhan' })).toEqual([
      'kiem_tra_lai',
    ]);
    expect(ma({ thao_tac: 'sendResult', trang_thai_moi: 'hoan_tat' })).toEqual(['gui_ket_qua']);
  });

  it('mọi mã thuộc HANH_DONG_BC; ba nhánh trả về đếm vào điểm chất lượng', () => {
    const tat_ca = [
      ma({ thao_tac: 'reject', trang_thai_moi: 'tra_ve' }),
      ma({ thao_tac: 'khDecide', trang_thai_moi: 'tra_ve' }),
      ma({ thao_tac: 'accepted', trang_thai_moi: 'tra_ve' }),
    ].flat();
    for (const m of tat_ca) {
      expect(ENUM_VIEC_DINH_KY.HANH_DONG_BC.ma).toContain(m);
      expect(HANH_DONG_TRA_VE).toContain(m);
    }
  });
});

describe('dong_bo_viec_tu_phieu (chốt 2026-12-11)', () => {
  const p = { can_xac_nhan: false, trang_thai_viec: 'dang_lam', tien_do_viec: 0 };

  it('việc không cần xác nhận: đồng bộ như hệ cũ', () => {
    expect(dong_bo_viec_tu_phieu({ ...p, cong_viec: { trang_thai: 'cho_duyet' } })).toEqual({
      trang_thai: 'cho_duyet',
    });
    expect(
      dong_bo_viec_tu_phieu({
        ...p,
        trang_thai_viec: 'cho_duyet',
        cong_viec: { trang_thai: 'hoan_thanh', tien_do: 100, ngay_hoan_thanh: '2026-12-11' },
      }),
    ).toEqual({ trang_thai: 'hoan_thanh', tien_do: 100, ngay_hoan_thanh: '2026-12-11' });
    expect(
      dong_bo_viec_tu_phieu({
        ...p,
        trang_thai_viec: 'cho_duyet',
        tien_do_viec: 100,
        cong_viec: { trang_thai: 'cho_duyet', tien_do: 90 },
      }),
    ).toEqual({ trang_thai: 'cho_duyet', tien_do: 90 });
  });

  it('việc cần xác nhận: chỉ kéo về Đang làm', () => {
    const x = { ...p, can_xac_nhan: true, trang_thai_viec: 'cho_duyet' };
    expect(dong_bo_viec_tu_phieu({ ...x, cong_viec: { trang_thai: 'cho_duyet' } })).toBeNull();
    expect(
      dong_bo_viec_tu_phieu({ ...x, cong_viec: { trang_thai: 'hoan_thanh', tien_do: 100 } }),
    ).toBeNull();
    expect(
      dong_bo_viec_tu_phieu({ ...x, cong_viec: { trang_thai: 'dang_lam', tien_do: 50 } }),
    ).toEqual({ trang_thai: 'dang_lam', tien_do: 50 });
  });

  it('không đổi gì: không có thay đổi, việc đã đóng, trùng trạng thái', () => {
    expect(dong_bo_viec_tu_phieu({ ...p, cong_viec: undefined })).toBeNull();
    for (const tt of ['hoan_thanh', 'huy']) {
      expect(
        dong_bo_viec_tu_phieu({ ...p, trang_thai_viec: tt, cong_viec: { trang_thai: 'dang_lam' } }),
      ).toBeNull();
    }
    expect(dong_bo_viec_tu_phieu({ ...p, cong_viec: { trang_thai: 'dang_lam' } })).toBeNull();
    expect(
      dong_bo_viec_tu_phieu({ ...p, cong_viec: { trang_thai: 'dang_lam', tien_do: 0 } }),
    ).toBeNull();
  });
});
