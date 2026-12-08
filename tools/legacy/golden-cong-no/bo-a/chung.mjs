// Hàm dựng dòng dữ liệu cho bộ A. MỌI SỐ LIỆU LÀ TỰ BỊA (không phải dữ liệu khách thật).
// Tên cột giữ nguyên như sheet cũ để harness nạp thẳng vào mã cũ.

export const KH = 'KH001';

export const khach = (o = {}) => ({
  MaKH: KH,
  TenDN: 'Công ty TNHH Giả Lập A',
  MST: '0100000001',
  DiaChi: '1 Đường Thử, Quận Giả',
  NguoiDaiDien: 'Trần Thử',
  Email: 'a@vi-du.invalid',
  SDT: '0900000001',
  TrangThai: 'Đang hợp tác',
  LinhVuc: 'Thương mại',
  ThueVAT: '8%',
  CoXNK: 'Không',
  PhuThuXNK: '',
  TamNgungNo: '',
  NV_PhuTrach: 'ND001',
  TruongNhom: '',
  ...o,
});

export const dich_vu = (o = {}) => ({
  MaDV: 'KT01',
  TenDV: 'Kế toán thuế',
  MaKH: '',
  LinhVuc: '',
  CachTinhPhi: 'Cố định',
  NhomDV: 'Kế toán',
  ChuKyThu: 'Tháng',
  DonGia: 1_000_000,
  KichHoat: 'Có',
  ...o,
});

export const bac_thang = (o = {}) => ({
  MaDV: 'KT01',
  MaKH: '',
  LinhVuc: '',
  TuSoHD: 0,
  DenSoHD: 0,
  MucPhi: 0,
  MoiThemHD: 0,
  PhiThem: 0,
  ...o,
});

export const kh_dich_vu = (o = {}) => ({
  ID: 'DVK00001',
  MaKH: KH,
  MaDV: 'KT01',
  TrangThai: 'Đang dùng',
  TuNgay: '2020-01-01',
  DenNgay: '',
  MucPhiRieng: 0,
  KyThuPhi: '',
  GiamGia: '',
  HanThuNgay: 0,
  ...o,
});

export const hoa_don_thang = (o = {}) => ({
  ID: 'HD000001',
  MaKH: KH,
  Ky: '2026-09',
  SoHD_DauVao: 0,
  SoHD_DauRa: 0,
  TongTien_DauVao: 0,
  TongTien_DauRa: 0,
  ThueGTGT_DauVao: 0,
  ThueGTGT_DauRa: 0,
  ToKhaiXNK: '',
  GhiChu: '',
  ...o,
});

export const cong_no = (o = {}) => ({
  MaCN: 'CN000001',
  MaKH: KH,
  Ky: '2026-09',
  MaDV: 'KT01',
  SoLuongHD: '',
  DonGia: 0,
  PhuThu: 0,
  GiamGia: 0,
  SoTien: 0,
  ThueVAT: '8%',
  TienVAT: 0,
  TongTien: 0,
  DaThu: 0,
  GiamTru: 0,
  LyDoGiamTru: '',
  ConLai: 0,
  HanTT: '2026-10-12',
  HanGiaHan: '',
  GiaHanLan: 0,
  TrangThai: 'Chưa thu',
  DienGiai: '',
  SoHDXuat: '',
  NgayHDXuat: '',
  ...o,
});

export const thanh_toan = (o = {}) => ({
  MaTT: 'PT000001',
  Loai: 'Thu',
  DoiTuong: 'Khách hàng',
  MaDoiTuong: KH,
  MaKH: KH,
  MaDon: '',
  DanhSachCN: '',
  NgayTT: '2026-10-10',
  SoTien: 0,
  HinhThuc: 'Chuyển khoản',
  KhoanMuc: '',
  NguoiThu: 'ND001',
  LinkChungTu: '',
  GhiChu: '',
  ...o,
});

export const don_hang = (o = {}) => ({
  MaDon: 'DH000001',
  MaKH: KH,
  NgayDangKy: '2026-08-01',
  NgayTao: '2026-08-01',
  NgayGiao: '',
  TongTien: 0,
  DaThu: 0,
  ConLai: 0,
  TrangThai: 'Hoàn thành',
  SoHDXuat: '',
  ...o,
});

export const nhac_no = (o = {}) => ({
  ID: 'NN0000001',
  MaKH: KH,
  NgayGio: '2026-10-20 06:00:00',
  Loai: 'Tự động',
  Moc: 7,
  SoTien: 0,
  Kenh: 'Email',
  NguoiThucHien: 'HỆ THỐNG',
  KetQua: 'Đã gửi',
  GhiChu: '',
  HenTra: '',
  ...o,
});

export const gia_han = (o = {}) => ({
  MaGH: 'GH00001',
  MaKH: KH,
  DsCN: '',
  SoTien: 0,
  HanCu: '',
  HanMoi: '',
  ThoaThuan: '',
  FileDinhKem: '',
  Lan: 1,
  CapDuyet: 'Trưởng nhóm',
  NguoiDeNghi: 'ND002',
  NgayDeNghi: '2026-12-01 06:00:00',
  NguoiDuyet: '',
  TrangThai: 'Chờ duyệt',
  ...o,
});

export const nguoi_dung = (o = {}) => ({
  MaND: 'ND001',
  HoTen: 'Nguyễn Nhân Viên',
  VaiTro: 'Nhân viên',
  QuanLyTrucTiep: 'ND003',
  TrangThai: 'Hoạt động',
  ...o,
});

/** `CH_DanhMuc` nhóm `CaiDat`: mỗi khóa một dòng `Ten=giá trị` (`Db.js:setting_`). */
export const cai_dat = (o = {}) =>
  Object.entries(o).map(([k, v]) => ({ Nhom: 'CaiDat', GiaTri: `${k}=${v}` }));

/** `CH_DanhMuc` nhóm `NgayLe` (`Db.js:nextWorkday_`). */
export const ngay_le = (ds = []) => ds.map((d) => ({ Nhom: 'NgayLe', GiaTri: d }));

export const ADMIN = { MaND: 'ND009', HoTen: 'Lê Quản Trị', VaiTro: 'Admin' };
export const NHAN_VIEN = { MaND: 'ND002', HoTen: 'Phạm Nhân Viên', VaiTro: 'Nhân viên' };

/** Khung bậc thang dùng nhiều lần (ví dụ bịa trong `legacy-map-cong-no.md` mục 2.4). */
export const KHUNG_DAY = [
  bac_thang({ TuSoHD: 0, DenSoHD: 0, MucPhi: 500_000 }),
  bac_thang({ TuSoHD: 1, DenSoHD: 20, MucPhi: 1_000_000 }),
  bac_thang({ TuSoHD: 21, DenSoHD: 50, MucPhi: 1_500_000 }),
  bac_thang({ TuSoHD: 51, DenSoHD: 0, MucPhi: 2_000_000, MoiThemHD: 5, PhiThem: 400_000 }),
];
