import { ENUM_NGHIEP_VU } from '@dnl/domain';
import { describe, expect, it } from 'vitest';
import { LUONG, viTri, viTriBaoCao, type LoaiLuong } from './buoc';

const DANH_MUC = {
  don: 'TT_DON',
  bao_gia: 'TT_BG',
  hop_dong: 'TT_HD',
  du_an: 'TT_DA',
  cong_viec: 'TT_CV',
  co_hoi: 'GD_CH',
} as const;

describe('thanh bước', () => {
  it('mọi trạng thái trong danh mục đều có chỗ trên thanh, và không có mã lạ', () => {
    for (const loai of Object.keys(LUONG) as LoaiLuong[]) {
      const biet = [...LUONG[loai].chinh, ...Object.keys(LUONG[loai].re)].sort();
      expect(biet, loai).toEqual([...ENUM_NGHIEP_VU[DANH_MUC[loai]].ma].sort());
    }
  });

  it('vị trí: bước giữa, bước cuối, rẽ nhánh, rời quy trình', () => {
    expect(viTri('don', 'cho_ho_so')).toEqual({ hien: 2, ngoai: null });
    expect(viTri('don', 'hoan_thanh')).toEqual({ hien: 5, ngoai: null });
    expect(viTri('du_an', 'tam_dung')).toEqual({ hien: 1, ngoai: 'tam_dung' });
    expect(viTri('co_hoi', 'thua')).toEqual({ hien: -1, ngoai: 'thua' });
  });

  it('báo cáo theo quy trình trên phiếu', () => {
    const cac = ['Trưởng nhóm duyệt', 'Khách duyệt', 'Nộp cơ quan'];
    expect(viTriBaoCao(cac, 'nhap')).toBe(-1);
    expect(viTriBaoCao(cac, 'cho_kh_duyet')).toBe(1);
    expect(viTriBaoCao(cac, 'hoan_tat')).toBe(3);
  });
});
