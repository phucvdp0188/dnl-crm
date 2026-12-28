import { describe, expect, it } from 'vitest';
import { co_dong_kpcd, tien_kpcd, ty_le_kpcd } from './c12.js';
import { han_viec_thong_bao, loai_thong_bao_nop, mau_thong_bao_nop } from './thong-bao-nop.js';
import { canh_bao_lech_ky, chon_khach_theo_mst, lech_mst, quy_tac_rieng } from './to-khai.js';

const khach = [
  { id: 'a', mst: '0300000001' },
  { id: 'b', mst: '0300000001-001' },
  { id: 'c', mst: null },
];

describe('nhận khách theo MST (TaxData.js:tk_khByMst_)', () => {
  it('khớp đủ số trước, rồi tới 10 số đầu', () => {
    expect(chon_khach_theo_mst(khach, '0300000001-001')?.id).toBe('b');
    expect(chon_khach_theo_mst(khach, '0300000001')?.id).toBe('a');
    expect(chon_khach_theo_mst(khach, '0300000001-999')?.id).toBe('a');
    expect(chon_khach_theo_mst(khach, '0399999999')).toBeNull();
    expect(chon_khach_theo_mst(khach, '')).toBeNull();
  });
  it('cảnh báo khi MST khác khách đã chọn', () => {
    expect(lech_mst('0300000001', '0300000002')).toBe(true);
    expect(lech_mst('0300000001-001', '0300000001')).toBe(false);
    expect(lech_mst('', '0300000002')).toBe(false);
    expect(lech_mst('0300000001', null)).toBe(false);
  });
});

describe('lệch kỳ với phiếu báo cáo (tk_match_)', () => {
  it('quyết toán năm khớp phiếu cùng năm', () => {
    expect(canh_bao_lech_ky('2026-Q3', '2026-Q3', 'Q')).toBeNull();
    expect(canh_bao_lech_ky('2026-12', '2026', 'Y')).toBeNull();
    expect(canh_bao_lech_ky(null, '2026', 'Y')).toBeNull();
    expect(canh_bao_lech_ky('2026-Q2', '2026-Q3', 'Q')).toContain('khác kỳ của phiếu');
  });
});

it('quy tắc riêng thiếu mã hoặc công thức thì bỏ; loại lạ là Khác', () => {
  expect(quy_tac_rieng('999 | GTGT', '')).toBeNull();
  expect(quy_tac_rieng(' | GTGT | ct40', '')).toBeNull();
  expect(quy_tac_rieng('999 | Linh tinh | ct40', '')?.loai).toBe('khac');
});

describe('kinh phí công đoàn (nb_kpcdDefault_, nb_cfg_)', () => {
  it('theo hồ sơ khách, chưa đặt thì theo lao động', () => {
    expect(co_dong_kpcd(true, false, 0)).toBe(true);
    expect(co_dong_kpcd(false, true, 9)).toBe(false);
    expect(co_dong_kpcd(null, null, 3)).toBe(true);
    expect(co_dong_kpcd(null, true, 0)).toBe(true);
    expect(co_dong_kpcd(null, false, 0)).toBe(false);
  });
  it('tỷ lệ sai thì 2%', () => {
    expect(ty_le_kpcd('2,5')).toBe(2.5);
    expect(ty_le_kpcd('0')).toBe(2);
    expect(ty_le_kpcd('11')).toBe(2);
    expect(ty_le_kpcd(null)).toBe(2);
    expect(tien_kpcd(36_000_000, 2)).toBe(720_000);
  });
});

describe('thông báo nộp (Bosung.js:bs_noNotice_)', () => {
  it('hạn việc trước hạn nộp 2 ngày, không lùi quá hôm nay', () => {
    expect(han_viec_thong_bao('2026-11-20', '2026-11-01')).toBe('2026-11-18');
    expect(han_viec_thong_bao('2026-11-02', '2026-11-01')).toBe('2026-11-01');
    expect(han_viec_thong_bao(null, '2026-12-31')).toBe('2027-01-02');
  });
  it('tên mẫu mặc định tự nhận đúng loại', () => {
    expect(loai_thong_bao_nop(mau_thong_bao_nop('thue').ten_viec)).toBe('thue');
    expect(loai_thong_bao_nop(mau_thong_bao_nop('bao_hiem').ten_viec)).toBe('bao_hiem');
  });
});
