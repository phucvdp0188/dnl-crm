// Dữ liệu bịa cho golden thù lao công đoạn (K25). Đơn giá là mặc định của mã cũ (`kpi_mauMacDinh_`),
// thêm hai dòng "% giá bán" và một dòng đổi giá theo ngày để phủ các nhánh.
import { CHE_DO, DICH_VU, NGUOI_DUNG } from './the-gioi-3p.mjs';

const GT = 'Giới thiệu – NCC thu trực tiếp';

const them = (ID, ThuTu, NhomHS, KyHieu, o) => ({
  ID, ThuTu, NhomHS, KyHieu, LoaiDA: '', CachTinh: '% giá bán', CD1: 0, CD2: 0, CD3: 0, CD4: 0, PhanTramGiaBan: 18, TranPhanTram: 20, TuNgay: '2026-01-01', KichHoat: 'Có', ...o, // prettier-ignore
});
export const DON_GIA_THEM = [
  them('TL101', 0, 'Nhãn hiệu', 'NHAN HIEU', {}),
  them('TL102', 0, 'Vốn FDI', 'FDI', { CD1: 33, CD2: 33, CD3: 17, CD4: 17, PhanTramGiaBan: 17.5 }),
  them('TL103', 6, 'Thay đổi GPKD', '', { CachTinh: 'Cố định', CD1: 55000, CD2: 75000, CD3: 35000, CD4: 55000, TuNgay: '2026-09-10' }), // prettier-ignore
  them('TL104', 0, 'Nhóm tắt', 'TAT', { KichHoat: 'Không' }),
];

const don = (MaDon, o = {}) => ({
  MaDon, MaKH: 'KH0001', NgayDangKy: '2026-09-01', TongTien: 0, TrangThai: 'Đang xử lý', NguoiTao: 'ND005', ConLai: 0, ...o, // prettier-ignore
});
const dong = (ID, MaDon, ThanhTien, o = {}) => ({
  ID, MaDon, MaDV: 'DV_TL', TenDV: '', SoLuong: 1, ThanhTien, TienVAT: 0, ThanhTienNhap: 0, CachBan: '', HHNCC: 0, ...o, // prettier-ignore
});
const phieu = (MaTT, MaDon, SoTien, NgayTT, o = {}) => ({
  MaTT, MaDon, SoTien, NgayTT, Loai: 'Thu', DoiTuong: 'Khách hàng', KhoanMuc: '', ...o, // prettier-ignore
});
const da = (MaDA, TenDA, o = {}) => ({
  MaDA, TenDA, MoTa: '', LoaiDA: '', MaKH: 'KH0001', MaDon: '', QuanLyDA: 'ND003', ThanhVien: '', PhuTrachHS: 'ND004', TrangThai: 'Đang thực hiện', NgayNhanHS: '2026-09-02', NgayBatDau: '2026-09-02', NgayKetThuc: '', ...o, // prettier-ignore
});
const viec = (MaCV, MaDA, TieuDe, NguoiThucHien, NgayHoanThanh, o = {}) => ({
  MaCV, MaDA, TieuDe, NguoiThucHien, TrangThai: NgayHoanThanh ? 'Hoàn thành' : 'Đang làm', NgayHoanThanh, BatDau: '2026-09-01', NgayTao: '2026-09-01', ...o, // prettier-ignore
});

const DON = [
  don('DH01', { TongTien: 3500000 }),
  don('DH02', { TongTien: 7777777 }),
  don('DH03', { TongTien: 12345678 }),
  don('DH04', { TongTien: 2000000, ConLai: 750000 }),
  don('DH05', { TongTien: 0, HoaHongNCC: 300000 }),
  don('DH06', { TongTien: 1000000, TrangThai: 'Hủy' }),
  don('DH08', { TongTien: 900000, NguoiTao: 'ND004' }),
];
const DONG = [
  dong('L01', 'DH01', 2000000, { TenDV: 'Thay đổi địa chỉ TDDC' }),
  dong('L01b', 'DH01', 1500000, { MaDV: 'DV_CKS', SoLuong: 2, ThanhTienNhap: 800000 }),
  dong('L02', 'DH02', 7777777, { TenDV: 'Đăng ký nhãn hiệu' }),
  dong('L03', 'DH03', 12345678, { TenDV: 'Hồ sơ FDI' }),
  dong('L04', 'DH04', 2000000, { TenDV: 'Tạm ngừng' }),
  dong('L05', 'DH05', 1000000, { MaDV: 'DV_GT', CachBan: GT, HHNCC: 300000, SoLuong: 3 }),
  dong('L06', 'DH06', 1000000, { MaDV: 'DV_CKS' }),
  dong('L08', 'DH08', 900000, { TenDV: 'Giải thể', TienVAT: 72000 }),
];
const PHIEU = [
  phieu('PT01', 'DH01', 3500000, '2026-09-15'),
  phieu('PT02', 'DH02', 3000000, '2026-09-10'),
  phieu('PT02b', 'DH02', 4777777, '2026-09-20'),
  phieu('PT03', 'DH03', 12345678, '2026-08-28'),
  phieu('PT04', 'DH04', 1250000, '2026-09-05'),
  phieu('PT05', 'DH05', 300000, '2026-09-22', { DoiTuong: 'Đối tác', KhoanMuc: 'Hoa hồng giới thiệu' }), // prettier-ignore
  phieu('PT06', 'DH06', 1000000, '2026-09-05'),
  phieu('PT08', 'DH08', 900000, '2026-09-25'),
];

const DU_AN = [];
const VIEC = [];
// 17 hồ sơ nhóm "Thay đổi GPKD" nhận trong tháng 9, xong đủ công đoạn: vượt định mức 15.
for (let i = 1; i <= 17; i += 1) {
  const n = String(i).padStart(2, '0');
  const MaDA = `DM${n}`;
  DU_AN.push(da(MaDA, `Đổi TEN CT Mẫu ${n}`, { NgayNhanHS: `2026-09-${String(3 + Math.floor(i / 2)).padStart(2, '0')}`, TrangThai: 'Hoàn thành', NgayKetThuc: '2026-09-28' })); // prettier-ignore
  VIEC.push(
    viec(`V${n}1`, MaDA, 'Soạn hồ sơ', 'ND004', '2026-09-12'),
    viec(`V${n}2`, MaDA, 'Nộp hồ sơ', i % 2 ? 'ND004' : 'ND005', '2026-09-18'),
    viec(`V${n}3`, MaDA, 'Bàn giao', 'ND004', '2026-09-24'),
  );
}
DU_AN.push(
  da('DA01', 'CT Mẫu A đổi địa chỉ', { MaDon: 'DH01', NgayNhanHS: '2026-09-01' }),
  da('DA02', 'Đăng ký nhãn hiệu Mẫu B', { MaDon: 'DH02' }),
  da('DA03', 'Hồ sơ FDI Mẫu C', { MaDon: 'DH03', NgayNhanHS: '', NgayBatDau: '2026-08-01' }),
  da('DA04', 'Tạm ngừng Mẫu D', { MaDon: 'DH04' }),
  da('DA05', 'Thành lập mới Mẫu E (TLM)', { MaDon: 'DH05', TrangThai: 'Hoàn thành', NgayKetThuc: '2026-09-21' }), // prettier-ignore
  da('DA06', 'Giải thể Mẫu F', { MaDon: 'DH06', KhongTinhKPI: 'Có' }),
  da('DA07', 'Giải thể Mẫu G', { TrangThai: 'Hủy', NgayThuDu: '2026-09-05' }),
  da('DA08', 'Hồ sơ Mẫu H', { LoaiDA: 'Giải thể / tạm ngừng', PhuTrachHS: '', MaKH: 'KH0002', ThanhVien: 'ND004, ND005', MaDon: 'DH08' }), // prettier-ignore
  da('DA09', 'Đổi TEN Mẫu I', { NgayNhanHS: '2026-09-20', NgayThuDu: '2026-09-29' }),
  da('DA10', 'Đổi TEN Mẫu K (tháng trước ghi muộn)', { NgayNhanHS: '2026-08-10' }),
  da('DA11', 'Đổi TEN Mẫu L', { NhomHS: 'Thay đổi phức tạp', PhuTrachHS: 'ND005', NgayThuDu: '2026-09-30' }), // prettier-ignore
  da('DA12', 'Không thuộc nhóm nào', {}),
  da('DA13', 'Đổi TEN Mẫu M', { PhuTrachHS: '', NgayThuDu: '2026-09-11' }),
);
VIEC.push(
  viec('CV0101', 'DA01', 'Soạn hồ sơ thay đổi', 'ND005', '2026-09-05'),
  viec('CV0102', 'DA01', 'Chờ ra giấy phép', 'ND004', '2026-09-14'),
  viec('CV0201', 'DA02', 'Tư vấn khách', 'ND004', '2026-09-08'),
  viec('CV0202', 'DA02', 'Báo cáo thay đổi', 'ND005', '2026-09-16', { MaBC: 'BC01' }),
  viec('CV0203', 'DA02', 'Lưu hồ sơ', 'ND004', '', { CongDoanKPI: '3' }),
  viec('CV0301', 'DA03', 'Nộp hồ sơ', 'ND004', '2026-08-30'),
  viec('CV0401', 'DA04', 'Công đoạn 1', 'ND004', '2026-09-06', { CongDoanKPI: '1' }),
  viec('CV0402', 'DA04', 'Soạn thêm (không tính)', 'ND005', '', { CongDoanKPI: '-' }),
  viec('CV0601', 'DA06', 'Soạn hồ sơ', 'ND004', '2026-09-07'),
  viec('CV0801', 'DA08', 'Soạn hồ sơ giải thể', 'ND005', '2026-09-09'),
  viec('CV0901', 'DA09', 'Nộp hồ sơ', 'ND004', '2026-09-23'),
  viec('CV1001', 'DA10', 'Soạn hồ sơ', 'ND004', '2026-08-12'),
  viec('CV1002', 'DA10', 'Nộp hồ sơ', 'ND004', '2026-08-20'),
  viec('CV1101', 'DA11', 'Soạn hồ sơ', 'ND005', '2026-09-04'),
  viec('CV1301', 'DA13', 'Soạn hồ sơ', 'ND005', '2026-09-04'),
);

const chot = (ID, Ky, MaND, DuLieu, o = {}) => ({
  ID, Ky, MaND, TrangThai: 'Đã chốt', DuLieu: JSON.stringify(DuLieu), DieuChinh: '[]', QuyTet: 0, ...o, // prettier-ignore
});
export const CHOT_CD = [chot('KP000001', '2026-08', 'ND004', { keys: ['DA10|CD1|ND004', 'DA03|CD4|ND004'] })]; // prettier-ignore
export const CHOT_CD_THANG_NAY = chot('KP000002', '2026-09', 'ND004', { keys: [] }, {
  DieuChinh: JSON.stringify([
    { ten: 'Thưởng', soTien: 300000, dot: 1 },
    { ten: 'Phạt', soTien: -100000, dot: 2 },
    { ten: 'Thưởng đợt 2', soTien: 50000, dot: 2 },
  ]),
}); // prettier-ignore

export function the_gioi_cong_doan(don_gia) {
  return {
    NguoiDung: NGUOI_DUNG,
    NV_CheDo: CHE_DO,
    CH_ThuLaoPL: [...don_gia, ...DON_GIA_THEM],
    CH_DichVu: DICH_VU,
    DonHang: DON,
    ChiTietDon: DONG,
    ThanhToan: PHIEU,
    DuAn: DU_AN,
    CongViec: VIEC,
    BaoCao: [{ MaBC: 'BC01', LoaiBC: 'Đăng ký thay đổi ĐKKD' }],
    KhachHang: [
      { MaKH: 'KH0001', TenDN: 'Công ty Mẫu A' },
      { MaKH: 'KH0002', TenDN: 'Công ty Mẫu B', NV_PhapLy: 'ND005' },
    ],
    KPI_Chot: CHOT_CD,
  };
}
