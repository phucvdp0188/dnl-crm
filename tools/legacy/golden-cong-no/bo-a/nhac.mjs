// G14–G17: hạn hiệu lực, khoản quá hạn, chọn mốc nhắc, cấp duyệt gia hạn, quét rủi ro nợ.
import {
  KH,
  NHAN_VIEN,
  cai_dat,
  cong_no,
  dich_vu,
  don_hang,
  gia_han,
  khach,
  ngay_le,
  nguoi_dung,
  nhac_no,
} from './chung.mjs';

const KH2 = 'KH002';
const HOM_NAY = '2026-12-08';

const vector_qua_han = (id, mo_ta, du_lieu, maKH = KH) => ({
  id,
  mo_ta,
  ham: 'fin_overdue_',
  hom_nay: HOM_NAY,
  du_lieu,
  args: { maKH },
  chay: (ctx, a) => ctx.fin_overdue_(a.maKH),
});

const vector_nhac = (id, mo_ta, du_lieu) => ({
  id,
  mo_ta,
  ham: 'fin_nnDaily_',
  hom_nay: HOM_NAY,
  du_lieu,
  args: {},
  chay: (ctx) => {
    const ket_qua = ctx.fin_nnDaily_();
    return { ket_qua, nhac_no: ctx.db_all_('NhacNo').map((l) => ({ MaKH: l.MaKH, Moc: l.Moc, SoTien: l.SoTien, Loai: l.Loai, Kenh: l.Kenh })) }; // prettier-ignore
  },
});

const vector_gia_han = (id, mo_ta, du_lieu, p) => ({
  id,
  mo_ta,
  ham: 'gh_request_',
  hom_nay: HOM_NAY,
  du_lieu,
  args: { user: NHAN_VIEN, p },
  chay: (ctx, a) => {
    ctx.gh_request_(a.user, a.p);
    const g = ctx.db_all_('GiaHanTT').at(-1);
    return { SoTien: g.SoTien, HanCu: g.HanCu, HanMoi: g.HanMoi, Lan: g.Lan, CapDuyet: g.CapDuyet, NguoiDuyet: g.NguoiDuyet, DsCN: g.DsCN }; // prettier-ignore
  },
});

const vector_rui_ro = (id, mo_ta, du_lieu) => ({
  id,
  mo_ta,
  ham: 'rr_scan_',
  hom_nay: HOM_NAY,
  du_lieu,
  args: {},
  chay: (ctx) => ctx.rr_scan_(),
});

const NO_QUA_HAN = {
  KhachHang: [khach()],
  CH_DichVu: [dich_vu()],
  CongNo: [
    cong_no({ MaCN: 'CN000001', Ky: '2026-09', HanTT: '2026-10-12', TongTien: 1_000_000, ConLai: 1_000_000, DienGiai: '[DVK00001] Kế toán thuế – Phí cố định' }), // prettier-ignore
    cong_no({ MaCN: 'CN000002', Ky: '2026-10', HanTT: '2026-11-10', TongTien: 800_000, ConLai: 800_000, DienGiai: '[DVK00001] Kế toán thuế – Phí cố định' }), // prettier-ignore
  ],
};

export const KICH_BAN_NHAC = [
  // ---- G14: hạn hiệu lực, khoản quá hạn ----
  {
    id: 'nhac-han-hieu-luc',
    mo_ta: 'fin_due_: HanGiaHan muộn hơn / sớm hơn / trống',
    ham: 'fin_due_',
    hom_nay: HOM_NAY,
    du_lieu: {
      KhachHang: [khach()],
      CongNo: [
        cong_no({ MaCN: 'CN000001', HanTT: '2026-10-12', HanGiaHan: '2026-12-20' }),
        cong_no({ MaCN: 'CN000002', HanTT: '2026-10-12', HanGiaHan: '2026-09-01' }),
        cong_no({ MaCN: 'CN000003', HanTT: '2026-10-12', HanGiaHan: '' }),
        cong_no({ MaCN: 'CN000004', HanTT: '', HanGiaHan: '' }),
      ],
    },
    args: { ds: ['CN000001', 'CN000002', 'CN000003', 'CN000004'] },
    chay: (ctx, a) => a.ds.map((id) => ({ ma: id, han: ctx.fin_due_(ctx.db_find_('CongNo', id)) })),
  },
  vector_qua_han('nhac-qua-han-co-ban', 'hai khoản quá hạn, sắp theo số ngày trễ giảm dần', NO_QUA_HAN), // prettier-ignore
  vector_qua_han('nhac-qua-han-bo-cho-so-lieu', 'bỏ dòng Chờ số liệu và dòng ConLai ≤ 0', {
    KhachHang: [khach()],
    CH_DichVu: [dich_vu()],
    CongNo: [
      cong_no({ MaCN: 'CN000001', HanTT: '2026-10-12', TrangThai: 'Chờ số liệu', TongTien: 0, ConLai: 0 }), // prettier-ignore
      cong_no({ MaCN: 'CN000002', HanTT: '2026-10-12', TongTien: 500_000, DaThu: 500_000, ConLai: 0, TrangThai: 'Đã thu' }), // prettier-ignore
      cong_no({ MaCN: 'CN000003', HanTT: '2026-10-12', TongTien: 700_000, ConLai: 700_000 }),
    ],
  }),
  vector_qua_han('nhac-qua-han-chua-den-han', 'hạn chưa tới hôm nay → không tính', {
    KhachHang: [khach()],
    CH_DichVu: [dich_vu()],
    CongNo: [
      cong_no({ MaCN: 'CN000001', HanTT: '2026-12-08', TongTien: 500_000, ConLai: 500_000 }),
      cong_no({ MaCN: 'CN000002', HanTT: '2026-12-10', TongTien: 500_000, ConLai: 500_000 }),
    ],
  }),
  vector_qua_han('nhac-qua-han-co-gia-han', 'khoản đã duyệt gia hạn → tính theo hạn gia hạn', {
    KhachHang: [khach()],
    CH_DichVu: [dich_vu()],
    CongNo: [
      cong_no({ MaCN: 'CN000001', HanTT: '2026-10-12', HanGiaHan: '2026-12-20', TongTien: 500_000, ConLai: 500_000 }), // prettier-ignore
      cong_no({ MaCN: 'CN000002', HanTT: '2026-10-12', HanGiaHan: '2026-11-20', TongTien: 500_000, ConLai: 500_000 }), // prettier-ignore
    ],
  }),
  vector_qua_han('nhac-qua-han-don-hang', 'đơn hàng quá hạn NgayGiao + hanDon ngày', {
    KhachHang: [khach()],
    CH_DichVu: [dich_vu()],
    CongNo: [cong_no({ MaCN: 'CN000001', HanTT: '2026-11-10', TongTien: 300_000, ConLai: 300_000 })], // prettier-ignore
    DonHang: [
      don_hang({ MaDon: 'DH000001', NgayGiao: '2026-10-01', TongTien: 2_000_000, DaThu: 0, ConLai: 2_000_000 }), // prettier-ignore
      don_hang({ MaDon: 'DH000002', NgayDangKy: '2026-12-01', NgayGiao: '', TongTien: 1_000_000, DaThu: 0, ConLai: 1_000_000 }), // prettier-ignore
      don_hang({ MaDon: 'DH000003', NgayGiao: '2026-09-01', TongTien: 500_000, DaThu: 0, ConLai: 500_000, TrangThai: 'Hủy' }), // prettier-ignore
    ],
  }),

  // ---- G15: chọn mốc nhắc ----
  vector_nhac('nhac-tat-cau-hinh', 'cấu hình bat = Không (mặc định) → không gửi gì', {
    ...NO_QUA_HAN,
    CH_DanhMuc: cai_dat({ NhacNo_CauHinh: JSON.stringify({ bat: 'Không' }) }),
  }),
  vector_nhac('nhac-moc-dau-tien', 'bật: khách trễ 57 ngày → gửi mốc 30', {
    ...NO_QUA_HAN,
    CH_DanhMuc: cai_dat({ NhacNo_CauHinh: JSON.stringify({ bat: 'Có', moc: '7,15,30' }) }),
  }),
  vector_nhac('nhac-da-gui-moc-nho', 'đã gửi mốc 7 từ sau ngày hạn → vẫn gửi mốc 30', {
    ...NO_QUA_HAN,
    CH_DanhMuc: cai_dat({ NhacNo_CauHinh: JSON.stringify({ bat: 'Có', moc: '7,15,30' }) }),
    NhacNo: [nhac_no({ NgayGio: '2026-10-20 06:00:00', Moc: 7 })],
  }),
  vector_nhac('nhac-da-gui-moc-nay', 'đã gửi mốc 30 từ sau ngày hạn → bỏ qua', {
    ...NO_QUA_HAN,
    CH_DanhMuc: cai_dat({ NhacNo_CauHinh: JSON.stringify({ bat: 'Có', moc: '7,15,30' }) }),
    NhacNo: [nhac_no({ NgayGio: '2026-11-20 06:00:00', Moc: 30 })],
  }),
  vector_nhac('nhac-vuot-toi-da-thang', 'đã đủ toiDaThang = 2 thư tự động trong tháng → bỏ qua', {
    ...NO_QUA_HAN,
    CH_DanhMuc: cai_dat({ NhacNo_CauHinh: JSON.stringify({ bat: 'Có', moc: '7,15,30', toiDaThang: 2 }) }), // prettier-ignore
    NhacNo: [
      nhac_no({ ID: 'NN0000001', NgayGio: '2026-12-01 06:00:00', Moc: 7 }),
      nhac_no({ ID: 'NN0000002', NgayGio: '2026-12-02 06:00:00', Moc: 15 }),
    ],
  }),
  vector_nhac('nhac-khach-khong-email', 'khách không có email → bỏ qua', {
    ...NO_QUA_HAN,
    KhachHang: [khach({ Email: '' })],
    CH_DanhMuc: cai_dat({ NhacNo_CauHinh: JSON.stringify({ bat: 'Có', moc: '7,15,30' }) }),
  }),
  vector_nhac('nhac-khach-ngung', 'khách Ngừng → bỏ qua', {
    ...NO_QUA_HAN,
    KhachHang: [khach({ TrangThai: 'Ngừng' })],
    CH_DanhMuc: cai_dat({ NhacNo_CauHinh: JSON.stringify({ bat: 'Có', moc: '7,15,30' }) }),
  }),
  vector_nhac('nhac-chua-toi-moc', 'trễ 4 ngày, mốc nhỏ nhất 7 → không gửi', {
    KhachHang: [khach()],
    CH_DichVu: [dich_vu()],
    CongNo: [cong_no({ MaCN: 'CN000001', HanTT: '2026-12-04', TongTien: 500_000, ConLai: 500_000 })], // prettier-ignore
    CH_DanhMuc: cai_dat({ NhacNo_CauHinh: JSON.stringify({ bat: 'Có', moc: '7,15,30' }) }),
  }),
  vector_nhac('nhac-hai-khach', 'hai khách, một đủ mốc một chưa', {
    KhachHang: [khach(), khach({ MaKH: KH2, TenDN: 'Công ty B', Email: 'b@vi-du.invalid' })],
    CH_DichVu: [dich_vu()],
    CongNo: [
      cong_no({ MaCN: 'CN000001', HanTT: '2026-10-12', TongTien: 1_000_000, ConLai: 1_000_000 }),
      cong_no({ MaCN: 'CN000002', MaKH: KH2, HanTT: '2026-12-05', TongTien: 900_000, ConLai: 900_000 }), // prettier-ignore
    ],
    CH_DanhMuc: cai_dat({ NhacNo_CauHinh: JSON.stringify({ bat: 'Có', moc: '7,15,30' }) }),
  }),

  // ---- G16: cấp duyệt gia hạn ----
  vector_gia_han(
    'gia-han-truong-nhom-dung-nguong',
    'đúng 10.000.000, kéo 30 ngày, lần 1 → Trưởng nhóm',
    {
      KhachHang: [khach({ TruongNhom: 'ND003' })],
      NguoiDung: [nguoi_dung({ MaND: 'ND002', VaiTro: 'Nhân viên', QuanLyTrucTiep: 'ND003' }), nguoi_dung({ MaND: 'ND003', HoTen: 'Trần Trưởng Nhóm', VaiTro: 'Trưởng nhóm' })], // prettier-ignore
      CH_DichVu: [dich_vu()],
      CongNo: [cong_no({ MaCN: 'CN000001', HanTT: '2026-11-10', TongTien: 10_000_000, ConLai: 10_000_000 })], // prettier-ignore
    },
    { maKH: KH, ids: ['CN000001'], hanMoi: '2026-12-31', thoaThuan: 'Khách cam kết trả trước 31/12' }, // prettier-ignore
  ),
  vector_gia_han(
    'gia-han-giam-doc-vuot-nguong',
    '10.000.001 → cấp Giám đốc',
    {
      KhachHang: [khach({ TruongNhom: 'ND003' })],
      NguoiDung: [nguoi_dung({ MaND: 'ND003', VaiTro: 'Trưởng nhóm' })],
      CH_DichVu: [dich_vu()],
      CongNo: [cong_no({ MaCN: 'CN000001', HanTT: '2026-11-10', TongTien: 10_000_001, ConLai: 10_000_001 })], // prettier-ignore
    },
    { maKH: KH, ids: ['CN000001'], hanMoi: '2026-12-31', thoaThuan: 'Khách cam kết trả trước 31/12' }, // prettier-ignore
  ),
  vector_gia_han(
    'gia-han-keo-60-ngay',
    'kéo đúng 60 ngày → Trưởng nhóm',
    {
      KhachHang: [khach({ TruongNhom: 'ND003' })],
      NguoiDung: [nguoi_dung({ MaND: 'ND003', VaiTro: 'Trưởng nhóm' })],
      CH_DichVu: [dich_vu()],
      CongNo: [cong_no({ MaCN: 'CN000001', HanTT: '2026-11-10', TongTien: 1_000_000, ConLai: 1_000_000 })], // prettier-ignore
    },
    { maKH: KH, ids: ['CN000001'], hanMoi: '2027-02-06', thoaThuan: 'Gia hạn hai tháng theo thỏa thuận' }, // prettier-ignore
  ),
  vector_gia_han(
    'gia-han-keo-61-ngay',
    'kéo 61 ngày → Giám đốc',
    {
      KhachHang: [khach({ TruongNhom: 'ND003' })],
      NguoiDung: [nguoi_dung({ MaND: 'ND003', VaiTro: 'Trưởng nhóm' })],
      CH_DichVu: [dich_vu()],
      CongNo: [cong_no({ MaCN: 'CN000001', HanTT: '2026-11-10', TongTien: 1_000_000, ConLai: 1_000_000 })], // prettier-ignore
    },
    { maKH: KH, ids: ['CN000001'], hanMoi: '2027-02-07', thoaThuan: 'Gia hạn hai tháng theo thỏa thuận' }, // prettier-ignore
  ),
  vector_gia_han(
    'gia-han-lan-3',
    'lần 3 (GiaHanLan = 2) → Giám đốc',
    {
      KhachHang: [khach({ TruongNhom: 'ND003' })],
      NguoiDung: [nguoi_dung({ MaND: 'ND003', VaiTro: 'Trưởng nhóm' })],
      CH_DichVu: [dich_vu()],
      CongNo: [cong_no({ MaCN: 'CN000001', HanTT: '2026-11-10', HanGiaHan: '2026-12-01', GiaHanLan: 2, TongTien: 1_000_000, ConLai: 1_000_000 })], // prettier-ignore
    },
    { maKH: KH, ids: ['CN000001'], hanMoi: '2026-12-25', thoaThuan: 'Khách xin gia hạn lần thứ ba' },
  ),
  vector_gia_han(
    'gia-han-nguoi-de-nghi-la-truong-nhom',
    'người đề nghị chính là trưởng nhóm → lên quản lý trực tiếp',
    {
      KhachHang: [khach({ TruongNhom: 'ND002' })],
      NguoiDung: [nguoi_dung({ MaND: 'ND002', VaiTro: 'Trưởng nhóm', QuanLyTrucTiep: 'ND004' })],
      CH_DichVu: [dich_vu()],
      CongNo: [cong_no({ MaCN: 'CN000001', HanTT: '2026-11-10', TongTien: 500_000, ConLai: 500_000 })], // prettier-ignore
    },
    { maKH: KH, ids: ['CN000001'], hanMoi: '2026-12-25', thoaThuan: 'Khách cam kết trả trong tháng' }, // prettier-ignore
  ),
  vector_gia_han(
    'gia-han-han-moi-truoc-han-cu',
    'hạn mới không sau hạn hiện tại → từ chối',
    {
      KhachHang: [khach({ TruongNhom: 'ND003' })],
      NguoiDung: [nguoi_dung({ MaND: 'ND003', VaiTro: 'Trưởng nhóm' })],
      CH_DichVu: [dich_vu()],
      CongNo: [cong_no({ MaCN: 'CN000001', HanTT: '2027-01-10', TongTien: 500_000, ConLai: 500_000 })], // prettier-ignore
    },
    { maKH: KH, ids: ['CN000001'], hanMoi: '2026-12-20', thoaThuan: 'Khách cam kết trả trong tháng' }, // prettier-ignore
  ),
  vector_gia_han(
    'gia-han-khoan-da-thu-du',
    'khoản đã thu đủ → từ chối',
    {
      KhachHang: [khach()],
      CH_DichVu: [dich_vu()],
      CongNo: [cong_no({ MaCN: 'CN000001', HanTT: '2026-11-10', TongTien: 500_000, DaThu: 500_000, ConLai: 0, TrangThai: 'Đã thu' })], // prettier-ignore
    },
    { maKH: KH, ids: ['CN000001'], hanMoi: '2026-12-25', thoaThuan: 'Khách cam kết trả trong tháng' }, // prettier-ignore
  ),
  vector_gia_han(
    'gia-han-dang-cho-duyet',
    'khoản đang có đề nghị chờ duyệt → từ chối',
    {
      KhachHang: [khach()],
      CH_DichVu: [dich_vu()],
      CongNo: [cong_no({ MaCN: 'CN000001', HanTT: '2026-11-10', TongTien: 500_000, ConLai: 500_000 })], // prettier-ignore
      GiaHanTT: [gia_han({ DsCN: 'CN000001', TrangThai: 'Chờ duyệt' })],
    },
    { maKH: KH, ids: ['CN000001'], hanMoi: '2026-12-25', thoaThuan: 'Khách cam kết trả trong tháng' }, // prettier-ignore
  ),
  vector_gia_han(
    'gia-han-thoa-thuan-ngan',
    'thỏa thuận dưới 10 ký tự → từ chối',
    {
      KhachHang: [khach()],
      CH_DichVu: [dich_vu()],
      CongNo: [cong_no({ MaCN: 'CN000001', HanTT: '2026-11-10', TongTien: 500_000, ConLai: 500_000 })], // prettier-ignore
    },
    { maKH: KH, ids: ['CN000001'], hanMoi: '2026-12-25', thoaThuan: 'ngắn' },
  ),

  // ---- G17: quét rủi ro ----
  vector_rui_ro('rui-ro-duoi-nguong', 'tổng nợ ngay dưới ngưỡng 500.000 → bỏ', {
    KhachHang: [khach()],
    CH_DichVu: [dich_vu()],
    CongNo: [cong_no({ MaCN: 'CN000001', HanTT: '2026-06-10', TongTien: 499_999, ConLai: 499_999 })], // prettier-ignore
  }),
  vector_rui_ro('rui-ro-dung-nguong-muc-1', 'đúng ngưỡng, trễ 4 tháng → mức 1', {
    KhachHang: [khach()],
    CH_DichVu: [dich_vu()],
    CongNo: [cong_no({ MaCN: 'CN000001', HanTT: '2026-08-08', TongTien: 500_000, ConLai: 500_000 })], // prettier-ignore
  }),
  vector_rui_ro('rui-ro-muc-0', 'trễ 2 tháng → mức 0', {
    KhachHang: [khach()],
    CH_DichVu: [dich_vu()],
    CongNo: [cong_no({ MaCN: 'CN000001', HanTT: '2026-10-08', TongTien: 900_000, ConLai: 900_000 })], // prettier-ignore
  }),
  vector_rui_ro('rui-ro-muc-2', 'trễ 6 tháng → mức 2', {
    KhachHang: [khach()],
    CH_DichVu: [dich_vu()],
    CongNo: [cong_no({ MaCN: 'CN000001', HanTT: '2026-06-08', TongTien: 900_000, ConLai: 900_000 })], // prettier-ignore
  }),
  vector_rui_ro('rui-ro-muc-3', 'trễ 12 tháng → mức 3', {
    KhachHang: [khach()],
    CH_DichVu: [dich_vu()],
    CongNo: [cong_no({ MaCN: 'CN000001', HanTT: '2025-12-08', TongTien: 900_000, ConLai: 900_000 })], // prettier-ignore
  }),
  vector_rui_ro('rui-ro-lo-hen-len-muc-2', 'mức 1 + lỡ hẹn 2 lần → mức 2', {
    KhachHang: [khach()],
    CH_DichVu: [dich_vu()],
    CongNo: [cong_no({ MaCN: 'CN000001', HanTT: '2026-08-08', TongTien: 900_000, ConLai: 900_000 })], // prettier-ignore
    NhacNo: [
      nhac_no({ ID: 'NN0000001', Loai: 'Ghi nhận', HenTra: '2026-09-15' }),
      nhac_no({ ID: 'NN0000002', Loai: 'Ghi nhận', HenTra: '2026-10-15' }),
      nhac_no({ ID: 'NN0000003', Loai: 'Ghi nhận', HenTra: '2026-07-15' }),
      nhac_no({ ID: 'NN0000004', Loai: 'Ghi nhận', HenTra: '2027-01-15' }),
    ],
  }),
  vector_rui_ro('rui-ro-lo-hen-mot-lan', 'mức 1 + lỡ hẹn 1 lần → vẫn mức 1', {
    KhachHang: [khach()],
    CH_DichVu: [dich_vu()],
    CongNo: [cong_no({ MaCN: 'CN000001', HanTT: '2026-08-08', TongTien: 900_000, ConLai: 900_000 })], // prettier-ignore
    NhacNo: [nhac_no({ ID: 'NN0000001', Loai: 'Ghi nhận', HenTra: '2026-09-15' })],
  }),
  vector_rui_ro('rui-ro-bo-cho-so-lieu-va-don-hang', 'không tính dòng Chờ số liệu, không tính đơn hàng', { // prettier-ignore
    KhachHang: [khach()],
    CH_DichVu: [dich_vu()],
    CongNo: [
      cong_no({ MaCN: 'CN000001', HanTT: '2026-06-08', TrangThai: 'Chờ số liệu', TongTien: 0, ConLai: 900_000 }), // prettier-ignore
      cong_no({ MaCN: 'CN000002', HanTT: '2026-06-08', TongTien: 600_000, ConLai: 600_000 }),
    ],
    DonHang: [don_hang({ MaDon: 'DH000001', NgayGiao: '2025-01-01', TongTien: 9_000_000, ConLai: 9_000_000 })], // prettier-ignore
  }),
  vector_rui_ro('rui-ro-gia-han-day-han', 'hạn gia hạn chưa tới → không còn quá hạn', {
    KhachHang: [khach()],
    CH_DichVu: [dich_vu()],
    CongNo: [cong_no({ MaCN: 'CN000001', HanTT: '2026-06-08', HanGiaHan: '2027-01-10', TongTien: 900_000, ConLai: 900_000 })], // prettier-ignore
  }),
  vector_rui_ro('rui-ro-hai-khach-nhieu-khoan', 'hai khách, nhiều khoản: tổng, số khoản, nợ sớm nhất', { // prettier-ignore
    KhachHang: [khach(), khach({ MaKH: KH2, TenDN: 'Công ty B' })],
    CH_DichVu: [dich_vu()],
    CongNo: [
      cong_no({ MaCN: 'CN000001', HanTT: '2026-06-08', TongTien: 600_000, ConLai: 600_000 }),
      cong_no({ MaCN: 'CN000002', HanTT: '2026-07-08', TongTien: 400_000, ConLai: 400_000 }),
      cong_no({ MaCN: 'CN000003', MaKH: KH2, HanTT: '2025-12-08', TongTien: 2_000_000, ConLai: 2_000_000 }), // prettier-ignore
    ],
  }),
  {
    id: 'rui-ro-han-buoc',
    mo_ta: 'hạn bước của mức 1 và mức 2 tính bằng ngày làm việc (rr_workdays_)',
    ham: 'rr_workdays_',
    hom_nay: HOM_NAY,
    du_lieu: { CH_DanhMuc: ngay_le(['2026-12-10']) },
    args: { hom_nay: HOM_NAY, han1: 7, han2: 15, ngay_le: ['2026-12-10'] },
    chay: (ctx, a) => ({
      han1: ctx.rr_workdays_(a.hom_nay, a.han1),
      han2: ctx.rr_workdays_(a.hom_nay, a.han2),
    }),
  },
];
