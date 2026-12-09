import { describe, expect, it } from 'vitest';
import { ENUM_CONG_NO, ma_loai_nhac_no } from './enum-cong-no.js';
import { ENUM_NGHIEP_VU, ma_enum } from './enum-nghiep-vu.js';

describe('ENUM_CONG_NO', () => {
  it('được gộp vào ENUM_NGHIEP_VU (ETL và DB dùng chung một nguồn)', () => {
    for (const ten of Object.keys(ENUM_CONG_NO)) {
      expect(ENUM_NGHIEP_VU[ten as keyof typeof ENUM_NGHIEP_VU], ten).toBe(
        ENUM_CONG_NO[ten as keyof typeof ENUM_CONG_NO],
      );
    }
  });

  it('mã khớp ADR-007 (mã đã phát hành thì không đổi)', () => {
    expect(ENUM_CONG_NO.TT_CN.ma).toEqual(['cho_so_lieu', 'chua_thu', 'thu_mot_phan', 'da_thu']);
    expect(ENUM_CONG_NO.NGUON_CN.ma).toEqual(['phi_dinh_ky', 'no_cu', 'nhap_tay']);
    expect(ENUM_CONG_NO.LOAI_KY.ma).toEqual(['thang', 'quy', 'nam']);
    expect(ENUM_CONG_NO.LOAI_GIAM_TRU.ma).toContain('xoa_no');
    expect(ENUM_CONG_NO.LOAI_GIAM_TRU.ma).toContain('no_dau_ky_da_thu');
    expect(ENUM_CONG_NO.TT_RR.ma).toContain('da_giai_quyet');
    expect(ma_enum('TT_CN', 'Thu 1 phần')).toBe('thu_mot_phan');
    expect(ma_enum('TT_CN', '')).toBeNull();
    expect(ma_enum('TT_CN', 'Thu một phần')).toBeUndefined();
  });
});

describe('ma_loai_nhac_no', () => {
  it.each([
    ['Tự động', 'tu_dong'],
    ['Gửi tay', 'gui_tay'],
    ['Khác', 'khac'],
    // Hệ cũ ghi thêm chi tiết sau nhãn: khớp theo tiền tố.
    ['Rủi ro nợ', 'rui_ro_ket_qua'],
    ['Rủi ro nợ: lên mức 2', 'rui_ro_ket_qua'],
    ['Thông báo nợ lần 1', 'thong_bao_no_1'],
    ['Thông báo nợ lần 1 (quá hạn 30 ngày)', 'thong_bao_no_1'],
    ['Thông báo nợ lần 2', 'thong_bao_no_2'],
    ['TB tạm ngừng', 'thong_bao_tam_ngung'],
    ['TB tạm ngừng dịch vụ từ 01/12', 'thong_bao_tam_ngung'],
    ['Thông báo tạm ngừng', 'thong_bao_tam_ngung'],
  ])('%s → %s', (nhan, ma) => expect(ma_loai_nhac_no(nhan)).toBe(ma));

  it('ô trống → null; nhãn lạ → null (người gọi ghi "khac" và giữ chuỗi gốc)', () => {
    expect(ma_loai_nhac_no('  ')).toBeNull();
    expect(ma_loai_nhac_no('Nhắc miệng')).toBeNull();
    expect(ma_loai_nhac_no('Rủi ro cao')).toBeNull();
    // Tiền tố phải đúng cả từ: "Rủi ro nợi" không phải nhãn này.
    expect(ma_loai_nhac_no('Rủi ro nợi')).toBeNull();
  });
});
