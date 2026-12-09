// G7, G8: lập công nợ tháng (`debt_generate_`) và tính lại (`debt_recalc_`).
// Kết quả so gồm cả danh sách thao tác ghi (dòng công nợ sinh ra, dịch vụ 1 lần bị đóng).
import {
  KH,
  KHUNG_DAY,
  cai_dat,
  cong_no,
  dich_vu,
  hoa_don_thang,
  kh_dich_vu,
  khach,
} from './chung.mjs';

const KH2 = 'KH002';

const vector_lap = (id, mo_ta, du_lieu, { thang = '2026-09', maKH = '', hom_nay = '2026-10-05' } = {}) => ({ // prettier-ignore
  id,
  mo_ta,
  ham: 'debt_generate_',
  hom_nay,
  du_lieu,
  args: { thang, maKH },
  chay: (ctx, a) => ctx.debt_generate_(a.thang, a.maKH),
});

const vector_tinh_lai = (id, mo_ta, du_lieu, { maKH = KH, ky = '2026-09', hom_nay = '2026-10-20' } = {}) => ({ // prettier-ignore
  id,
  mo_ta,
  ham: 'debt_recalc_',
  hom_nay,
  du_lieu,
  args: { maKH, ky },
  chay: (ctx, a) => ctx.debt_recalc_(a.maKH, a.ky),
});

const CO_BAN = {
  CH_DichVu: [dich_vu({ DonGia: 1_000_000 })],
  CH_DanhMuc: cai_dat({ HanThanhToanNgay: 10 }),
};

export const KICH_BAN_LAP = [
  vector_lap('lap-co-ban-hai-khach', 'hai khách, ba dịch vụ cố định', {
    ...CO_BAN,
    CH_DichVu: [dich_vu({ DonGia: 1_000_000 }), dich_vu({ MaDV: 'KT02', TenDV: 'Báo cáo thuế', DonGia: 400_000 })], // prettier-ignore
    KhachHang: [khach(), khach({ MaKH: KH2, TenDN: 'Công ty B', ThueVAT: '10%' })],
    KH_DichVu: [
      kh_dich_vu({ ID: 'DVK00001' }),
      kh_dich_vu({ ID: 'DVK00002', MaDV: 'KT02' }),
      kh_dich_vu({ ID: 'DVK00003', MaKH: KH2 }),
    ],
  }),
  vector_lap('lap-khach-ngung', 'khách Ngừng → bỏ', {
    ...CO_BAN,
    KhachHang: [khach({ TrangThai: 'Ngừng' })],
    KH_DichVu: [kh_dich_vu()],
  }),
  vector_lap('lap-khach-thanh-ly', 'khách Đã thanh lý → bỏ', {
    ...CO_BAN,
    KhachHang: [khach({ TrangThai: 'Đã thanh lý' })],
    KH_DichVu: [kh_dich_vu()],
  }),
  vector_lap('lap-khach-tam-dung-co-tam-ngung-no', 'khách Tạm dừng có TamNgungNo ≤ đầu tháng → bỏ', {
    ...CO_BAN,
    KhachHang: [khach({ TrangThai: 'Tạm dừng', TamNgungNo: '2026-08-15' })],
    KH_DichVu: [kh_dich_vu()],
  }),
  vector_lap('lap-khach-tam-dung-tam-ngung-sau', 'khách Tạm dừng, TamNgungNo sau đầu tháng → vẫn lập', { // prettier-ignore
    ...CO_BAN,
    KhachHang: [khach({ TrangThai: 'Tạm dừng', TamNgungNo: '2026-09-20' })],
    KH_DichVu: [kh_dich_vu()],
  }),
  vector_lap('lap-khach-tam-dung-khong-tam-ngung-no', 'khách Tạm dừng không có TamNgungNo → VẪN lập (⚠ Q17 giữ hành vi cũ)', { // prettier-ignore
    ...CO_BAN,
    KhachHang: [khach({ TrangThai: 'Tạm dừng', TamNgungNo: '' })],
    KH_DichVu: [kh_dich_vu()],
  }),
  vector_lap('lap-dich-vu-tam-dung', 'dòng dịch vụ Tạm dừng → bỏ', {
    ...CO_BAN,
    KhachHang: [khach()],
    KH_DichVu: [kh_dich_vu({ TrangThai: 'Tạm dừng' })],
  }),
  vector_lap('lap-dich-vu-ket-thuc-trong-thang', 'dịch vụ Kết thúc, DenNgay trong tháng → vẫn lập', {
    ...CO_BAN,
    KhachHang: [khach()],
    KH_DichVu: [kh_dich_vu({ TrangThai: 'Kết thúc', DenNgay: '2026-09-20' })],
  }),
  vector_lap('lap-dich-vu-ket-thuc-khong-den-ngay', 'dịch vụ Kết thúc, DenNgay trống → bỏ', {
    ...CO_BAN,
    KhachHang: [khach()],
    KH_DichVu: [kh_dich_vu({ TrangThai: 'Kết thúc', DenNgay: '' })],
  }),
  vector_lap('lap-dich-vu-ket-thuc-truoc-thang', 'dịch vụ Kết thúc, DenNgay trước đầu tháng → bỏ', {
    ...CO_BAN,
    KhachHang: [khach()],
    KH_DichVu: [kh_dich_vu({ TrangThai: 'Kết thúc', DenNgay: '2026-08-31' })],
  }),
  vector_lap('lap-tu-ngay-giua-thang', 'TuNgay giữa tháng → vẫn lập đủ phí kỳ', {
    ...CO_BAN,
    KhachHang: [khach()],
    KH_DichVu: [kh_dich_vu({ TuNgay: '2026-09-15' })],
  }),
  vector_lap('lap-tu-ngay-sau-thang', 'TuNgay sau cuối tháng → bỏ', {
    ...CO_BAN,
    KhachHang: [khach()],
    KH_DichVu: [kh_dich_vu({ TuNgay: '2026-10-01' })],
  }),
  vector_lap('lap-trung-makh-madv', 'hai dòng dịch vụ cùng MaKH + MaDV → chỉ lập dòng đầu (Q6 giữ hành vi cũ)', { // prettier-ignore
    ...CO_BAN,
    KhachHang: [khach()],
    KH_DichVu: [
      kh_dich_vu({ ID: 'DVK00001' }),
      kh_dich_vu({ ID: 'DVK00002', MucPhiRieng: 2_000_000 }),
    ],
  }),
  vector_lap('lap-da-co-dong-nhap-tay', 'đã có dòng cùng khóa MaKH|MaDV|Ky (nhập tay) → bỏ', {
    ...CO_BAN,
    KhachHang: [khach()],
    KH_DichVu: [kh_dich_vu()],
    CongNo: [cong_no({ TongTien: 500_000, ConLai: 500_000, DienGiai: 'Nhập tay' })],
  }),
  vector_lap('lap-chu-ky-goi', 'chu kỳ Gói → không bao giờ lập', {
    ...CO_BAN,
    CH_DichVu: [dich_vu({ ChuKyThu: 'Gói' })],
    KhachHang: [khach()],
    KH_DichVu: [kh_dich_vu()],
  }),
  vector_lap('lap-chu-ky-quy-thang-9', 'chu kỳ Quý, chạy tháng 9 → kỳ 2026-Q3', {
    ...CO_BAN,
    CH_DichVu: [dich_vu({ ChuKyThu: 'Quý', DonGia: 3_000_000 })],
    KhachHang: [khach()],
    KH_DichVu: [kh_dich_vu()],
  }),
  vector_lap('lap-chu-ky-quy-thang-8', 'chu kỳ Quý, chạy tháng 8 → bỏ', {
    ...CO_BAN,
    CH_DichVu: [dich_vu({ ChuKyThu: 'Quý', DonGia: 3_000_000 })],
    KhachHang: [khach()],
    KH_DichVu: [kh_dich_vu()],
  }, { thang: '2026-08' }),
  vector_lap('lap-chu-ky-nam-thang-12', 'chu kỳ Năm, chạy tháng 12 → kỳ 2026, hạn tháng 1 năm sau', {
    ...CO_BAN,
    CH_DichVu: [dich_vu({ ChuKyThu: 'Năm', DonGia: 12_000_000 })],
    KhachHang: [khach()],
    KH_DichVu: [kh_dich_vu()],
  }, { thang: '2026-12', hom_nay: '2027-01-05' }),
  vector_lap('lap-khach-thu-theo-quy', 'khách thu theo quý: hạn quý + nhãn trong DienGiai + giảm giá', {
    ...CO_BAN,
    KhachHang: [khach()],
    KH_DichVu: [kh_dich_vu({ KyThuPhi: 'Quý', GiamGia: '5%', HanThuNgay: 10 })],
  }),
  vector_lap('lap-cho-so-lieu', 'bậc thang chưa có hóa đơn tháng → Chờ số liệu, TongTien 0', {
    ...CO_BAN,
    CH_DichVu: [dich_vu({ CachTinhPhi: 'Bậc thang' })],
    CH_BacThang: KHUNG_DAY,
    KhachHang: [khach()],
    KH_DichVu: [kh_dich_vu()],
  }),
  vector_lap('lap-0-dong', 'phí 0 đồng → trạng thái Đã thu', {
    ...CO_BAN,
    CH_DichVu: [dich_vu({ DonGia: 0 })],
    KhachHang: [khach()],
    KH_DichVu: [kh_dich_vu()],
  }),
  vector_lap('lap-loc-mot-khach', 'onlyMaKH: chỉ lập cho một khách', {
    ...CO_BAN,
    KhachHang: [khach(), khach({ MaKH: KH2, TenDN: 'Công ty B' })],
    KH_DichVu: [kh_dich_vu({ ID: 'DVK00001' }), kh_dich_vu({ ID: 'DVK00002', MaKH: KH2 })],
  }, { maKH: KH2 }),
  {
    id: 'lap-1lan-hai-thang',
    mo_ta: 'dịch vụ 1 lần: lập tháng 9 rồi tháng 10 → chỉ một dòng, dịch vụ bị đóng',
    ham: 'debt_generate_',
    hom_nay: '2026-11-05',
    du_lieu: {
      ...CO_BAN,
      CH_DichVu: [dich_vu({ ChuKyThu: '1 lần', DonGia: 5_000_000 })],
      KhachHang: [khach()],
      KH_DichVu: [kh_dich_vu()],
    },
    args: { thang: ['2026-09', '2026-10'], maKH: '' },
    chay: (ctx, a) => a.thang.map((t) => ctx.debt_generate_(t, a.maKH)),
  },
  {
    // `pEnd = ymd_(y, m, 31)` nên `DenNgay` ghi vào dịch vụ phải là ngày cuối tháng **thật**
    // (2026-02-28), không phải chuỗi `2026-02-31`.
    id: 'lap-1lan-thang-28-ngay',
    mo_ta: 'dịch vụ 1 lần không có DenNgay, lập tháng 2 → đóng dịch vụ với ngày cuối tháng thật',
    ham: 'debt_generate_',
    hom_nay: '2026-03-05',
    du_lieu: {
      ...CO_BAN,
      CH_DichVu: [dich_vu({ ChuKyThu: '1 lần', DonGia: 3_000_000 })],
      KhachHang: [khach()],
      KH_DichVu: [kh_dich_vu({ DenNgay: '' })],
    },
    args: { thang: '2026-02', maKH: '' },
    chay: (ctx, a) => ctx.debt_generate_(a.thang, a.maKH),
  },
  {
    id: 'lap-1lan-thang-30-ngay',
    mo_ta: 'dịch vụ 1 lần không có DenNgay, lập tháng 4 → đóng dịch vụ ngày 2026-04-30',
    ham: 'debt_generate_',
    hom_nay: '2026-05-05',
    du_lieu: {
      ...CO_BAN,
      CH_DichVu: [dich_vu({ ChuKyThu: '1 lần', DonGia: 3_000_000 })],
      KhachHang: [khach()],
      KH_DichVu: [kh_dich_vu({ DenNgay: '' })],
    },
    args: { thang: '2026-04', maKH: '' },
    chay: (ctx, a) => ctx.debt_generate_(a.thang, a.maKH),
  },
  {
    id: 'lap-chay-bu-hai-lan-cung-thang',
    mo_ta: 'chạy bù: gọi hai lần cùng tháng → lần hai không sinh dòng nào',
    ham: 'debt_generate_',
    hom_nay: '2026-10-05',
    du_lieu: { ...CO_BAN, KhachHang: [khach()], KH_DichVu: [kh_dich_vu()] },
    args: { thang: ['2026-09', '2026-09'], maKH: '' },
    chay: (ctx, a) => a.thang.map((t) => ctx.debt_generate_(t, a.maKH)),
  },

  // ---- G8: tính lại ----
  vector_tinh_lai('tinh-lai-sau-nhap-hoa-don', 'nhập số hóa đơn rồi tính lại dòng Chờ số liệu', {
    ...CO_BAN,
    CH_DichVu: [dich_vu({ CachTinhPhi: 'Bậc thang' })],
    CH_BacThang: KHUNG_DAY,
    KhachHang: [khach()],
    KH_DichVu: [kh_dich_vu()],
    HoaDonThang: [hoa_don_thang({ Ky: '2026-09', SoHD_DauVao: 10, SoHD_DauRa: 15 })],
    CongNo: [
      cong_no({
        TrangThai: 'Chờ số liệu',
        TongTien: 0,
        ConLai: 0,
        DienGiai: '[DVK00001] Kế toán thuế – Chờ số liệu hóa đơn tháng 09/2026',
      }),
    ],
  }),
  vector_tinh_lai('tinh-lai-con-lai-am', 'phí mới nhỏ hơn số đã thu → ConLai âm (Q9 giữ hành vi cũ)', { // prettier-ignore
    ...CO_BAN,
    CH_DichVu: [dich_vu({ DonGia: 1_000_000 })],
    KhachHang: [khach()],
    KH_DichVu: [kh_dich_vu()],
    CongNo: [
      cong_no({
        DonGia: 3_000_000,
        SoTien: 3_000_000,
        TienVAT: 240_000,
        TongTien: 3_240_000,
        DaThu: 2_000_000,
        ConLai: 1_240_000,
        TrangThai: 'Thu 1 phần',
        DienGiai: '[DVK00001] Kế toán thuế – Phí cố định',
      }),
    ],
  }),
  vector_tinh_lai('tinh-lai-da-thu-khong-doi', 'dòng Đã thu không bao giờ tính lại', {
    ...CO_BAN,
    CH_DichVu: [dich_vu({ DonGia: 2_000_000 })],
    KhachHang: [khach()],
    KH_DichVu: [kh_dich_vu()],
    CongNo: [
      cong_no({
        DonGia: 1_000_000,
        SoTien: 1_000_000,
        TienVAT: 80_000,
        TongTien: 1_080_000,
        DaThu: 1_080_000,
        ConLai: 0,
        TrangThai: 'Đã thu',
        DienGiai: '[DVK00001] Kế toán thuế – Phí cố định',
      }),
    ],
  }),
  vector_tinh_lai('tinh-lai-dong-nhap-tay-co-madv', 'dòng nhập tay (không có [DVK…]) nhưng có MaDV → bị ghi đè (🐞 hệ cũ)', { // prettier-ignore
    ...CO_BAN,
    CH_DichVu: [dich_vu({ DonGia: 1_000_000 })],
    KhachHang: [khach()],
    KH_DichVu: [kh_dich_vu()],
    CongNo: [
      cong_no({
        DonGia: 777_000,
        SoTien: 777_000,
        TienVAT: 62_160,
        TongTien: 839_160,
        ConLai: 839_160,
        DienGiai: 'Phí nhập tay theo thỏa thuận',
      }),
    ],
  }),
  vector_tinh_lai('tinh-lai-khong-tim-duoc-dich-vu', 'không có dòng dịch vụ nào khớp → bỏ qua', {
    ...CO_BAN,
    CH_DichVu: [dich_vu({ DonGia: 1_000_000 })],
    KhachHang: [khach()],
    KH_DichVu: [],
    CongNo: [cong_no({ TongTien: 500_000, ConLai: 500_000, DienGiai: 'Nhập tay' })],
  }),
  vector_tinh_lai('tinh-lai-quy-dat-lai-han', 'dòng thu theo quý chưa thu đồng nào → đặt lại HanTT theo quyDue_', { // prettier-ignore
    ...CO_BAN,
    CH_DichVu: [dich_vu({ DonGia: 1_000_000 })],
    KhachHang: [khach()],
    KH_DichVu: [kh_dich_vu({ KyThuPhi: 'Quý', HanThuNgay: 15 })],
    CongNo: [
      cong_no({
        HanTT: '2026-10-12',
        TongTien: 500_000,
        ConLai: 500_000,
        DienGiai: '[DVK00001] Kế toán thuế – Phí cố định · Thu theo Quý 3/2026',
      }),
    ],
  }),
  vector_tinh_lai('tinh-lai-quy-da-thu-giu-han', 'dòng thu theo quý đã thu một phần → giữ HanTT', {
    ...CO_BAN,
    CH_DichVu: [dich_vu({ DonGia: 1_000_000 })],
    KhachHang: [khach()],
    KH_DichVu: [kh_dich_vu({ KyThuPhi: 'Quý', HanThuNgay: 15 })],
    CongNo: [
      cong_no({
        HanTT: '2026-10-12',
        TongTien: 500_000,
        DaThu: 100_000,
        ConLai: 400_000,
        TrangThai: 'Thu 1 phần',
        DienGiai: '[DVK00001] Kế toán thuế – Phí cố định · Thu theo Quý 3/2026',
      }),
    ],
  }),
  vector_tinh_lai('tinh-lai-thang-12-keo-quy-va-nam', 'kỳ tháng 12 → tính lại cả dòng quý 4 và dòng năm', { // prettier-ignore
    ...CO_BAN,
    CH_DichVu: [
      dich_vu({ MaDV: 'KT01', DonGia: 1_000_000 }),
      dich_vu({ MaDV: 'KT02', TenDV: 'Thu theo quý', ChuKyThu: 'Quý', DonGia: 3_000_000 }),
      dich_vu({ MaDV: 'KT03', TenDV: 'Thu theo năm', ChuKyThu: 'Năm', DonGia: 9_000_000 }),
    ],
    KhachHang: [khach()],
    KH_DichVu: [
      kh_dich_vu({ ID: 'DVK00001', MaDV: 'KT01' }),
      kh_dich_vu({ ID: 'DVK00002', MaDV: 'KT02' }),
      kh_dich_vu({ ID: 'DVK00003', MaDV: 'KT03' }),
    ],
    CongNo: [
      cong_no({ MaCN: 'CN000001', Ky: '2026-12', MaDV: 'KT01', TongTien: 1, ConLai: 1, DienGiai: '[DVK00001] Kế toán thuế – Phí cố định' }), // prettier-ignore
      cong_no({ MaCN: 'CN000002', Ky: '2026-Q4', MaDV: 'KT02', TongTien: 2, ConLai: 2, DienGiai: '[DVK00002] Thu theo quý – Phí cố định' }), // prettier-ignore
      cong_no({ MaCN: 'CN000003', Ky: '2026', MaDV: 'KT03', TongTien: 3, ConLai: 3, DienGiai: '[DVK00003] Thu theo năm – Phí cố định' }), // prettier-ignore
      cong_no({ MaCN: 'CN000004', Ky: '2026-11', MaDV: 'KT01', TongTien: 4, ConLai: 4, DienGiai: '[DVK00001] Kế toán thuế – Phí cố định' }), // prettier-ignore
    ],
  }, { ky: '2026-12', hom_nay: '2027-01-05' }),
  vector_tinh_lai('tinh-lai-khach-khong-ton-tai', 'khách không tồn tại → trả 0', {
    ...CO_BAN,
    KhachHang: [],
    KH_DichVu: [],
  }),
];
