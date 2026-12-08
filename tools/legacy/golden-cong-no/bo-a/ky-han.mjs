// G5, G6: kỳ thu theo chu kỳ dịch vụ, tháng của kỳ, ngày đầu kỳ, hạn thanh toán, hạn thu theo quý.
import { KH, cai_dat, kh_dich_vu, khach, ngay_le } from './chung.mjs';

const thuan = (id, mo_ta, ham, args, chay) => ({
  id,
  mo_ta,
  ham,
  hom_nay: '2026-10-05',
  du_lieu: {},
  args,
  chay,
});

/** Hạn thường trong `debt_generate_`: nextWorkday_(ymd_(tháng sau, HanThanhToanNgay)). */
const vector_han = (id, mo_ta, ky, han_ngay, le = []) => ({
  id,
  mo_ta,
  ham: 'han_thanh_toan',
  hom_nay: '2026-10-05',
  du_lieu: { CH_DanhMuc: [...cai_dat({ HanThanhToanNgay: han_ngay }), ...ngay_le(le)] },
  args: { ky, han_thanh_toan_ngay: han_ngay, ngay_le: le },
  chay: (ctx, a) => {
    const y = Number(a.ky.slice(0, 4));
    const m = Number(a.ky.slice(5, 7));
    const sau = m === 12 ? [y + 1, 1] : [y, m + 1];
    return ctx.nextWorkday_(
      ctx.ymd_(sau[0], sau[1], Number(ctx.setting_('HanThanhToanNgay', 10))),
    );
  },
});

/** Hạn khách thu theo quý: `quyDue_(svc, ky)`. */
const vector_han_quy = (id, mo_ta, ky, han_thu_ngay, cd = {}, le = []) => ({
  id,
  mo_ta,
  ham: 'quyDue_',
  hom_nay: '2026-10-05',
  du_lieu: {
    KhachHang: [khach()],
    KH_DichVu: [kh_dich_vu({ KyThuPhi: 'Quý', HanThuNgay: han_thu_ngay })],
    CH_DanhMuc: [...cai_dat(cd), ...ngay_le(le)],
  },
  args: { idDVK: 'DVK00001', ky, han_thu_ngay, ngay_le: le, cai_dat: cd },
  chay: (ctx, a) => ctx.quyDue_(ctx.db_find_('KH_DichVu', a.idDVK), a.ky),
});

export const KICH_BAN_KY_HAN = [
  // ---- billingKy_ ----
  ...[
    ['Tháng', '2026-09'],
    ['1 lần', '2026-09'],
    ['', '2026-09'],
    ['Quý', '2026-03'],
    ['Quý', '2026-04'],
    ['Quý', '2026-12'],
    ['Năm', '2026-12'],
    ['Năm', '2026-11'],
    ['Gói', '2026-09'],
    ['2 lần', '2026-09'],
  ].map(([chu_ky, thang], i) =>
    thuan(
      `ky-chu-ky-${i + 1}`,
      `billingKy_: chu kỳ "${chu_ky}" cho tháng ${thang}`,
      'billingKy_',
      { chu_ky, thang },
      (ctx, a) => ctx.billingKy_(a.chu_ky, a.thang),
    ),
  ),

  // ---- kyMonths_ ----
  ...['2026-09', '2026-Q1', '2026-Q4', '2026', 'rác', ''].map((ky, i) =>
    thuan(
      `ky-thang-cua-ky-${i + 1}`,
      `kyMonths_("${ky}")`,
      'kyMonths_',
      { ky },
      (ctx, a) => ctx.kyMonths_(a.ky),
    ),
  ),

  // ---- quyOf_ ----
  ...['2026-01', '2026-03', '2026-04', '2026-07', '2026-10', '2026-12'].map((ky, i) =>
    thuan(
      `ky-quy-cua-thang-${i + 1}`,
      `quyOf_("${ky}")`,
      'quyOf_',
      { ky },
      (ctx, a) => ctx.quyOf_(a.ky),
    ),
  ),

  // ---- fin_kyStart_ ----
  ...['2026-05', '2026-Q2', '2026-Q4', '2026', 'rác', ''].map((ky, i) =>
    thuan(
      `ky-ngay-dau-ky-${i + 1}`,
      `fin_kyStart_("${ky}")`,
      'fin_kyStart_',
      { ky },
      (ctx, a) => ctx.fin_kyStart_(a.ky),
    ),
  ),

  // ---- ymd_ (ngày vượt cuối tháng) ----
  ...[
    [2026, 2, 31],
    [2026, 2, 28],
    [2024, 2, 30],
    [2026, 4, 31],
    [2026, 12, 31],
  ].map(([y, m, d], i) =>
    thuan(
      `ky-ymd-${i + 1}`,
      `ymd_(${y}, ${m}, ${d})`,
      'ymd_',
      { y, m, d },
      (ctx, a) => ctx.ymd_(a.y, a.m, a.d),
    ),
  ),

  // ---- hạn thanh toán thường ----
  vector_han('han-thu-bay', 'ngày 10 rơi thứ Bảy (kỳ 2026-09 → 10/10/2026)', '2026-09', 10),
  vector_han('han-chu-nhat', 'ngày 10 rơi Chủ nhật (kỳ 2026-04 → 10/05/2026)', '2026-04', 10),
  vector_han('han-ngay-thuong', 'ngày 10 là ngày làm việc (kỳ 2026-11)', '2026-11', 10),
  vector_han(
    'han-le-lien-nhau',
    'kỳ 2026-12 → 10/01/2027 Chủ nhật, 11 và 12/01 là ngày lễ',
    '2026-12',
    10,
    ['2027-01-11', '2027-01-12'],
  ),
  vector_han('han-ngay-31-thang-2', 'HanThanhToanNgay = 31, tháng sau là tháng 2', '2026-01', 31),
  vector_han('han-sang-nam-sau', 'kỳ tháng 12 → hạn sang năm sau', '2026-12', 15),

  // ---- hạn thu theo quý ----
  vector_han_quy('han-quy-mac-dinh', 'HanThuNgay = 0 → lấy cài đặt HanThuQuyNgay', '2026-02', 0, {
    HanThuQuyNgay: 10,
  }),
  vector_han_quy(
    'han-quy-khong-cai-dat',
    'HanThuNgay = 0, không có cài đặt → mặc định 10',
    '2026-02',
    0,
  ),
  vector_han_quy('han-quy-kep-28', 'HanThuNgay = 29 → kẹp 28', '2026-02', 29),
  vector_han_quy('han-quy-kep-1', 'HanThuNgay = -5 → kẹp 1', '2026-02', -5),
  vector_han_quy('han-quy-cuoi-nam', 'kỳ 2026-12 → tháng 1 năm sau', '2026-12', 10),
  vector_han_quy('han-quy-giua-quy', 'kỳ 2026-07 (giữa quý 3) → 10/10/2026 thứ Bảy', '2026-07', 10),
  vector_han_quy('han-quy-le', 'hạn quý rơi ngày lễ', '2026-02', 10, {}, [
    '2026-04-10',
    '2026-04-11',
  ]),

  // ---- nextWorkday_, addDays_, diffDays_ ----
  {
    id: 'han-ngay-lam-viec-ke-tiep',
    mo_ta: 'nextWorkday_ qua cuối tuần và ngày lễ liền nhau',
    ham: 'nextWorkday_',
    hom_nay: '2026-10-05',
    du_lieu: { CH_DanhMuc: ngay_le(['2026-10-12', '2026-10-13']) },
    args: { ngay: '2026-10-10', ngay_le: ['2026-10-12', '2026-10-13'] },
    chay: (ctx, a) => ctx.nextWorkday_(a.ngay),
  },
  ...[
    ['2026-01-31', '2026-02-28'],
    ['2026-01-15', '2026-07-14'],
    ['2026-01-15', '2026-07-15'],
    ['2026-12-31', '2026-12-31'],
    ['2026-12-31', '2026-01-01'],
  ].map(([a, b], i) =>
    thuan(
      `han-so-thang-tron-${i + 1}`,
      `rr_months_("${a}", "${b}")`,
      'rr_months_',
      { tu: a, den: b },
      (ctx, x) => ctx.rr_months_(x.tu, x.den),
    ),
  ),
  {
    id: 'han-cong-ngay-lam-viec',
    mo_ta: 'rr_workdays_: cộng 7 ngày làm việc, có ngày lễ',
    ham: 'rr_workdays_',
    hom_nay: '2026-10-05',
    du_lieu: { CH_DanhMuc: ngay_le(['2026-10-07']) },
    args: { ngay: '2026-10-05', so: 7, ngay_le: ['2026-10-07'] },
    chay: (ctx, a) => ctx.rr_workdays_(a.ngay, a.so),
  },
  {
    id: 'han-cong-ngay-lam-viec-0',
    mo_ta: 'rr_workdays_ với n = 0 → chính ngày đó (không nhảy)',
    ham: 'rr_workdays_',
    hom_nay: '2026-10-05',
    du_lieu: {},
    args: { ngay: '2026-10-10', so: 0, ngay_le: [] },
    chay: (ctx, a) => ctx.rr_workdays_(a.ngay, a.so),
  },
  thuan(
    'han-dien-giai-quy',
    'quyVi_: nhãn quý trong DienGiai',
    'quyVi_',
    { ky: '2026-Q3' },
    (ctx, a) => ctx.quyVi_(a.ky),
  ),
  thuan(
    'han-ky-vi',
    'fin_kyVi_ cho kỳ tháng, quý, năm',
    'fin_kyVi_',
    { ds: ['2026-09', '2026-Q3', '2026', 'rác'] },
    (ctx, a) => a.ds.map((k) => ctx.fin_kyVi_(k)),
  ),
  { ...thuan('han-cn-month', 'cn_month_ đọc tháng từ nhiều dạng', 'cn_month_', { ds: ['2026-9', '09/2026', '2026-13', 'rác', ''] }, (ctx, a) => a.ds.map((v) => ctx.cn_month_(v))), du_lieu: { KhachHang: [khach({ MaKH: KH })] } }, // prettier-ignore
];
