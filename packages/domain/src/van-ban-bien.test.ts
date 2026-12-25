import { describe, expect, it } from 'vitest';
import { chon_mau, ma_goc_theo_mau_vb, type MauChon } from './van-ban.js';
import {
  bang_ho_so,
  dieu_khoan_vat,
  doc_phan_tram_tam_ung,
  gom_ho_so,
  noi_dung_ck_van_ban,
  thong_tin_chuyen_khoan,
  tinh_tam_ung,
  xet_rang_tu_dong,
} from './van-ban-bien.js';

describe('tạm ứng và chuyển khoản (Docs.js:doc_ctx_)', () => {
  it('cài đặt trống = 50%, 0 = trả một lần', () => {
    expect(doc_phan_tram_tam_ung('')).toBe(50);
    expect(doc_phan_tram_tam_ung('0')).toBe(0);
    expect(tinh_tam_ung(1_000_001, 50)).toEqual({
      phan_tram: 50,
      tam_ung: 500_001,
      con_lai: 500_000,
    });
    expect(tinh_tam_ung(900, 0)).toEqual({ phan_tram: 0, tam_ung: 900, con_lai: 900 });
  });
  it('ghép thông tin và nội dung chuyển khoản', () => {
    expect(thong_tin_chuyen_khoan('', 'Cty A', 'NH')).toBe('');
    expect(thong_tin_chuyen_khoan('0123', 'Cty A', 'NH Giả')).toBe('0123 – Cty A tại NH Giả');
    expect(noi_dung_ck_van_ban('', { TenVietTat: 'DNL', SoVB: 'HĐ-01' })).toBe('DNL HD 01');
  });
  it('điều khoản VAT nói riêng lệ phí không chịu thuế', () => {
    expect(dieu_khoan_vat([{ ten_dv: 'Lệ phí môn bài', thue_vat: 'kct' }], 0)).toContain('Lệ phí');
    expect(dieu_khoan_vat([{ ten_dv: 'Tư vấn', thue_vat: 'vat_8' }], 80)).toContain('Đơn giá');
    expect(dieu_khoan_vat([], 0)).toBe('');
  });
});

describe('hồ sơ cần cung cấp', () => {
  const ds = [
    { ten: 'A', ho_so: '- CCCD.\n- Điều lệ' },
    { ten: 'B', ho_so: 'cccd\nBảng lương' },
  ];
  it('gom giấy tờ trùng thành hồ sơ chung', () => {
    expect(gom_ho_so(ds, 2)).toEqual([
      { tieu_de: 'Hồ sơ chung', muc: ['CCCD.'] },
      { tieu_de: 'A', muc: ['Điều lệ'] },
      { tieu_de: 'B', muc: ['Bảng lương'] },
    ]);
    expect(gom_ho_so(ds.slice(0, 1), 1)).toEqual([{ tieu_de: null, muc: ['CCCD.', 'Điều lệ'] }]);
  });
  it('bảng chỉ khi danh mục dùng cú pháp bảng', () => {
    expect(bang_ho_so(ds)).toBeNull();
    expect(bang_ho_so([{ ten: 'A', ho_so: '# Giấy tờ\nCCCD | Bản sao | 2' }])).toEqual([
      { nhom: 'Giấy tờ' },
      { stt: 1, ten: 'CCCD', hinh_thuc: 'Bản sao', so_luong: '2' },
    ]);
  });
});

describe('chon_mau theo MaGoc', () => {
  const m = (code: string, ma_goc: string | null, ap_dung: string | null = null): MauChon => ({
    id: code,
    code,
    ma_goc,
    loai_vb: 'bao_gia',
    ap_dung: ap_dung,
    mac_dinh: false,
    kich_hoat: true,
  });
  const ds = [m('M1', 'BG_TV'), m('M2', 'BG'), m('M3', 'BG_KT', 'Kế toán')];
  const chon = (ma_goc: string | null, nhom: string[] = []) =>
    chon_mau(ds, { loai_vb: 'bao_gia', nhom_dv: nhom, ma_goc })?.code;

  it('kiểu chọn trên hồ sơ thắng; mẫu phụ không tự chọn', () => {
    expect(chon(ma_goc_theo_mau_vb('bao_gia', 'thu_de_xuat_dich_vu'))).toBe('M1');
    expect(chon(null)).toBe('M2');
    expect(chon('BG_TH')).toBe('M2');
  });
  it('nhãn nhóm khớp mã nhóm dịch vụ', () => {
    expect(chon(null, ['ke_toan'])).toBe('M3');
  });
});

describe('"Xét rằng" theo nhóm dịch vụ (Docs.js:HD_XR_NHOM)', () => {
  const xet = (ten_dv: string) =>
    xet_rang_tu_dong({
      hien_trang: null,
      mau_cai_dat: '',
      dich_vu: [
        {
          ma_dv: 'X',
          ten_dv,
          nhom: 'Pháp lý',
          hd_xet_rang: null,
          tv_de_xuat: null,
          tv_luu_y: null,
          tv_cong_viec: null,
          tv_noi_nop: null,
          tv_cam_ket_hoan: null,
        },
      ],
    });

  it.each(['Thành lập hộ kinh doanh', 'Đăng ký mới HKD', 'Hộ kinh doanh đăng ký mới'])(
    '%s',
    (ten) => {
      expect(xet(ten)).toContain('đăng ký thành lập hộ kinh doanh');
      expect(xet(ten)).not.toContain('Luật Doanh nghiệp');
    },
  );
  it.each(['Thay đổi đăng ký hộ kinh doanh', 'Tạm ngừng HKD', 'Hộ kinh doanh giải thể'])(
    '%s',
    (ten) => {
      expect(xet(ten)).toContain('thay đổi / tạm ngừng / chấm dứt hoạt động hộ kinh doanh');
    },
  );
  it('thành lập công ty giữ đoạn doanh nghiệp', () => {
    expect(xet('Thành lập công ty TNHH')).toContain('Luật Doanh nghiệp');
  });
});
