import { describe, expect, it } from 'vitest';
import {
  dich_vu_dang_dung,
  kiem_chap_nhan,
  kiem_nv_ke_toan,
  la_dich_vu_ke_toan,
  loai_hinh_tu_loai_kh,
  loai_hop_dong_khi_chap_nhan,
  muc_phi_rieng,
  tach_dong_chap_nhan,
  type DongChapNhan,
} from './chap-nhan.js';
import {
  da_thu,
  don_da_dong,
  kiem_doi_trang_thai_don,
  ngay_het_han,
  so_tien_hoa_hong,
  so_tien_hoan,
  so_tien_thu,
  tinh_don,
  tinh_dong_don,
  trang_thai_thanh_toan,
  type DongDonDaLuu,
} from './don-hang.js';

describe('dòng đơn (Sales.js:don_save_, gt_amount_, sale_end_)', () => {
  it('gt_amount_: phần trăm, số tiền có dấu chấm, trống, sai', () => {
    expect(so_tien_hoa_hong('10%', 1_234_567)).toBe(123_457);
    expect(so_tien_hoa_hong('7,5 %', 1000)).toBe(75);
    expect(so_tien_hoa_hong('150.000', 0)).toBe(150_000);
    expect(so_tien_hoa_hong('150000đ', 0)).toBe(150_000);
    expect(so_tien_hoa_hong('', 1000)).toBe(0);
    expect(so_tien_hoa_hong(null, 1000)).toBe(0);
    expect(so_tien_hoa_hong('mười', 1000)).toBeNull();
  });

  it('ngày hết hạn = bắt đầu + n tháng − 1', () => {
    expect(ngay_het_han('2026-01-15', 12)).toBe('2027-01-14');
    expect(ngay_het_han('2026-01-31', 1)).toBe('2026-02-27');
    expect(ngay_het_han('2026-01-15', 0)).toBeNull();
    expect(ngay_het_han(null, 12)).toBeNull();
  });

  it('dòng công ty bán: làm tròn thành tiền, VAT, giá nhập', () => {
    expect(
      tinh_dong_don({
        so_luong: 1.5,
        don_gia: 333_333,
        don_gia_nhap: 100_001,
        thue_vat: 'vat_8',
        ncc_thu: false,
        hhncc_muc: '10%',
      }),
    ).toEqual({
      so_luong: 1.5,
      thanh_tien: 500_000,
      tien_vat: 40_000,
      don_gia_nhap: 100_001,
      thanh_tien_nhap: 150_002,
      hhncc: null,
    });
    expect(
      tinh_dong_don({
        so_luong: 0,
        don_gia: 100,
        don_gia_nhap: 0,
        thue_vat: 'kct',
        ncc_thu: false,
        hhncc_muc: null,
      }),
    ).toMatchObject({ so_luong: 1, thanh_tien: 100, tien_vat: 0 });
  });

  it('dòng NCC thu trực tiếp: không giá nhập, hoa hồng theo mức', () => {
    const d = { so_luong: 2, don_gia: 500_000, don_gia_nhap: 400_000, thue_vat: 'vat_10' };
    expect(tinh_dong_don({ ...d, ncc_thu: true, hhncc_muc: '10%' })).toEqual({
      so_luong: 2,
      thanh_tien: 1_000_000,
      tien_vat: 100_000,
      don_gia_nhap: 0,
      thanh_tien_nhap: 0,
      hhncc: 100_000,
    });
    expect(() => tinh_dong_don({ ...d, ncc_thu: true, hhncc_muc: 'x' })).toThrow('10%');
  });
});

describe('tổng đơn (Sales.js:don_calc_, don_ttStatus_)', () => {
  const ban = (tt: number, vat: number, nhap = 0): DongDonDaLuu => ({
    ncc_thu: false,
    thanh_tien: tt,
    tien_vat: vat,
    thanh_tien_nhap: nhap,
    hhncc: 0,
    ncc_da_thu: false,
  });
  const ncc = (tt: number, vat: number, hh: number, xn = false): DongDonDaLuu => ({
    ncc_thu: true,
    thanh_tien: tt,
    tien_vat: vat,
    thanh_tien_nhap: 0,
    hhncc: hh,
    ncc_da_thu: xn,
  });
  const co_ban = {
    trang_thai: 'moi',
    co_nguoi_gioi_thieu: false,
    ty_le_hh: 0,
    hhngt_gt: 0,
    hhngt_gt_tay: false,
    hhgt_kieu: null,
    hhgt_muc: null,
    da_thu: 0,
    hh_da_nhan: 0,
  };

  it('trạng thái thanh toán', () => {
    expect(trang_thai_thanh_toan(100, 0)).toBe('chua_thanh_toan');
    expect(trang_thai_thanh_toan(0, 0)).toBe('da_thanh_toan');
    expect(trang_thai_thanh_toan(100, 40)).toBe('thanh_toan_mot_phan');
    expect(trang_thai_thanh_toan(100, 100)).toBe('da_thanh_toan');
    expect(trang_thai_thanh_toan(100, -5)).toBe('chua_thanh_toan');
  });

  it('đã thu: thu cộng, chi trừ', () => {
    expect(
      da_thu([
        { loai: 'thu', so_tien: 500 },
        { loai: 'chi', so_tien: 200 },
        { loai: null, so_tien: 50 },
      ]),
    ).toBe(350);
  });

  it('đơn có người giới thiệu và dòng NCC', () => {
    const t = tinh_don({
      ...co_ban,
      co_nguoi_gioi_thieu: true,
      ty_le_hh: 10,
      hhngt_gt: 30_000,
      hhngt_gt_tay: true,
      dong: [ban(2_000_000, 160_000, 500_000), ncc(1_000_000, 100_000, 100_000, true)],
      da_thu: 1_000_000,
      hh_da_nhan: 40_000,
    });
    expect(t).toEqual({
      tong_tien_hang: 2_000_000,
      tien_vat: 160_000,
      tong_tien: 2_160_000,
      tong_gia_nhap: 500_000,
      hoa_hong: 230_000,
      loi_nhuan: 2_000_000 - 500_000 - 200_000 + 100_000 - 30_000,
      da_thu: 1_000_000,
      con_lai: 1_160_000,
      trang_thai_tt: 'thanh_toan_mot_phan',
      gia_tri_gt: 1_100_000,
      hoa_hong_ncc: 100_000,
      hhncc_da_xn: 100_000,
      hhncc_da_nhan: 40_000,
      tt_hoa_hong_ncc: 'nhan_mot_phan',
      hhngt_gt: 30_000,
    });
  });

  it('trạng thái hoa hồng NCC', () => {
    const t = (xn: boolean, nhan: number) =>
      tinh_don({ ...co_ban, dong: [ncc(100, 0, 10, xn)], hh_da_nhan: nhan }).tt_hoa_hong_ncc;
    expect(t(false, 0)).toBe('cho_ncc_xac_nhan');
    expect(t(true, 0)).toBe('cho_nhan_hoa_hong');
    expect(t(true, 10)).toBe('da_nhan_du');
    expect(tinh_don({ ...co_ban, dong: [ban(100, 0)] }).tt_hoa_hong_ncc).toBeNull();
  });

  it('chỉ có dòng NCC: NCC thu trực tiếp; hoa hồng NGT trên NCC chỉ khi có hhncc', () => {
    const t = tinh_don({
      ...co_ban,
      co_nguoi_gioi_thieu: true,
      hhngt_gt: 9,
      dong: [ncc(1000, 100, 0)],
    });
    expect(t).toMatchObject({ trang_thai_tt: 'ncc_thu_truc_tiep', tong_tien: 0, hoa_hong: 0 });
  });

  it('hoa hồng NGT trên phần NCC theo cách tính của người giới thiệu', () => {
    const t = (hhgt_kieu: string | null, hhgt_muc: number | null) =>
      tinh_don({
        ...co_ban,
        co_nguoi_gioi_thieu: true,
        ty_le_hh: 20,
        hhgt_kieu,
        hhgt_muc,
        dong: [ncc(1_000_000, 100_000, 150_000)],
      }).hhngt_gt;
    expect(t(null, 99)).toBe(30_000);
    expect(t('hoa_hong_cong_ty_nhan', 50)).toBe(75_000);
    expect(t('gia_ncc_ban', 5)).toBe(50_000);
    expect(t('so_tien_moi_don', 40_000)).toBe(40_000);
    expect(t('khong_tinh', 10)).toBe(0);
  });

  it('đơn hủy: không còn lại, không lợi nhuận, không hoa hồng', () => {
    const t = tinh_don({
      ...co_ban,
      trang_thai: 'huy',
      co_nguoi_gioi_thieu: true,
      ty_le_hh: 10,
      dong: [ban(1000, 80), ncc(500, 0, 50, true)],
    });
    expect(t).toMatchObject({
      tong_tien: 1080,
      con_lai: 0,
      loi_nhuan: 0,
      hoa_hong: 0,
      hoa_hong_ncc: 0,
      hhncc_da_xn: 0,
      tt_hoa_hong_ncc: null,
    });
  });
});

describe('trạng thái, thu và hoàn tiền (don_save_, don_pay_, don_refund_)', () => {
  it('đổi trạng thái', () => {
    expect(don_da_dong('hoan_thanh')).toBe(true);
    expect(don_da_dong('da_giao')).toBe(false);
    const p = { hien_tai: 'moi', moi: 'huy', da_thu: 0, mo_lai_duoc: false };
    expect(() => kiem_doi_trang_thai_don(p)).not.toThrow();
    expect(() => kiem_doi_trang_thai_don({ ...p, da_thu: 1 })).toThrow('Hoàn tiền');
    expect(() => kiem_doi_trang_thai_don({ ...p, hien_tai: 'huy', moi: 'moi' })).toThrow('quản lý');
    expect(() =>
      kiem_doi_trang_thai_don({ ...p, hien_tai: 'huy', moi: 'moi', mo_lai_duoc: true }),
    ).not.toThrow();
  });

  const thu = { trang_thai: 'moi', con_lai: 1000, ngay: '2026-11-28', hom_nay: '2026-11-28' };

  it('thu tiền', () => {
    expect(so_tien_thu(thu)).toBe(1000);
    expect(so_tien_thu({ ...thu, so_tien: 400.4 })).toBe(400);
    expect(() => so_tien_thu({ ...thu, so_tien: 1001 })).toThrow('vượt');
    expect(() => so_tien_thu({ ...thu, so_tien: 0 })).toThrow('lớn hơn 0');
    expect(() => so_tien_thu({ ...thu, con_lai: 0 })).toThrow('thu đủ');
    expect(() => so_tien_thu({ ...thu, trang_thai: 'huy' })).toThrow('hủy');
    expect(() => so_tien_thu({ ...thu, ngay: '2026-11-29' })).toThrow('sau hôm nay');
  });

  it('hoàn tiền', () => {
    const h = { da_thu: 500, ngay: '2026-11-28', hom_nay: '2026-11-28' };
    expect(so_tien_hoan({ ...h, so_tien: 500 })).toBe(500);
    expect(() => so_tien_hoan({ ...h, so_tien: 501 })).toThrow('không vượt');
    expect(() => so_tien_hoan({ ...h, so_tien: -1 })).toThrow('lớn hơn 0');
    expect(() => so_tien_hoan({ ...h, so_tien: 1, ngay: '2027-01-01' })).toThrow('sau hôm nay');
  });
});

describe('chấp nhận báo giá (Business.js:quote_accept_)', () => {
  it('chỉ báo giá còn mở', () => {
    expect(() => kiem_chap_nhan('khach_dong_y')).not.toThrow();
    expect(() => kiem_chap_nhan('chap_nhan')).toThrow('trước đó');
    expect(() => kiem_chap_nhan('tu_choi')).toThrow('Chỉ chấp nhận');
    expect(() => kiem_chap_nhan(null)).toThrow('Chỉ chấp nhận');
  });

  it('tách dịch vụ định kỳ và một lần, bỏ dòng tùy chọn', () => {
    const d = (x: Partial<DongChapNhan> & { ten: string }) => ({
      tuy_chon: false,
      ncc_thu: false,
      cach_tinh_phi: 'co_dinh',
      chu_ky_thu: null,
      loai_sp: null,
      ...x,
    });
    const r = tach_dong_chap_nhan([
      d({ ten: 'thang', chu_ky_thu: 'thang' }),
      d({ ten: 'nam_sp', chu_ky_thu: 'nam', loai_sp: 'chu_ky_so' }),
      d({ ten: 'bac', cach_tinh_phi: 'bac_thang' }),
      d({ ten: 'mot', chu_ky_thu: 'mot_lan' }),
      d({ ten: 'ncc', chu_ky_thu: 'thang', ncc_thu: true }),
      d({ ten: 'tuy', chu_ky_thu: 'thang', tuy_chon: true }),
    ]);
    expect(r.dinh_ky.map((x) => x.ten)).toEqual(['thang', 'bac']);
    expect(r.mot_lan.map((x) => x.ten)).toEqual(['nam_sp', 'mot', 'ncc']);
  });

  it('mức phí riêng, loại hợp đồng, loại hình', () => {
    expect(muc_phi_rieng({ cach_tinh_phi: 'co_dinh', don_gia: 900, gia_chuan: 1000 })).toBe(900);
    expect(muc_phi_rieng({ cach_tinh_phi: 'co_dinh', don_gia: 1000, gia_chuan: 1000 })).toBeNull();
    expect(muc_phi_rieng({ cach_tinh_phi: 'bac_thang', don_gia: 5, gia_chuan: 0 })).toBeNull();
    expect(loai_hop_dong_khi_chap_nhan(['phap_ly'])).toBe('dich_vu_phap_ly_dkkd');
    expect(loai_hop_dong_khi_chap_nhan(['phap_ly', 'san_pham_so'])).toBe('dich_vu_ke_toan');
    expect(loai_hop_dong_khi_chap_nhan([])).toBe('dich_vu_ke_toan');
    expect(['ho_kinh_doanh', 'ca_nhan', null].map(loai_hinh_tu_loai_kh)).toEqual([
      'ho_kinh_doanh',
      'khac',
      'tnhh_1_tv',
    ]);
  });

  it('dịch vụ kế toán đang dùng và NV kế toán', () => {
    expect(['ke_toan', 'thue', 'bao_hiem', 'phap_ly', null].map(la_dich_vu_ke_toan)).toEqual([
      true,
      true,
      true,
      false,
      false,
    ]);
    const hn = '2026-11-28';
    const dv = { trang_thai: 'dang_dung', tu_ngay: '2026-01-01', den_ngay: null };
    expect(dich_vu_dang_dung(dv, hn)).toBe(true);
    expect(dich_vu_dang_dung({ ...dv, den_ngay: '2026-11-01' }, hn)).toBe(true);
    expect(dich_vu_dang_dung({ ...dv, den_ngay: '2026-10-31' }, hn)).toBe(false);
    expect(dich_vu_dang_dung({ ...dv, tu_ngay: '2026-12-01' }, hn)).toBe(false);
    expect(dich_vu_dang_dung({ ...dv, trang_thai: 'tam_dung' }, hn)).toBe(false);

    const nv = { ho_ten: 'An', dang_hoat_dong: true, mang: null };
    expect(() => kiem_nv_ke_toan(nv)).not.toThrow();
    expect(() => kiem_nv_ke_toan(null)).toThrow('Chọn');
    expect(() => kiem_nv_ke_toan({ ...nv, dang_hoat_dong: false })).toThrow('không hợp lệ');
    expect(() => kiem_nv_ke_toan({ ...nv, mang: 'phap_ly' })).toThrow('Pháp lý');
  });
});
