// Dữ liệu bịa cho golden lương 3P (K25). Cấu hình lương là mặc định của mã cũ (`l3p_mau_`).
const GT = 'Giới thiệu – NCC thu trực tiếp';

const nd = (MaND, VaiTro, Mang, QuanLyTrucTiep = '') => ({
  MaND, HoTen: `Nhân viên ${MaND.slice(2)}`, VaiTro, Mang, QuanLyTrucTiep, TrangThai: 'Hoạt động', // prettier-ignore
});

export const NGUOI_DUNG = [
  nd('ND001', 'Admin', ''),
  nd('ND002', 'Quản lý', ''),
  nd('ND003', 'Trưởng nhóm', 'Pháp lý', 'ND002'),
  nd('ND004', 'Nhân viên', 'Pháp lý', 'ND003'),
  nd('ND005', 'Nhân viên', 'Pháp lý', 'ND003'),
  nd('ND006', 'Nhân viên', 'Kế toán', 'ND002'),
  nd('ND007', 'Nhân viên', 'Pháp lý', 'ND003'),
  nd('ND008', 'Nhân viên', '', 'ND002'),
  nd('ND009', 'Nhân viên', 'Pháp lý', 'ND003'),
  nd('ND010', 'Nhân viên', 'Pháp lý', 'ND003'),
  nd('ND011', 'Nhân viên', 'Pháp lý', 'ND003'),
  nd('ND012', 'Nhân viên', 'Pháp lý', 'ND003'),
];

let so_cd = 0;
const cd = (MaND, o) => ({ ID: `CD${String((so_cd += 1)).padStart(4, '0')}`, MaND, TuThang: '2026-01', ...o }); // prettier-ignore

export const CHE_DO = [
  cd('ND004', { CapBac: 'Level 2 – Chuyên viên pháp lý', LuongCB: 5310000, LuongHQ: 2000000, DinhMuc: 15, NgayVaoLam: '2024-01-15' }), // prettier-ignore
  cd('ND004', { TuThang: '2027-01', SoNPT: 1, DinhMuc: '' }),
  cd('ND005', { TuThang: '2026-10', ThuViecDen: '2027-01-20', NgayVaoLam: '2026-11-20' }),
  cd('ND007', { NgayVaoLam: '2020-05-01', BacP2: 'Bậc 1', PhuCapRieng: 'PC_COM = 900.000; PC_KHAC = 500000' }), // prettier-ignore
  cd('ND008', { CheDoLuong: '3P', NgayVaoLam: '2022-02-20', PhuCapRieng: 'PC_XANG=130000000', SoNPT: 2 }), // prettier-ignore
  cd('ND009', { CheDoLuong: 'Công đoạn', LuongCB: 6000000, LuongHQ: 3000000, DinhMuc: 2, TruKhac: 100000 }), // prettier-ignore
  cd('ND010', { CheDoLuong: 'Không áp dụng', LuongCB: 6500000 }),
  cd('ND006', { LuongCB: 7000000, LuongHQ: 1000000 }),
  cd('ND003', { LuongCB: 8000000, LuongHQ: 4000000, PhanTramNhom: 2, NgayVaoLam: '2021-01-01' }),
  cd('ND011', { NgayVaoLam: '2025-11-30', CachThue: 'Khấu trừ 10%', DongBHXH: 'Không' }),
  cd('ND012', { NgayVaoLam: '2023-03-31', CachThue: 'Không khấu trừ', ThuViecDen: '2027-01-14', DongBHXH: 'Có' }), // prettier-ignore
];

const don = (MaDon, o = {}) => ({
  MaDon, MaKH: 'KH0001', NgayDangKy: '2026-12-01', TongTien: 0, TrangThai: 'Đang xử lý', NguoiTao: 'ND001', ConLai: 0, ...o, // prettier-ignore
});
const dong = (ID, MaDon, ThanhTien, o = {}) => ({
  ID, MaDon, MaDV: 'DV_TL', TenDV: '', SoLuong: 1, ThanhTien, TienVAT: 0, ThanhTienNhap: 0, CachBan: '', HHNCC: 0, ...o, // prettier-ignore
});
const phieu = (MaTT, MaDon, SoTien, NgayTT, o = {}) => ({
  MaTT, MaDon, SoTien, NgayTT, Loai: 'Thu', DoiTuong: 'Khách hàng', KhoanMuc: '', ...o, // prettier-ignore
});
const da = (MaDA, TenDA, o = {}) => ({
  MaDA, TenDA, MoTa: '', LoaiDA: '', MaKH: 'KH0001', MaDon: '', QuanLyDA: 'ND003', ThanhVien: '', PhuTrachHS: 'ND004', TrangThai: 'Đang thực hiện', NgayBatDau: '2026-11-01', NgayKetThuc: '', HanHoanThanh: '', ...o, // prettier-ignore
});
const xong = (NgayKetThuc) => ({ TrangThai: 'Hoàn thành', NgayKetThuc });
const viec = (MaCV, MaDA, TieuDe, NguoiThucHien, o = {}) => ({
  MaCV, MaDA, TieuDe, NguoiThucHien, TrangThai: 'Hoàn thành', NgayHoanThanh: '2027-01-09', BatDau: '2026-12-01', NgayTao: '2026-12-01', ...o, // prettier-ignore
});

const DON = [
  don('DH01', { TongTien: 3240000 }),
  don('DH02', { TongTien: 4000000 }),
  don('DH03', { TongTien: 2000000, ConLai: 1200000 }),
  don('DH08', { TongTien: 10000000 }),
  don('DH09', { TongTien: 1500000 }),
  don('DH10', { TongTien: 1500000 }),
  don('DH12', { TongTien: 0, TrangThaiTT: 'NCC thu trực tiếp', NgayDangKy: '2027-01-03' }),
  don('DH13', { TongTien: 900000 }),
  don('DH15', { TongTien: 7777777 }),
  don('DH20', { TongTien: 1234565, TrangThai: 'Hoàn thành', NguoiPhuTrach: 'ND004', NgayGiao: '2027-01-12' }), // prettier-ignore
  don('DH21', { TongTien: 2000000, TrangThai: 'Hoàn thành', NguoiPhuTrach: 'ND004', NgayGiao: '2027-01-14', ConLai: 2000000 }), // prettier-ignore
  don('DH22', { TongTien: 500000, TrangThai: 'Hoàn thành', NguoiPhuTrach: 'ND004', NgayGiao: '2027-01-02', GhiChu: '[DONCU] nhập lại' }), // prettier-ignore
  don('DH23', { TongTien: 500000, TrangThai: 'Hủy', NguoiPhuTrach: 'ND004' }),
  don('DH24', { TongTien: 800000, NguoiTao: 'ND007' }),
  don('DH25', { TongTien: 300000, TrangThai: 'Hoàn thành', NguoiTao: 'ND007', NgayDangKy: '2027-01-06' }), // prettier-ignore
  don('DH26', { TongTien: 600000, TrangThai: 'Đang xử lý', NguoiPhuTrach: 'ND004' }),
];
const DONG = [
  dong('L01', 'DH01', 2000000, { TenDV: 'Thành lập công ty trọn gói' }),
  dong('L01b', 'DH01', 1000000, { MaDV: 'DV_CKS', TienVAT: 240000, ThanhTienNhap: 600000 }),
  dong('L02', 'DH02', 4000000, { TenDV: 'Giải thể doanh nghiệp' }),
  dong('L03', 'DH03', 2000000, { TenDV: 'Tạm ngừng kinh doanh' }),
  dong('L08', 'DH08', 9999999, { TenDV: 'Chuyển nhượng vốn' }),
  dong('L09', 'DH09', 1500000, { TenDV: 'Đổi tên công ty' }),
  dong('L10', 'DH10', 1500000, { TenDV: 'Đổi tên công ty' }),
  dong('L12', 'DH12', 1000000, { MaDV: 'DV_GT', CachBan: GT, HHNCC: 333333 }),
  dong('L13', 'DH13', 900000, { TenDV: 'Bổ sung ngành nghề' }),
  dong('L15', 'DH15', 7777777, { TenDV: 'Đăng ký nhãn hiệu' }),
  dong('L20', 'DH20', 1234565, { TenDV: 'Khắc dấu' }),
  dong('L21', 'DH21', 2000000, { TenDV: 'Bảng hiệu' }),
  dong('L22', 'DH22', 500000),
  dong('L23', 'DH23', 500000),
  dong('L24', 'DH24', 800000, { TenDV: 'Tư vấn thuế' }),
  dong('L25', 'DH25', 300000, { TenDV: 'Công chứng' }),
  dong('L26', 'DH26', 600000, { TenDV: 'Sao y' }),
];
const PHIEU = [
  phieu('PT01', 'DH01', 1000000, '2026-12-20'),
  phieu('PT02', 'DH01', 2240000, '2027-01-05'),
  phieu('PT03', 'DH02', 4000000, '2026-12-20'),
  phieu('PT08', 'DH08', 10500000, '2027-01-07'),
  phieu('PT08b', 'DH08', 500000, '2027-01-08', { Loai: 'Chi' }),
  phieu('PT09', 'DH09', 1500000, '2026-12-15'),
  phieu('PT10', 'DH10', 1500000, '2026-12-16'),
  phieu('PT13', 'DH13', 900000, '2027-01-04'),
  phieu('PT15', 'DH15', 7777777, '2027-01-11'),
  phieu('PT20', 'DH20', 1234565, '2027-01-13'),
  phieu('PT22', 'DH22', 500000, '2027-01-02'),
  phieu('PT24', 'DH24', 800000, '2027-01-03'),
  phieu('PT25', 'DH25', 300000, '2027-01-06'),
  phieu('PT26', 'DH26', 600000, '2027-01-06'),
];
const DU_AN = [
  da('DA01', 'Thành lập CT Mẫu A', { LoaiDA: 'Thành lập doanh nghiệp', MaDon: 'DH01', NguoiChot: 'ND007', ...xong('2027-01-10') }), // prettier-ignore
  da('DA02', 'Giải thể CT Mẫu B', { MaDon: 'DH02', ThanhVienPH: 'ND005', SoLoiHS: 3, ...xong('2027-01-08') }), // prettier-ignore
  da('DA03', 'Tạm ngừng CT Mẫu C', { MaDon: 'DH03', ...xong('2027-01-09') }),
  da('DA04', 'Đổi địa chỉ CT Mẫu D', { NgayThuDu: '2027-01-02' }),
  da('DA05', 'Đổi tên CT Mẫu E', xong('2025-08-01')),
  da('DA06', 'Giải thể CT Mẫu F', { TrangThai: 'Hủy', NgayThuDu: '2027-01-02' }),
  da('DA07', 'Giải thể CT Mẫu G', { NhomP3: '-', NgayThuDu: '2027-01-02', ...xong('2027-01-03') }),
  da('DA08', 'Hồ sơ Mẫu H', { NhomP3: 'Nhóm 3', ChiaP3: 'ND004=60; ND007=40', NguoiChot: 'ND004', MaDon: 'DH08', SoLoiHS: 1, ...xong('2027-01-06') }), // prettier-ignore
  da('DA09', 'Đổi tên CT Mẫu I', { MaDon: 'DH09', NguoiChot: 'ND004', ...xong('2026-12-14') }),
  da('DA10', 'Đổi tên CT Mẫu K', { MaDon: 'DH10', ...xong('2026-12-13') }),
  da('DA11', 'Hỗ trợ khác CT Mẫu L', xong('2027-01-05')),
  da('DA12', 'Cập nhật CCCD CT Mẫu M', { MaDon: 'DH12', ...xong('2027-01-04') }),
  da('DA13', 'Bổ sung ngành CT Mẫu N', { MaDon: 'DH13', ...xong('2027-01-06') }),
  da('DA14', 'Tăng vốn CT Mẫu P', { MaBG: 'BG01', PhuTrachHS: 'ND007', NgayThuDu: '2027-01-02', ...xong('2027-01-15') }), // prettier-ignore
  da('DA15', 'Nhãn hiệu Mẫu Q', { MaDon: 'DH15', PhuTrachHS: 'ND008', ThanhVienPH: 'ND001', ...xong('2027-01-12') }), // prettier-ignore
  da('DA16', 'Giải thể CT Mẫu R', { PhuTrachHS: '', QuanLyDA: 'ND002', NgayThuDu: '2027-01-02', ...xong('2027-01-03') }), // prettier-ignore
  da('DA17', 'Thành lập HKD Mẫu S', { PhuTrachHS: 'ND005', ThanhVienPH: 'ND006', NgayThuDu: '2027-01-02', ...xong('2027-01-03') }), // prettier-ignore
  da('DA18', 'Đổi tên CT Mẫu T', { PhuTrachHS: 'ND011', NgayThuDu: '2027-01-02', ...xong('2027-01-03') }), // prettier-ignore
  da('DA19', 'Giải thể CT Mẫu U', { PhuTrachHS: 'ND012', NgayThuDu: '2027-01-02', ...xong('2027-01-03') }), // prettier-ignore
  da('DA20', 'Đổi tên CT Mẫu V', { GiaTri: 1800000, NgayThuDu: '2027-01-16', TrangThai: 'Hoàn thành', HanHoanThanh: '2027-01-17' }), // prettier-ignore
  da('DA21', 'Đổi tên CT Mẫu W', { NgayThuDu: '2027-01-16', TrangThai: 'Hoàn thành' }),
];
// DA01: chia theo bước công việc (soạn, nộp, giao); ND006 không hưởng 3P.
const VIEC = [
  viec('CV01', 'DA01', 'Soạn hồ sơ thành lập', 'ND004'),
  viec('CV02', 'DA01', 'Khách ký hồ sơ', 'ND005'),
  viec('CV03', 'DA01', 'Nộp hồ sơ cổng ĐKKD', 'ND005'),
  viec('CV04', 'DA01', 'Thu phí còn lại', 'ND006'),
  viec('CV05', 'DA01', 'Lưu hồ sơ', 'ND007'),
  viec('CV06', 'DA01', 'Bàn giao kết quả', 'ND002', { TrangThai: 'Hủy' }),
  viec('CV07', 'DA13', 'Nộp hồ sơ', '', { CongDoanKPI: '2' }),
];

const chot = (ID, Ky, MaND, DuLieu, o = {}) => ({
  ID, Ky, MaND, TrangThai: 'Đã chốt', DuLieu: JSON.stringify(DuLieu), DieuChinh: '[]', QuyTet: 0, ...o, // prettier-ignore
});
export const CHOT = [
  chot('KP000001', '2026-12', 'ND004', { CheDoLuong: '3P', keys: ['P3|DA10|ND004'] }),
  chot('KP000002', '2026-09', 'ND004', { keys: ['DA13|CD1|ND004'] }, { QuyTet: 120000 }),
];
export const CHOT_THANG_NAY = chot('KP000003', '2027-01', 'ND004', { CheDoLuong: '3P', keys: [] }, {
  DieuChinh: JSON.stringify([
    { ten: 'Thưởng nóng', soTien: 500000, dot: 1 },
    { ten: 'Trừ tạm ứng', soTien: -200000, dot: 2 },
  ]),
}); // prettier-ignore

const cong = (ID, MaND, o) => ({ ID, Ky: '2027-01', MaND, NgayCong: '', DiTre: '', SoLoi: '', GhiChu: '', ...o }); // prettier-ignore
export const CONG_THANG = [
  cong('CC000001', 'ND004', { NgayCong: 24, DiTre: 2 }),
  cong('CC000002', 'ND005', { NgayCong: 13.5, DiTre: 0, SoLoi: 2, GhiChu: 'Nghỉ không lương' }),
  cong('CC000003', 'ND007', { DiTre: 5 }),
  cong('CC000004', 'ND008', { NgayCong: 28, DiTre: 3 }),
  cong('CC000005', 'ND012', { NgayCong: 0 }),
];

export const DICH_VU = [
  { ID: 'S1', MaDV: 'DV_TL', TenDV: 'Dịch vụ pháp lý', HoaHongNV: 0 },
  { ID: 'S2', MaDV: 'DV_CKS', TenDV: 'Chữ ký số', HoaHongNV: 150000 },
  { ID: 'S3', MaDV: 'DV_GT', TenDV: 'Bảo hiểm giới thiệu', HoaHongNV: 40000 },
];

export function the_gioi_3p(cau_hinh) {
  return {
    NguoiDung: NGUOI_DUNG,
    NV_CheDo: CHE_DO,
    CH_Luong3P: cau_hinh,
    CH_DichVu: DICH_VU,
    DonHang: DON,
    ChiTietDon: DONG,
    ThanhToan: PHIEU,
    DuAn: DU_AN,
    CongViec: VIEC,
    BaoGia: [{ MaBG: 'BG01', NguoiLap: 'ND005', ChiTiet: JSON.stringify([{ TenDV: 'Tăng vốn', ThanhTien: 2500001 }, { TenDV: 'Tùy chọn', ThanhTien: 900000, TuyChon: true }]) }], // prettier-ignore
    KhachHang: [{ MaKH: 'KH0001', TenDN: 'Công ty Mẫu A' }],
    KPI_Chot: CHOT,
    L3P_CongThang: CONG_THANG,
  };
}
