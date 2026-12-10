// Dữ liệu bịa dùng chung cho bộ A. Không có tên, mã số thuế hay số liệu thật.

export const ngay_le = (d, mo_ta = 'Nghỉ lễ') => ({ ID: `DM-${d}`, Nhom: 'NgayLe', GiaTri: d, MoTa: mo_ta });
export const cai_dat = (ten, gia_tri) => ({
  ID: `CD-${ten}`,
  Nhom: 'CaiDat',
  GiaTri: `${ten}=${typeof gia_tri === 'string' ? gia_tri : JSON.stringify(gia_tri)}`,
});
export const loai_ct = (ten) => ({ ID: `CT-${ten}`, Nhom: 'LoaiChungTu', GiaTri: ten });

export const NHAN_VIEN = [
  { MaND: 'ND001', HoTen: 'Admin Thử', VaiTro: 'Admin', QuanLyTrucTiep: '', TrangThai: 'Hoạt động' },
  { MaND: 'ND002', HoTen: 'Quản Lý Thử', VaiTro: 'Quản lý', QuanLyTrucTiep: '', TrangThai: 'Hoạt động' },
  { MaND: 'ND003', HoTen: 'Trưởng Nhóm Thử', VaiTro: 'Trưởng nhóm', QuanLyTrucTiep: 'ND002', TrangThai: 'Hoạt động' },
  { MaND: 'ND004', HoTen: 'Nhân Viên A', VaiTro: 'Nhân viên', QuanLyTrucTiep: 'ND003', TrangThai: 'Hoạt động' },
  { MaND: 'ND005', HoTen: 'Nhân Viên B', VaiTro: 'Nhân viên', QuanLyTrucTiep: 'ND003', TrangThai: 'Hoạt động' },
  { MaND: 'ND006', HoTen: 'Nhân Viên Ngoài Nhóm', VaiTro: 'Nhân viên', QuanLyTrucTiep: 'ND002', TrangThai: 'Hoạt động' },
];

export const nguoi = (ma) => ({ ...NHAN_VIEN.find((u) => u.MaND === ma) });

export const khach = (ma, o = {}) => ({
  MaKH: ma,
  TenDN: `Công ty thử ${ma}`,
  TrangThai: 'Đang hợp tác',
  NgayBatDau: '2025-01-01',
  KyKeKhaiThue: 'Tháng',
  CoLaoDong: 'Có',
  LinhVuc: 'Dịch vụ',
  NV_PhuTrach: 'ND004',
  TruongNhom: 'ND003',
  ...o,
});

export const DICH_VU = [
  { MaDV: 'KT01', TenDV: 'Kế toán trọn gói', NhomDV: 'Kế toán' },
  { MaDV: 'BH01', TenDV: 'Bảo hiểm', NhomDV: 'Bảo hiểm' },
  { MaDV: 'PL01', TenDV: 'Pháp lý', NhomDV: 'Pháp lý' },
];

export const dv_khach = (maKH, maDV = 'KT01', o = {}) => ({
  ID: `DVK-${maKH}-${maDV}-${o.TuNgay ?? ''}`,
  MaKH: maKH,
  MaDV: maDV,
  TrangThai: 'Đang dùng',
  TuNgay: '2025-01-01',
  DenNgay: '',
  ...o,
});

export const mau = (ma, o = {}) => ({
  MaMau: ma,
  TenViec: `Việc ${ma}`,
  LoaiBC: '',
  ApDung_DichVu: '',
  ApDung_KyKeKhai: '',
  ApDung_LinhVuc: '',
  ApDung_LaoDong: '',
  ChuKy: 'Tháng',
  ThangSinh: '',
  NgaySinh: 1,
  HanNgay: 20,
  HanCongThang: 0,
  UuTien: '',
  KichHoat: 'Có',
  DanhMuc: '',
  Checklist: '',
  ...o,
});

export const viec = (ma, o = {}) => ({
  MaCV: ma,
  MaKH: 'KH0001',
  TieuDe: `Việc ${ma}`,
  Loai: 'Định kỳ',
  MaMau: '',
  Ky: '2026-11',
  HanXuLy: '2026-12-20',
  NguoiThucHien: 'ND004',
  TrangThai: 'Chưa bắt đầu',
  TienDo: 0,
  Checklist: '',
  ...o,
});

/** Lịch sử duyệt dạng chuỗi JSON như cột `LichSuDuyet`. */
export const lich_su = (...muc) => JSON.stringify(muc.map(([hd, at, u, o]) => ({ hd, at, u, ...(o ?? {}) })));
export const buoc = (...muc) => JSON.stringify(muc.map((m) => (typeof m === 'string' ? { t: m, x: false } : { t: m[0], x: m[1] })));

/** Cấu hình quyền mặc định của hệ cũ cho các mã mà bộ A dùng. */
export const PHAN_QUYEN = [
  ['BC_LAP', 'Có', 'Có', 'Có', 'Không'],
  ['BC_DUYET1', 'Không', 'Có', 'Có', 'Không'],
  ['BC_DUYET2', 'Không', 'Không', 'Có', 'Không'],
  ['BC_XACNHAN', 'Không', 'Có', 'Có', 'Không'],
  ['KH_DUYETBC', 'Không', 'Không', 'Không', 'Có'],
  ['KH_XEM', 'Có', 'Có', 'Có', 'Có'],
].map(([ChucNang, NhanVien, TruongNhom, QuanLy, KhachHang]) => ({
  ChucNang,
  MoTa: ChucNang,
  NhanVien,
  TruongNhom,
  QuanLy,
  KhachHang,
}));

export const HOM_NAY = '2026-12-10';

/** Một kịch bản: `chay(ctx, args)` chạy trong môi trường mới tinh (không dùng chung `_MEMO`). */
export const kb = (id, mo_ta, ham, du_lieu, args, chay, hom_nay = HOM_NAY) => ({
  id,
  mo_ta,
  ham,
  du_lieu,
  args,
  chay,
  hom_nay,
});
