// Kịch bản golden màn Hiệu suất (`Workflow.js:perf_stats_`).
import { NGUOI_DUNG } from './the-gioi-3p.mjs';

const ND = [
  ...NGUOI_DUNG.slice(0, 6),
  { MaND: 'ND020', HoTen: 'Đã khóa', VaiTro: 'Nhân viên', Mang: '', QuanLyTrucTiep: 'ND003', TrangThai: 'Khóa' }, // prettier-ignore
];
let so = 0;
const cv = (NguoiThucHien, o) => ({
  MaCV: `CV${String((so += 1)).padStart(3, '0')}`, NguoiThucHien, DanhMuc: 'Thuế', TrangThai: 'Hoàn thành', BatDau: '2026-12-01', NgayTao: '2026-11-28', HanXuLy: '2026-12-20', NgayHoanThanh: '2026-12-10', ...o, // prettier-ignore
});
const mo = (o) => ({ TrangThai: 'Đang làm', NgayHoanThanh: '', ...o });
const CONG_VIEC = [
  cv('ND004', {}),
  cv('ND004', { NgayHoanThanh: '2026-12-23' }),
  cv('ND004', { NgayHoanThanh: '2026-12-04', BatDau: '', DanhMuc: '' }),
  cv('ND004', { NgayHoanThanh: '2026-12-02', BatDau: '2026-12-09', HanXuLy: '' }),
  cv('ND004', { NgayHoanThanh: '2026-09-15', HanXuLy: '2026-09-10' }),
  cv('ND004', { NgayHoanThanh: '2026-07-01' }),
  cv('ND004', { NgayHoanThanh: '2026-06-30' }),
  cv('ND004', mo({ HanXuLy: '2026-12-15' })),
  cv('ND004', mo({ HanXuLy: '2027-01-30', DanhMuc: 'Kế toán' })),
  cv('ND004', { TrangThai: 'Hủy' }),
  cv('ND004', { NgayHoanThanh: '' }),
  cv('ND005', { DanhMuc: 'Kế toán', NgayHoanThanh: '2026-12-31', HanXuLy: '2026-12-01' }),
  cv('ND005', mo({ HanXuLy: '', ChoViec: 'CV008' })),
  cv('ND005', mo({ ChoViec: 'CV001' })),
  cv('ND006', { DanhMuc: 'Bảo hiểm', NgayHoanThanh: '2026-11-30' }),
  cv('ND003', {}),
  cv('ND002', mo({ HanXuLy: '2026-12-01' })),
  cv('ND001', {}),
  cv('ND020', {}),
];
const kh = (MaKH, NV_PhuTrach, NV_PhapLy, TrangThai = 'Đang hợp tác') => ({
  MaKH, NV_PhuTrach, NV_PhapLy, TrangThai, // prettier-ignore
});
const KHACH = [
  kh('KH01', 'ND006', 'ND004'),
  kh('KH02', 'ND006', 'ND006'),
  kh('KH03', 'ND004', ''),
  kh('KH04', 'ND005', 'ND004', 'Ngừng hợp tác'),
];
const HOA_DON = [
  { MaKH: 'KH01', Ky: '2026-11', SoHD_DauVao: 10, SoHD_DauRa: 5 },
  { MaKH: 'KH02', Ky: '2026-11', SoHD_DauVao: 3, SoHD_DauRa: '' },
  { MaKH: 'KH01', Ky: '2026-10', SoHD_DauVao: 99, SoHD_DauRa: 99 },
  { MaKH: 'KH03', Ky: '2027-02', SoHD_DauVao: 99, SoHD_DauRa: 99 },
];
const bc = (MaBC, NguoiLap, TrangThai, o = {}) => ({ MaBC, NguoiLap, TrangThai, LoaiBC: 'Tờ khai thuế GTGT', NgayLap: '2026-12-01', ...o }); // prettier-ignore
const BAO_CAO = [
  bc('BC01', 'ND006', 'Hoàn tất'),
  bc('BC02', 'ND006', 'Chờ trưởng nhóm duyệt'),
  bc('BC03', 'ND006', 'Chờ trưởng nhóm duyệt'),
  bc('BC04', 'ND004', 'Chờ khách duyệt', { NgayLap: '2026-12-20' }),
  bc('BC05', 'ND004', 'Nháp'),
  bc('BC06', 'ND004', 'Không chấp nhận'),
  bc('BC07', 'ND001', 'Chờ khách duyệt'),
  bc('BC08', 'ND004', 'Hủy'),
];
const ls = (MaBC, ThoiGian, HanhDong) => ({ MaBC, ThoiGian, HanhDong });
const LICH_SU = [
  ls('BC01', '2026-12-05 09:00:00', 'Trả về'),
  ls('BC01', '2026-12-09 09:00:00', 'Hoàn tất'),
  ls('BC02', '2026-12-15 09:00:00', 'Gửi duyệt'),
  ls('BC02', '2026-12-11 09:00:00', 'Trả về'),
  ls('BC03', '2026-12-28 09:00:00', 'Gửi duyệt'),
  ls('BC04', '2026-11-05 09:00:00', 'Trả về'),
  ls('BC04', '2026-12-25 09:00:00', 'Khách từ chối'),
];
const dx = (MaDX, NguoiTao, NguoiDuyet, o = {}) => ({
  MaDX, NguoiTao, NguoiDuyet, TrangThai: 'Chờ duyệt', TenLoai: 'Tạm ứng', NgayTao: '2026-12-20', Buoc: '', ...o, // prettier-ignore
});
const DE_XUAT = [
  dx('DX01', 'ND004', 'ND003'),
  dx('DX02', 'ND005', 'ND003, ND002', { Buoc: JSON.stringify([{ at: '2026-12-28 08:00:00', fw: [{ at: '2026-12-29 08:00:00' }] }]) }), // prettier-ignore
  dx('DX03', 'ND004', 'ND003', { TrangThai: 'Đã duyệt' }),
];
const PHAN_QUYEN = [{ ChucNang: 'HQ_XEM', NhanVien: 'Không', TruongNhom: 'Có', QuanLy: 'Có' }];

export function kich_ban_hieu_suat() {
  const the_gioi = {
    H: {
      NguoiDung: ND, CongViec: CONG_VIEC, KhachHang: KHACH, HoaDonThang: HOA_DON, BaoCao: BAO_CAO,
      BaoCao_LichSu: LICH_SU, DeXuat: DE_XUAT, CH_PhanQuyen: PHAN_QUYEN, // prettier-ignore
    },
  };
  const user = (MaND) => ND.find((u) => u.MaND === MaND);
  return {
    the_gioi,
    chay_kich_ban(chay) {
      for (const [id, nv, p] of [
        ['admin-thang', 'ND001', {}],
        ['admin-thang-truoc', 'ND001', { _per: 'm1' }],
        ['admin-quy', 'ND001', { _per: 'q0' }],
        ['admin-mot-nguoi', 'ND001', { nv: 'ND004' }],
        ['admin-tuy-chon', 'ND001', { _per: 'c', tuNgay: '2026-07-01', denNgay: '2026-12-05' }],
        ['admin-khong-ky', 'ND001', { _per: 'x' }],
        ['truong-nhom', 'ND003', {}],
        ['nhan-vien', 'ND004', {}],
      ]) {
        chay(`hs-${id}`, 'Màn Hiệu suất', 'H', '2026-12-30', 'perf_stats_', [nv, p], (ctx) => ctx.perf_stats_(user(nv), { ...p })); // prettier-ignore
      }
    },
  };
}
