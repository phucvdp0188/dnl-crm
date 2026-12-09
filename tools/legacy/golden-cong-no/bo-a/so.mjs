// G13: sổ chi tiết (`fin_ledger_`) và số liệu đối chiếu (`fin_reconcile_`).
import { KH, cong_no, dich_vu, don_hang, khach, thanh_toan } from './chung.mjs';

const vector_so = (id, mo_ta, du_lieu, hom_nay = '2026-12-08') => ({
  id,
  mo_ta,
  ham: 'fin_ledger_',
  hom_nay,
  du_lieu,
  args: { maKH: KH },
  chay: (ctx, a) => ctx.fin_ledger_(a.maKH),
});

const vector_doi_chieu = (id, mo_ta, du_lieu, { tu = '', den = '' } = {}, hom_nay = '2026-12-08') => ({ // prettier-ignore
  id,
  mo_ta,
  ham: 'fin_reconcile_',
  hom_nay,
  du_lieu,
  args: { maKH: KH, tu, den },
  chay: (ctx, a) => ctx.fin_reconcile_(a.maKH, a.tu, a.den),
});

const CO_BAN = {
  KhachHang: [khach()],
  CH_DichVu: [dich_vu()],
  CongNo: [
    cong_no({ MaCN: 'CN000001', Ky: '2026-08', TongTien: 1_080_000, DaThu: 1_080_000, ConLai: 0, TrangThai: 'Đã thu', DienGiai: '[DVK00001] Kế toán thuế – Phí cố định' }), // prettier-ignore
    cong_no({ MaCN: 'CN000002', Ky: '2026-09', TongTien: 1_080_000, ConLai: 1_080_000, DienGiai: '[DVK00001] Kế toán thuế – Phí cố định' }), // prettier-ignore
  ],
  ThanhToan: [
    thanh_toan({ MaTT: 'PT000001', NgayTT: '2026-09-10', SoTien: 1_080_000, DanhSachCN: 'CN000001:1080000' }), // prettier-ignore
  ],
};

export const KICH_BAN_SO = [
  vector_so('so-co-ban', 'hai dòng phí + một phiếu thu', CO_BAN),
  vector_so('so-co-don-hang', 'thêm đơn hàng và phiếu thu đơn', {
    ...CO_BAN,
    DonHang: [
      don_hang({ MaDon: 'DH000001', NgayDangKy: '2026-08-05', TongTien: 2_000_000, DaThu: 2_000_000, ConLai: 0 }), // prettier-ignore
    ],
    ChiTietDon: [
      { MaDon: 'DH000001', TenDV: 'Chữ ký số 1 năm', CachBan: 'Bán trực tiếp', SoLuong: 1 },
    ],
    ThanhToan: [
      ...CO_BAN.ThanhToan,
      thanh_toan({ MaTT: 'PT000002', MaDon: 'DH000001', NgayTT: '2026-08-06', SoTien: 2_000_000 }),
    ],
  }),
  vector_so('so-hoan-tien-don', 'phiếu Chi gắn đơn (hoàn tiền) vào sổ phía PS', {
    ...CO_BAN,
    DonHang: [don_hang({ MaDon: 'DH000001', NgayDangKy: '2026-08-05', TongTien: 2_000_000, DaThu: 2_000_000, ConLai: 0 })], // prettier-ignore
    ChiTietDon: [{ MaDon: 'DH000001', TenDV: 'Chữ ký số', CachBan: 'Bán trực tiếp', SoLuong: 1 }],
    ThanhToan: [
      ...CO_BAN.ThanhToan,
      thanh_toan({ MaTT: 'PT000002', MaDon: 'DH000001', NgayTT: '2026-08-06', SoTien: 2_000_000 }),
      thanh_toan({ MaTT: 'PT000003', MaDon: 'DH000001', Loai: 'Chi', NgayTT: '2026-09-01', SoTien: 500_000 }), // prettier-ignore
    ],
  }),
  vector_so('so-don-huy-bo-qua', 'đơn Hủy và phiếu của đơn Hủy không vào sổ', {
    ...CO_BAN,
    DonHang: [don_hang({ MaDon: 'DH000001', TongTien: 2_000_000, DaThu: 0, ConLai: 2_000_000, TrangThai: 'Hủy' })], // prettier-ignore
    ThanhToan: [
      ...CO_BAN.ThanhToan,
      thanh_toan({ MaTT: 'PT000002', MaDon: 'DH000001', NgayTT: '2026-08-06', SoTien: 100_000 }),
    ],
  }),
  vector_so('so-phieu-doi-tac-hoa-hong-bo-qua', 'phiếu đối tác và hoa hồng giới thiệu không vào sổ', { // prettier-ignore
    ...CO_BAN,
    ThanhToan: [
      ...CO_BAN.ThanhToan,
      thanh_toan({ MaTT: 'PT000002', DoiTuong: 'Đối tác', NgayTT: '2026-09-11', SoTien: 300_000, DanhSachCN: 'CN000002:300000' }), // prettier-ignore
      thanh_toan({ MaTT: 'PT000003', KhoanMuc: 'Hoa hồng giới thiệu', NgayTT: '2026-09-12', SoTien: 200_000 }), // prettier-ignore
      thanh_toan({ MaTT: 'PT000004', NgayTT: '2026-09-13', SoTien: 150_000 }),
    ],
  }),
  vector_so('so-no-cu-da-thu-khong-phieu', 'nợ cũ có DaThu nhưng không có phiếu → dòng TT "ghi nhận khi lập"', { // prettier-ignore
    KhachHang: [khach()],
    CH_DichVu: [dich_vu()],
    CongNo: [
      cong_no({ MaCN: 'CN000001', Ky: '2024', MaDV: '', ThueVAT: '', TongTien: 5_000_000, DaThu: 2_000_000, ConLai: 3_000_000, TrangThai: 'Thu 1 phần', HanTT: '2025-01-10', DienGiai: '[NOCU] Nợ phí dịch vụ năm 2024' }), // prettier-ignore
    ],
  }),
  vector_so('so-co-giam-tru', 'dòng có giảm trừ: hệ cũ KHÔNG đưa giảm trừ vào sổ (🐞, Q10 đã duyệt sửa)', { // prettier-ignore
    KhachHang: [khach()],
    CH_DichVu: [dich_vu()],
    CongNo: [
      cong_no({ MaCN: 'CN000001', Ky: '2026-09', TongTien: 1_000_000, GiamTru: 400_000, ConLai: 600_000, LyDoGiamTru: 'Xóa nợ không thu được: khách giải thể (Lê Quản Trị, 01/10/2026)' }), // prettier-ignore
    ],
  }),
  vector_so('so-tong-tien-0-bo-qua', 'dòng TongTien = 0 không vào sổ', {
    KhachHang: [khach()],
    CH_DichVu: [dich_vu()],
    CongNo: [
      cong_no({ MaCN: 'CN000001', Ky: '2026-09', TrangThai: 'Chờ số liệu', TongTien: 0, ConLai: 0 }),
      cong_no({ MaCN: 'CN000002', Ky: '2026-08', TongTien: 500_000, ConLai: 500_000 }),
    ],
  }),
  vector_so('so-ky-quy-nam', 'kỳ quý ghi ngày đầu quý, kỳ năm ghi 01/01', {
    KhachHang: [khach()],
    CH_DichVu: [dich_vu()],
    CongNo: [
      cong_no({ MaCN: 'CN000001', Ky: '2026-Q2', TongTien: 3_000_000, ConLai: 3_000_000 }),
      cong_no({ MaCN: 'CN000002', Ky: '2026', TongTien: 9_000_000, ConLai: 9_000_000 }),
      cong_no({ MaCN: 'CN000003', Ky: 'rác', HanTT: '2026-07-10', TongTien: 100_000, ConLai: 100_000 }), // prettier-ignore
    ],
  }),

  // ---- đối chiếu ----
  vector_doi_chieu('doi-chieu-tu-dau', 'không có "từ": mọi dòng vào trong kỳ', CO_BAN),
  vector_doi_chieu('doi-chieu-co-dau-ky', 'từ 01/09/2026: dòng tháng 8 cộng vào đầu kỳ', CO_BAN, {
    tu: '2026-09-01',
    den: '2026-12-08',
  }),
  vector_doi_chieu('doi-chieu-tu-lon-hon-den', 'tu > den → đổi chỗ', CO_BAN, {
    tu: '2026-12-08',
    den: '2026-09-01',
  }),
  vector_doi_chieu('doi-chieu-bo-dong-sau-den', 'dòng sau "den" bị bỏ', CO_BAN, {
    tu: '',
    den: '2026-08-31',
  }),
  vector_doi_chieu(
    'doi-chieu-cuoi-ky-am',
    'khách trả trước → cuối kỳ âm',
    {
      KhachHang: [khach()],
      CH_DichVu: [dich_vu()],
      CongNo: [cong_no({ MaCN: 'CN000001', Ky: '2026-09', TongTien: 1_000_000, DaThu: 1_000_000, ConLai: 0, TrangThai: 'Đã thu' })], // prettier-ignore
      ThanhToan: [
        thanh_toan({ MaTT: 'PT000001', NgayTT: '2026-09-10', SoTien: 1_500_000, DanhSachCN: 'CN000001:1000000, CN000002:500000' }), // prettier-ignore
      ],
    },
    {},
  ),
  vector_doi_chieu('doi-chieu-ky-quy-nam', 'kỳ quý và năm trong khoảng đối chiếu', {
    KhachHang: [khach()],
    CH_DichVu: [dich_vu()],
    CongNo: [
      cong_no({ MaCN: 'CN000001', Ky: '2026-Q1', TongTien: 3_000_000, ConLai: 3_000_000 }),
      cong_no({ MaCN: 'CN000002', Ky: '2026', TongTien: 9_000_000, ConLai: 9_000_000 }),
    ],
  }, { tu: '2026-02-01', den: '2026-12-08' }),
];
