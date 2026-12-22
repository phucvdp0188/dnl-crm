/** Vector viết tay từ `Bosung.js:bs_noLoai_`, `bs_noLine_`, `bs_noCtx_`, `cq_payInfo_`. */
import { describe, expect, it } from 'vitest';
import {
  bien_thong_bao_nop,
  loai_thong_bao_nop,
  type KhoanNop,
  type NguonThongBaoNop,
} from './thong-bao-nop.js';

const thue: KhoanNop = {
  loai: 'thue',
  loai_thue: 'GTGT',
  khoan: null,
  ky: '2026-09',
  con_no: 2_500_000,
  tien_phat: 12_000,
  so_lao_dong: 0,
  quy_luong: 0,
  han_nop: '2026-10-20',
};
const bhxh: KhoanNop = {
  ...thue,
  loai: 'bao_hiem',
  loai_thue: null,
  khoan: 'bhxh_bhyt_bhtn',
  ky: '2026-08',
  con_no: 1_000_000,
  tien_phat: 0,
  so_lao_dong: 3,
  han_nop: '2026-09-30',
};
const kpcd: KhoanNop = {
  ...bhxh,
  khoan: 'kinh_phi_cong_doan',
  con_no: 200_000,
  so_lao_dong: 0,
  quy_luong: 10_000_000,
  han_nop: null,
};
const nguon = (khoan: KhoanNop[], them: Partial<NguonThongBaoNop> = {}): NguonThongBaoNop => ({
  khoan,
  co_quan: [],
  khach: { ten_dn: 'Công ty Đại Phát', mst: '0312345678' },
  ty_le_kpcd: 2,
  hom_nay: '2026-10-05',
  ...them,
});

describe('loai_thong_bao_nop', () => {
  it('chỉ nhận việc "thông báo" thuế hoặc bảo hiểm', () => {
    expect(loai_thong_bao_nop('Thông báo nộp thuế kỳ 09/2026')).toBe('thue');
    expect(loai_thong_bao_nop('Thông báo nộp bảo hiểm xã hội')).toBe('bao_hiem');
    expect(loai_thong_bao_nop('Thông báo KPCĐ')).toBe('bao_hiem');
    expect(loai_thong_bao_nop('Kê khai thuế GTGT')).toBeNull();
    expect(loai_thong_bao_nop('Thông báo lịch nghỉ')).toBeNull();
    expect(loai_thong_bao_nop(null)).toBeNull();
  });
});

describe('bien_thong_bao_nop', () => {
  it('không có khoản còn nợ thì để trống', () => {
    expect(bien_thong_bao_nop(nguon([]))).toEqual({});
    expect(bien_thong_bao_nop(nguon([{ ...thue, con_no: 0 }]))).toEqual({});
  });

  it('thuế: dòng khoản, tổng, hạn sớm nhất', () => {
    const b = bien_thong_bao_nop(nguon([thue]));
    expect(b.LoaiNo).toBe('thuế');
    expect(b.NoCanNop).toBe(
      '- GTGT kỳ 09/2026: **2.500.000 đ** (gồm tiền chậm nộp 12.000 đ) – hạn nộp 20/10/2026',
    );
    expect(b).toMatchObject({ TongNo: '2.500.000', HanNop: '20/10/2026', SoKhoanNo: '1' });
    expect(b.ThongTinNop).toBe('');
  });

  it('gộp nhiều loại, sắp theo hạn, khoản không hạn đứng cuối', () => {
    const b = bien_thong_bao_nop(nguon([thue, kpcd, bhxh]));
    expect(b.LoaiNo).toBe('thuế, bảo hiểm xã hội và kinh phí công đoàn');
    expect(b.NoCanNop!.split('\n')).toEqual([
      '- BHXH, BHYT, BHTN kỳ 08/2026 (3 lao động): **1.000.000 đ** – hạn nộp 30/09/2026',
      expect.stringContaining('- GTGT'),
      '- Kinh phí công đoàn (2% quỹ lương 10.000.000 đ) kỳ 08/2026: **200.000 đ**',
    ]);
    expect(b).toMatchObject({ TongNo: '3.700.000', HanNop: '30/09/2026', SoKhoanNo: '3' });
    expect(bien_thong_bao_nop(nguon([thue, bhxh])).LoaiNo).toBe('thuế và bảo hiểm xã hội');
    expect(bien_thong_bao_nop(nguon([kpcd])).LoaiNo).toBe('kinh phí công đoàn');
  });

  it('thông tin nộp: chỉ cơ quan đúng loại, kèm tài khoản, mã đơn vị, nội dung chuyển khoản', () => {
    const co_quan = [
      {
        loai: 'Thuế',
        ten_co_quan: 'Thuế cơ sở 3',
        ma_co_quan: '70101',
        ma_don_vi: null,
        cu_phap_nop: null,
        tai_khoan: [{ so: '7111', nh: 'Kho bạc Nhà nước', ten: null }],
      },
      {
        loai: 'Bảo hiểm xã hội',
        ten_co_quan: 'BHXH Quận 1',
        ma_co_quan: null,
        ma_don_vi: 'TD0001',
        cu_phap_nop: '{MaDonVi} {TenKH} T{Thang}',
        tai_khoan: [],
      },
    ];
    expect(bien_thong_bao_nop(nguon([bhxh], { co_quan })).ThongTinNop).toBe(
      [
        '- BHXH Quận 1',
        '- Mã đơn vị tham gia BHXH: **TD0001**',
        '- Nội dung chuyển khoản: **TD0001 CONG TY DAI PHAT T08/2026**',
      ].join('\n'),
    );
    expect(bien_thong_bao_nop(nguon([thue], { co_quan })).ThongTinNop).toBe(
      '- Thuế cơ sở 3 – mã 70101: STK **7111** tại Kho bạc Nhà nước',
    );
  });
});
