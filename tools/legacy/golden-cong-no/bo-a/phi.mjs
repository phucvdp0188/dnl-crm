// G1–G4: bậc thang, giá cố định, tính phí 4 nhánh, phụ thu XNK, giảm giá thu theo quý.
// Ca biên theo `docs/golden-test-cong-no.md` mục 4.
import {
  KH,
  KHUNG_DAY,
  bac_thang,
  cai_dat,
  dich_vu,
  hoa_don_thang,
  kh_dich_vu,
  khach,
} from './chung.mjs';

const lay_kh = (ctx, maKH = KH) => ctx.db_find_('KhachHang', maKH);
const lay_dvk = (ctx, id = 'DVK00001') => ctx.db_find_('KH_DichVu', id);

/** priceTier_(kh, maDV, soHD) */
const vector_bac = (id, mo_ta, khung, soHD, them = {}) => ({
  id,
  mo_ta,
  ham: 'priceTier_',
  hom_nay: '2026-10-05',
  du_lieu: {
    KhachHang: [khach(them.khach)],
    CH_DichVu: [dich_vu({ CachTinhPhi: 'Bậc thang' })],
    CH_BacThang: khung,
    ...them.du_lieu,
  },
  args: { maKH: KH, maDV: 'KT01', soHD },
  chay: (ctx, a) => ctx.priceTier_(lay_kh(ctx, a.maKH), a.maDV, a.soHD),
});

/** calcFee_(kh, svc, ky) */
const vector_phi = (id, mo_ta, du_lieu, ky, them = {}) => ({
  id,
  mo_ta,
  ham: 'calcFee_',
  hom_nay: them.hom_nay ?? '2026-10-05',
  du_lieu,
  args: { maKH: them.maKH ?? KH, idDVK: them.idDVK ?? 'DVK00001', ky },
  chay: (ctx, a) => ctx.calcFee_(lay_kh(ctx, a.maKH), lay_dvk(ctx, a.idDVK), a.ky),
});

const KHUNG_KHONG_DONG_0 = [
  bac_thang({ TuSoHD: 1, DenSoHD: 20, MucPhi: 1_000_000 }),
  bac_thang({ TuSoHD: 21, DenSoHD: 50, MucPhi: 1_500_000 }),
];

const KHUNG_LO_HONG = [
  bac_thang({ TuSoHD: 1, DenSoHD: 20, MucPhi: 1_000_000 }),
  bac_thang({ TuSoHD: 30, DenSoHD: 50, MucPhi: 1_500_000 }),
];

export const KICH_BAN_PHI = [
  // ---- G1: priceTier_ ----
  vector_bac('phi-bac-0-co-dong-00', 'n = 0, có dòng 0–0 → bậc "Không có hóa đơn"', KHUNG_DAY, 0),
  vector_bac('phi-bac-0-khong-dong-00', 'n = 0, không có dòng 0–0 → rơi về bậc đầu', KHUNG_KHONG_DONG_0, 0), // prettier-ignore
  vector_bac('phi-bac-bien-tu', 'n đúng biên TuSoHD = 1', KHUNG_DAY, 1),
  vector_bac('phi-bac-bien-den', 'n đúng biên DenSoHD = 20', KHUNG_DAY, 20),
  vector_bac('phi-bac-bien-tu-21', 'n đúng biên TuSoHD = 21', KHUNG_DAY, 21),
  vector_bac('phi-bac-bien-den-50', 'n đúng biên DenSoHD = 50', KHUNG_DAY, 50),
  vector_bac('phi-bac-lo-hong', 'khung có lỗ hổng 21–29, n = 25 → bậc cuối', KHUNG_LO_HONG, 25),
  vector_bac('phi-bac-duoi-bac-dau', 'n nhỏ hơn TuSoHD của bậc đầu → bậc đầu', KHUNG_LO_HONG, 0),
  vector_bac('phi-bac-vuot-51', 'vượt mức đúng TuSoHD: 51 HĐ đã tính 1 bước', KHUNG_DAY, 51),
  vector_bac('phi-bac-vuot-55', 'vượt mức 55 HĐ', KHUNG_DAY, 55),
  vector_bac('phi-bac-vuot-60', 'vượt mức 60 HĐ', KHUNG_DAY, 60),
  vector_bac('phi-bac-vuot-61', 'vượt mức 61 HĐ', KHUNG_DAY, 61),
  vector_bac(
    'phi-bac-tu0-moithem',
    'TuSoHD = 0 có MoiThemHD: tính từ hóa đơn đầu tiên',
    [bac_thang({ TuSoHD: 0, DenSoHD: 0, MucPhi: 300_000, MoiThemHD: 5, PhiThem: 100_000 })],
    3,
  ),
  vector_bac('phi-bac-chua-cai', 'không có dòng bậc thang nào', [], 10),
  vector_bac(
    'phi-bac-khung-rieng-khach',
    'khung riêng khách thắng khung chung',
    [
      ...KHUNG_DAY,
      bac_thang({ MaKH: KH, TuSoHD: 0, DenSoHD: 0, MucPhi: 111_000 }),
      bac_thang({ MaKH: KH, TuSoHD: 1, DenSoHD: 0, MucPhi: 222_000 }),
    ],
    5,
  ),
  vector_bac(
    'phi-bac-khung-linh-vuc',
    'khung lĩnh vực thắng khung chung',
    [...KHUNG_DAY, bac_thang({ LinhVuc: 'Thương mại', TuSoHD: 1, DenSoHD: 0, MucPhi: 333_000 })],
    5,
  ),

  // ---- G2: priceFixed_, bestMatch_, dv_catalog_ ----
  {
    id: 'phi-co-dinh-chung',
    mo_ta: 'giá cố định: chỉ có dòng chung',
    ham: 'priceFixed_',
    hom_nay: '2026-10-05',
    du_lieu: { KhachHang: [khach()], CH_DichVu: [dich_vu({ DonGia: 1_500_000 })] },
    args: { maKH: KH, maDV: 'KT01' },
    chay: (ctx, a) => ctx.priceFixed_(lay_kh(ctx, a.maKH), a.maDV),
  },
  {
    id: 'phi-co-dinh-uu-tien',
    mo_ta: 'giá riêng khách > giá lĩnh vực > giá chung',
    ham: 'priceFixed_',
    hom_nay: '2026-10-05',
    du_lieu: {
      KhachHang: [khach()],
      CH_DichVu: [
        dich_vu({ DonGia: 1_000_000 }),
        dich_vu({ LinhVuc: 'Thương mại', DonGia: 1_200_000 }),
        dich_vu({ MaKH: KH, DonGia: 900_000 }),
      ],
    },
    args: { maKH: KH, maDV: 'KT01' },
    chay: (ctx, a) => ctx.priceFixed_(lay_kh(ctx, a.maKH), a.maDV),
  },
  {
    id: 'phi-co-dinh-linh-vuc',
    mo_ta: 'không có dòng riêng khách → dòng lĩnh vực',
    ham: 'priceFixed_',
    hom_nay: '2026-10-05',
    du_lieu: {
      KhachHang: [khach()],
      CH_DichVu: [
        dich_vu({ DonGia: 1_000_000 }),
        dich_vu({ LinhVuc: 'Thương mại', DonGia: 1_200_000 }),
        dich_vu({ LinhVuc: 'Xây dựng', DonGia: 1_900_000 }),
      ],
    },
    args: { maKH: KH, maDV: 'KT01' },
    chay: (ctx, a) => ctx.priceFixed_(lay_kh(ctx, a.maKH), a.maDV),
  },
  {
    id: 'phi-co-dinh-bo-kichhoat-khong',
    mo_ta: 'dòng KichHoat = Không bị loại; trống = đang kích hoạt',
    ham: 'priceFixed_',
    hom_nay: '2026-10-05',
    du_lieu: {
      KhachHang: [khach()],
      CH_DichVu: [
        dich_vu({ MaKH: KH, DonGia: 700_000, KichHoat: 'Không' }),
        dich_vu({ DonGia: 1_300_000, KichHoat: '' }),
      ],
    },
    args: { maKH: KH, maDV: 'KT01' },
    chay: (ctx, a) => ctx.priceFixed_(lay_kh(ctx, a.maKH), a.maDV),
  },
  {
    id: 'phi-co-dinh-khong-co-dong',
    mo_ta: 'không có dòng nào của mã dịch vụ → 0 đồng',
    ham: 'priceFixed_',
    hom_nay: '2026-10-05',
    du_lieu: { KhachHang: [khach()], CH_DichVu: [dich_vu({ MaDV: 'KT99' })] },
    args: { maKH: KH, maDV: 'KT01' },
    chay: (ctx, a) => ctx.priceFixed_(lay_kh(ctx, a.maKH), a.maDV),
  },
  {
    id: 'phi-catalog-chi-co-dong-khach',
    mo_ta: 'dv_catalog_: không có dòng mặc định → lấy dòng đầu tiên cùng mã (kể cả dòng của khách)',
    ham: 'dv_catalog_',
    hom_nay: '2026-10-05',
    du_lieu: {
      CH_DichVu: [
        dich_vu({ MaKH: KH, CachTinhPhi: 'Bậc thang', ChuKyThu: 'Quý', TenDV: 'Riêng khách' }),
      ],
    },
    args: { maDV: 'KT01' },
    chay: (ctx, a) => ctx.dv_catalog_(a.maDV),
  },
  {
    id: 'phi-catalog-khong-loc-kichhoat',
    mo_ta: 'dv_catalog_ không lọc KichHoat',
    ham: 'dv_catalog_',
    hom_nay: '2026-10-05',
    du_lieu: { CH_DichVu: [dich_vu({ KichHoat: 'Không', CachTinhPhi: 'Bậc thang' })] },
    args: { maDV: 'KT01' },
    chay: (ctx, a) => ctx.dv_catalog_(a.maDV),
  },

  // ---- G3: calcFee_ 4 nhánh × kỳ ----
  vector_phi(
    'phi-nhanh-rieng-thang',
    'nhánh 1: phí riêng theo hợp đồng (bỏ qua cách tính phí)',
    {
      KhachHang: [khach()],
      CH_DichVu: [dich_vu({ CachTinhPhi: 'Bậc thang' })],
      CH_BacThang: KHUNG_DAY,
      KH_DichVu: [kh_dich_vu({ MucPhiRieng: 2_500_000 })],
    },
    '2026-09',
  ),
  vector_phi(
    'phi-nhanh-co-dinh-thang',
    'nhánh 4: cố định, kỳ tháng',
    {
      KhachHang: [khach()],
      CH_DichVu: [dich_vu({ DonGia: 1_000_000 })],
      KH_DichVu: [kh_dich_vu()],
    },
    '2026-09',
  ),
  vector_phi(
    'phi-nhanh-co-dinh-quy',
    'nhánh 4: cố định, kỳ quý – giá của một kỳ thu, không nhân 3',
    {
      KhachHang: [khach()],
      CH_DichVu: [dich_vu({ DonGia: 3_000_000, ChuKyThu: 'Quý' })],
      KH_DichVu: [kh_dich_vu()],
    },
    '2026-Q3',
  ),
  vector_phi(
    'phi-nhanh-co-dinh-nam',
    'nhánh 4: cố định, kỳ năm',
    {
      KhachHang: [khach()],
      CH_DichVu: [dich_vu({ DonGia: 12_000_000, ChuKyThu: 'Năm' })],
      KH_DichVu: [kh_dich_vu()],
    },
    '2026',
  ),
  vector_phi(
    'phi-nhanh-bac-thang-thang',
    'nhánh 2: bậc thang, kỳ tháng, 61 HĐ',
    {
      KhachHang: [khach()],
      CH_DichVu: [dich_vu({ CachTinhPhi: 'Bậc thang' })],
      CH_BacThang: KHUNG_DAY,
      KH_DichVu: [kh_dich_vu()],
      HoaDonThang: [hoa_don_thang({ Ky: '2026-09', SoHD_DauVao: 30, SoHD_DauRa: 31 })],
    },
    '2026-09',
  ),
  vector_phi(
    'phi-nhanh-bac-thang-quy-du',
    'nhánh 2: bậc thang, kỳ quý đủ 3 tháng (cộng phí từng tháng)',
    {
      KhachHang: [khach()],
      CH_DichVu: [dich_vu({ CachTinhPhi: 'Bậc thang', ChuKyThu: 'Quý' })],
      CH_BacThang: KHUNG_DAY,
      KH_DichVu: [kh_dich_vu()],
      HoaDonThang: [
        hoa_don_thang({ ID: 'HD000001', Ky: '2026-07', SoHD_DauVao: 5, SoHD_DauRa: 5 }),
        hoa_don_thang({ ID: 'HD000002', Ky: '2026-08', SoHD_DauVao: 10, SoHD_DauRa: 15 }),
        hoa_don_thang({ ID: 'HD000003', Ky: '2026-09', SoHD_DauVao: 30, SoHD_DauRa: 25 }),
      ],
    },
    '2026-Q3',
  ),
  vector_phi(
    'phi-nhanh-bac-thang-quy-thieu',
    'nhánh 2: bậc thang, kỳ quý thiếu 1 tháng → chờ số liệu',
    {
      KhachHang: [khach()],
      CH_DichVu: [dich_vu({ CachTinhPhi: 'Bậc thang', ChuKyThu: 'Quý' })],
      CH_BacThang: KHUNG_DAY,
      KH_DichVu: [kh_dich_vu()],
      HoaDonThang: [
        hoa_don_thang({ ID: 'HD000001', Ky: '2026-07', SoHD_DauVao: 5, SoHD_DauRa: 5 }),
        hoa_don_thang({ ID: 'HD000003', Ky: '2026-09', SoHD_DauVao: 30, SoHD_DauRa: 25 }),
      ],
    },
    '2026-Q3',
  ),
  vector_phi(
    'phi-nhanh-bac-thang-nam',
    'nhánh 2: bậc thang, kỳ năm → luôn chờ số liệu (kyMonths_ rỗng)',
    {
      KhachHang: [khach()],
      CH_DichVu: [dich_vu({ CachTinhPhi: 'Bậc thang', ChuKyThu: 'Năm' })],
      CH_BacThang: KHUNG_DAY,
      KH_DichVu: [kh_dich_vu()],
      HoaDonThang: [hoa_don_thang({ Ky: '2026-12', SoHD_DauVao: 10, SoHD_DauRa: 10 })],
    },
    '2026',
  ),
  vector_phi(
    'phi-nhanh-bac-thang-chua-co-hoa-don',
    'nhánh 2: chưa có dòng hóa đơn tháng → chờ số liệu',
    {
      KhachHang: [khach()],
      CH_DichVu: [dich_vu({ CachTinhPhi: 'Bậc thang' })],
      CH_BacThang: KHUNG_DAY,
      KH_DichVu: [kh_dich_vu()],
    },
    '2026-09',
  ),
  vector_phi(
    'phi-nhanh-t12-co-dich-vu-khac',
    'nhánh 3: bằng phí tháng 12 của các dịch vụ cùng nhóm',
    {
      KhachHang: [khach()],
      CH_DichVu: [
        dich_vu({ MaDV: 'QT01', TenDV: 'Quyết toán năm', CachTinhPhi: 'Bằng phí tháng 12', ChuKyThu: 'Năm', DonGia: 0 }), // prettier-ignore
        dich_vu({ MaDV: 'KT01', DonGia: 1_000_000 }),
        dich_vu({ MaDV: 'KT02', TenDV: 'Báo cáo thuế', DonGia: 400_000 }),
      ],
      KH_DichVu: [
        kh_dich_vu({ ID: 'DVK00001', MaDV: 'QT01' }),
        kh_dich_vu({ ID: 'DVK00002', MaDV: 'KT01' }),
        kh_dich_vu({ ID: 'DVK00003', MaDV: 'KT02' }),
      ],
    },
    '2026',
  ),
  vector_phi(
    'phi-nhanh-t12-khong-co-dich-vu',
    'nhánh 3: không có dịch vụ nào thỏa → lấy giá cố định',
    {
      KhachHang: [khach()],
      CH_DichVu: [
        dich_vu({ MaDV: 'QT01', TenDV: 'Quyết toán năm', CachTinhPhi: 'Bằng phí tháng 12', ChuKyThu: 'Năm', DonGia: 800_000 }), // prettier-ignore
      ],
      KH_DichVu: [kh_dich_vu({ MaDV: 'QT01' })],
    },
    '2026',
  ),
  vector_phi(
    'phi-nhanh-t12-cho-so-lieu',
    'nhánh 3: dịch vụ tháng 12 đang chờ số liệu → cả dòng chờ số liệu',
    {
      KhachHang: [khach()],
      CH_DichVu: [
        dich_vu({ MaDV: 'QT01', TenDV: 'Quyết toán năm', CachTinhPhi: 'Bằng phí tháng 12', ChuKyThu: 'Năm', DonGia: 0 }), // prettier-ignore
        dich_vu({ MaDV: 'KT01', CachTinhPhi: 'Bậc thang' }),
      ],
      CH_BacThang: KHUNG_DAY,
      KH_DichVu: [
        kh_dich_vu({ ID: 'DVK00001', MaDV: 'QT01' }),
        kh_dich_vu({ ID: 'DVK00002', MaDV: 'KT01' }),
      ],
    },
    '2026',
  ),
  vector_phi(
    'phi-nhanh-t12-ky-thang',
    'nhánh 3: kỳ tháng vẫn lấy tháng 12 cùng năm (⚠ hệ cũ)',
    {
      KhachHang: [khach()],
      CH_DichVu: [
        dich_vu({ MaDV: 'QT01', TenDV: 'Quyết toán năm', CachTinhPhi: 'Bằng phí tháng 12', DonGia: 0 }), // prettier-ignore
        dich_vu({ MaDV: 'KT01', DonGia: 1_000_000 }),
      ],
      KH_DichVu: [
        kh_dich_vu({ ID: 'DVK00001', MaDV: 'QT01' }),
        kh_dich_vu({ ID: 'DVK00002', MaDV: 'KT01' }),
      ],
    },
    '2026-03',
  ),
  vector_phi(
    'phi-nhanh-t12-bo-dich-vu-tam-dung',
    'nhánh 3: bỏ dịch vụ Tạm dừng, dịch vụ khác nhóm, dịch vụ chu kỳ không phải Tháng',
    {
      KhachHang: [khach()],
      CH_DichVu: [
        dich_vu({ MaDV: 'QT01', TenDV: 'Quyết toán năm', CachTinhPhi: 'Bằng phí tháng 12', ChuKyThu: 'Năm', DonGia: 0 }), // prettier-ignore
        dich_vu({ MaDV: 'KT01', DonGia: 1_000_000 }),
        dich_vu({ MaDV: 'KT02', TenDV: 'Tạm dừng', DonGia: 500_000 }),
        dich_vu({ MaDV: 'PL01', TenDV: 'Pháp lý', NhomDV: 'Pháp lý', DonGia: 600_000 }),
        dich_vu({ MaDV: 'KT03', TenDV: 'Thu theo quý', ChuKyThu: 'Quý', DonGia: 700_000 }),
      ],
      KH_DichVu: [
        kh_dich_vu({ ID: 'DVK00001', MaDV: 'QT01' }),
        kh_dich_vu({ ID: 'DVK00002', MaDV: 'KT01' }),
        kh_dich_vu({ ID: 'DVK00003', MaDV: 'KT02', TrangThai: 'Tạm dừng' }),
        kh_dich_vu({ ID: 'DVK00004', MaDV: 'PL01' }),
        kh_dich_vu({ ID: 'DVK00005', MaDV: 'KT03' }),
      ],
    },
    '2026',
  ),

  // ---- VAT ----
  ...['0%', '5%', '8%', '10%', 'KCT', 'KKKNT', ''].map((v) =>
    vector_phi(
      `phi-vat-${v === '' ? 'trong' : v.replace('%', '')}`,
      `VAT theo khách = "${v}"`,
      {
        KhachHang: [khach({ ThueVAT: v })],
        CH_DichVu: [dich_vu({ DonGia: 1_234_567 })],
        KH_DichVu: [kh_dich_vu()],
      },
      '2026-09',
    ),
  ),

  // ---- G4: phụ thu XNK ----
  vector_phi(
    'phi-xnk-tokhai-0',
    'ToKhaiXNK = 0 (có nhập) → không phụ thu dù khách CoXNK = Có',
    {
      KhachHang: [khach({ CoXNK: 'Có', PhuThuXNK: 10 })],
      CH_DichVu: [dich_vu({ DonGia: 1_000_000 })],
      KH_DichVu: [kh_dich_vu()],
      HoaDonThang: [hoa_don_thang({ Ky: '2026-09', ToKhaiXNK: 0 })],
    },
    '2026-09',
  ),
  vector_phi(
    'phi-xnk-tokhai-5',
    'ToKhaiXNK = 5 → có phụ thu',
    {
      KhachHang: [khach({ CoXNK: 'Không', PhuThuXNK: 10 })],
      CH_DichVu: [dich_vu({ DonGia: 1_000_000 })],
      KH_DichVu: [kh_dich_vu()],
      HoaDonThang: [hoa_don_thang({ Ky: '2026-09', ToKhaiXNK: 5 })],
    },
    '2026-09',
  ),
  vector_phi(
    'phi-xnk-tokhai-trong-khach-co',
    'ToKhaiXNK trống → theo hồ sơ khách CoXNK = Có',
    {
      KhachHang: [khach({ CoXNK: 'Có', PhuThuXNK: 10 })],
      CH_DichVu: [dich_vu({ DonGia: 1_000_000 })],
      KH_DichVu: [kh_dich_vu()],
      HoaDonThang: [hoa_don_thang({ Ky: '2026-09', ToKhaiXNK: '' })],
    },
    '2026-09',
  ),
  vector_phi(
    'phi-xnk-khong-co-dong-hoa-don-khach-co',
    'không có dòng hóa đơn tháng → theo hồ sơ khách',
    {
      KhachHang: [khach({ CoXNK: 'Có', PhuThuXNK: 10 })],
      CH_DichVu: [dich_vu({ DonGia: 1_000_000 })],
      KH_DichVu: [kh_dich_vu()],
    },
    '2026-09',
  ),
  vector_phi(
    'phi-xnk-phuthu-0-roi-mac-dinh',
    'khách ghi PhuThuXNK = 0 → rơi về mặc định 10% (🐞 hệ cũ, Q7 đã duyệt sửa)',
    {
      KhachHang: [khach({ CoXNK: 'Có', PhuThuXNK: 0 })],
      CH_DichVu: [dich_vu({ DonGia: 1_000_000 })],
      KH_DichVu: [kh_dich_vu()],
      CH_DanhMuc: cai_dat({ PhuThuXNK_MacDinh: 10 }),
    },
    '2026-09',
  ),
  vector_phi(
    'phi-xnk-ty-le-1-1',
    'tỷ lệ thập phân 1,1% trên 1.234.567 (ca làm tròn)',
    {
      KhachHang: [khach({ CoXNK: 'Có', PhuThuXNK: 1.1 })],
      CH_DichVu: [dich_vu({ DonGia: 1_234_567 })],
      KH_DichVu: [kh_dich_vu()],
    },
    '2026-09',
  ),
  vector_phi(
    'phi-xnk-ty-le-2-5',
    'tỷ lệ thập phân 2,5% trên 1.234.567 (ca làm tròn)',
    {
      KhachHang: [khach({ CoXNK: 'Có', PhuThuXNK: 2.5 })],
      CH_DichVu: [dich_vu({ DonGia: 1_234_567 })],
      KH_DichVu: [kh_dich_vu()],
    },
    '2026-09',
  ),
  vector_phi(
    'phi-xnk-lam-tron-nua-dong',
    'phụ thu 10% của 12.345 = 1.234,5 → 1.235 (nửa đồng lên)',
    {
      KhachHang: [khach({ CoXNK: 'Có', PhuThuXNK: 10 })],
      CH_DichVu: [dich_vu({ DonGia: 12_345 })],
      KH_DichVu: [kh_dich_vu()],
    },
    '2026-09',
  ),
  vector_phi(
    'phi-xnk-nhom-khac',
    'dịch vụ không thuộc nhóm Kế toán → không phụ thu',
    {
      KhachHang: [khach({ CoXNK: 'Có', PhuThuXNK: 10 })],
      CH_DichVu: [dich_vu({ MaDV: 'PL01', NhomDV: 'Pháp lý', DonGia: 1_000_000 })],
      KH_DichVu: [kh_dich_vu({ MaDV: 'PL01' })],
    },
    '2026-09',
  ),
  vector_phi(
    'phi-xnk-bac-thang-tung-thang',
    'bậc thang: phụ thu tính theo từng tháng rồi cộng',
    {
      KhachHang: [khach({ CoXNK: 'Có', PhuThuXNK: 10 })],
      CH_DichVu: [dich_vu({ CachTinhPhi: 'Bậc thang', ChuKyThu: 'Quý' })],
      CH_BacThang: KHUNG_DAY,
      KH_DichVu: [kh_dich_vu()],
      HoaDonThang: [
        hoa_don_thang({ ID: 'HD000001', Ky: '2026-07', SoHD_DauVao: 3, SoHD_DauRa: 2, ToKhaiXNK: 1 }), // prettier-ignore
        hoa_don_thang({ ID: 'HD000002', Ky: '2026-08', SoHD_DauVao: 0, SoHD_DauRa: 0, ToKhaiXNK: 0 }),
        hoa_don_thang({ ID: 'HD000003', Ky: '2026-09', SoHD_DauVao: 20, SoHD_DauRa: 5, ToKhaiXNK: '' }), // prettier-ignore
      ],
    },
    '2026-Q3',
  ),

  // ---- G4: giảm giá khi khách thu theo quý ----
  vector_phi(
    'phi-giam-phan-tram-5',
    'giảm 5% khi khách thu theo quý',
    {
      KhachHang: [khach()],
      CH_DichVu: [dich_vu({ DonGia: 2_640_000 })],
      KH_DichVu: [kh_dich_vu({ KyThuPhi: 'Quý', GiamGia: '5%' })],
    },
    '2026-09',
  ),
  vector_phi(
    'phi-giam-phan-tram-5-5',
    'giảm 5,5% (dấu phẩy thập phân)',
    {
      KhachHang: [khach()],
      CH_DichVu: [dich_vu({ DonGia: 1_234_567 })],
      KH_DichVu: [kh_dich_vu({ KyThuPhi: 'Quý', GiamGia: '5,5%' })],
    },
    '2026-09',
  ),
  ...['2026-07', '2026-08', '2026-09'].map((ky) =>
    vector_phi(
      `phi-giam-tien-250000-${ky.slice(5)}`,
      `giảm 250.000/quý chia 3 tháng – tháng ${Number(ky.slice(5))}`,
      {
        KhachHang: [khach()],
        CH_DichVu: [dich_vu({ DonGia: 2_000_000 })],
        KH_DichVu: [kh_dich_vu({ KyThuPhi: 'Quý', GiamGia: '250.000 đ' })],
      },
      ky,
    ),
  ),
  vector_phi(
    'phi-giam-vuot-base',
    'giảm lớn hơn phí → kẹp bằng phí (min)',
    {
      KhachHang: [khach()],
      CH_DichVu: [dich_vu({ DonGia: 100_000 })],
      KH_DichVu: [kh_dich_vu({ KyThuPhi: 'Quý', GiamGia: '900000' })],
    },
    '2026-09',
  ),
  vector_phi(
    'phi-giam-doc-sai-1-5tr',
    'GiamGia = "1,5tr" bị đọc thành 15 đồng (🐞 hệ cũ)',
    {
      KhachHang: [khach()],
      CH_DichVu: [dich_vu({ DonGia: 1_000_000 })],
      KH_DichVu: [kh_dich_vu({ KyThuPhi: 'Quý', GiamGia: '1,5tr' })],
    },
    '2026-09',
  ),
  vector_phi(
    'phi-giam-ky-quy-khong-ap',
    'kỳ quý: không áp giảm giá (chỉ áp cho kỳ tháng)',
    {
      KhachHang: [khach()],
      CH_DichVu: [dich_vu({ DonGia: 3_000_000, ChuKyThu: 'Quý' })],
      KH_DichVu: [kh_dich_vu({ KyThuPhi: 'Quý', GiamGia: '5%' })],
    },
    '2026-Q3',
  ),
  vector_phi(
    'phi-giam-khong-thu-quy',
    'KyThuPhi trống: không giảm dù có GiamGia',
    {
      KhachHang: [khach()],
      CH_DichVu: [dich_vu({ DonGia: 1_000_000 })],
      KH_DichVu: [kh_dich_vu({ KyThuPhi: '', GiamGia: '5%' })],
    },
    '2026-09',
  ),
  vector_phi(
    'phi-tong-hop-xnk-giam-vat',
    'ví dụ tổng hợp: bậc thang + phụ thu XNK 10% + giảm 5% + VAT 8%',
    {
      KhachHang: [khach({ CoXNK: 'Có', PhuThuXNK: 10, ThueVAT: '8%' })],
      CH_DichVu: [dich_vu({ CachTinhPhi: 'Bậc thang' })],
      CH_BacThang: KHUNG_DAY,
      KH_DichVu: [kh_dich_vu({ KyThuPhi: 'Quý', GiamGia: '5%' })],
      HoaDonThang: [hoa_don_thang({ Ky: '2026-09', SoHD_DauVao: 30, SoHD_DauRa: 25 })],
    },
    '2026-09',
  ),
  vector_phi(
    'phi-am-khong-ve-0',
    'giảm giá lớn hơn phí + phụ thu → SoTien kẹp 0',
    {
      KhachHang: [khach({ ThueVAT: '10%' })],
      CH_DichVu: [dich_vu({ DonGia: 100_000 })],
      KH_DichVu: [kh_dich_vu({ KyThuPhi: 'Quý', GiamGia: '100%' })],
    },
    '2026-09',
  ),
];
