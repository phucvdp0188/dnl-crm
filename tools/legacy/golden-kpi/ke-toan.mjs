// Kịch bản golden KPI kế toán (`Manage.js:kk_heSo_`, `kk_mucChuan_`, `kk_compute2_`).
// `bv_kpi_` (điểm Bảng việc) đã có golden riêng (K03–K05): ở đây thay bằng điểm cho sẵn.
import { NGUOI_DUNG } from './the-gioi-3p.mjs';

const kh = (MaKH, o) => ({
  MaKH, TenDN: `Công ty ${MaKH}`, NV_PhuTrach: 'ND006', TrangThai: 'Đang hợp tác', LinhVuc: 'Dịch vụ', CoXNK: '', CoLaoDong: '', ...o, // prettier-ignore
});
const KHACH = [
  kh('KH01', {}),
  kh('KH02', { LinhVuc: 'Thương mại', CoLaoDong: 'Có' }),
  kh('KH03', { LinhVuc: 'Thương mại - Có XNK' }),
  kh('KH04', { LinhVuc: 'Sản xuất', CoXNK: 'Có', CoLaoDong: 'Có' }),
  kh('KH05', { LinhVuc: 'Gia công' }),
  kh('KH06', { LinhVuc: 'Xây dựng', CoLaoDong: 'Có' }),
  kh('KH07', { LinhVuc: '' }),
  kh('KH08', { TrangThai: 'Ngừng hợp tác' }),
  kh('KH09', { LinhVuc: 'Thi công' }), // không còn dùng dịch vụ kế toán
  kh('KH10', { NV_PhuTrach: 'ND007' }),
];
const hd = (MaKH, Ky, SoHD_DauVao, SoHD_DauRa) => ({ MaKH, Ky, SoHD_DauVao, SoHD_DauRa });
const HOA_DON = [
  hd('KH01', '2026-12', 40, 12), hd('KH02', '2026-12', 130, 75), hd('KH04', '2026-12', 33, ''),
  hd('KH01', '2026-11', 999, 999), hd('KH08', '2026-12', 500, 500), hd('KH10', '2026-12', 7, 3), // prettier-ignore
];

const nhom = (id, o) => ({ id, ten: id, w: 25, ok: 0, fail: 0, pend: 0, diem: null, tinh: false, dsTre: [], ...o }); // prettier-ignore
const BV = {
  A: { diem: 97.5, xepLoai: 'A', ql: null, coBan: { diem: 97.5, wCLThuc: 10, chatLuong: { diem: 100, traVe: 0, ds: [] }, nhom: [nhom('thue', { ok: 8, fail: 1, diem: 88.9, tinh: true, dsTre: ['Tờ khai KH01'] }), nhom('ps', { ok: 3, diem: 100, tinh: true })] } }, // prettier-ignore
  A_tra_ve: { diem: 98, xepLoai: 'A', ql: null, coBan: { diem: 98, wCLThuc: 10, chatLuong: { diem: 80, traVe: 1, ds: ['BC01'] }, nhom: [] } }, // prettier-ignore
  B: { diem: 82.4, xepLoai: 'B', ql: { phan: [{ ten: 'Trung bình nhóm', w: 50, diem: 82.4 }] }, coBan: { diem: 70, wCLThuc: 0, chatLuong: { diem: 60, traVe: 2, ds: [] }, nhom: [nhom('thue', { diem: null })] } }, // prettier-ignore
  C: { diem: 60, xepLoai: 'C', ql: null, coBan: { diem: 60, wCLThuc: 10, chatLuong: { diem: 100, traVe: 0, ds: [] }, nhom: [] } }, // prettier-ignore
  D: { diem: 12, xepLoai: 'D', ql: null, coBan: { diem: 12, wCLThuc: 10, chatLuong: { diem: 0, traVe: 5, ds: [] }, nhom: [] } }, // prettier-ignore
};

const cai_dat = (name, val) => ({ Nhom: 'CaiDat', GiaTri: `${name}=${JSON.stringify(val)}` });
const CFG = { donGiaKH: 250000, donGiaHD: 1500, dinhMucHD: 30, apBat: 'Có' };
const MUC = {
  ND006: [
    { tu: '2026-11', muc: 3333333 },
    { tu: '2027-02', muc: 9999999 },
    { tu: '2026-01', muc: 1 },
  ],
};

export function kich_ban_ke_toan() {
  const the_gioi = {
    MD: { NguoiDung: NGUOI_DUNG, KhachHang: KHACH, HoaDonThang: HOA_DON, CH_DanhMuc: [] },
  };
  the_gioi.CFG = {
    ...the_gioi.MD,
    CH_DanhMuc: [cai_dat('KPIKT_CauHinh', CFG), cai_dat('KPIKT_MucThuong', MUC)],
  };
  the_gioi.CFG_KHONG_DM = {
    ...the_gioi.MD,
    CH_DanhMuc: [cai_dat('KPIKT_CauHinh', { ...CFG, dinhMucHD: 0, apDiem: '', apThem: 7.5, tyLeB: 33.3, hsXNK: 0.33 })], // prettier-ignore
  };
  const tinh = (ctx, bv, nv, ky) => {
    ctx.bv_kpi_ = () => bv;
    ctx.kh_keToan_ = (maKH) => ({ dang: maKH !== 'KH09' });
    return ctx.kk_compute2_(nv, ky, ctx.kk_cfg_());
  };
  return {
    the_gioi,
    chay_kich_ban(chay) {
      for (const tg of ['MD', 'CFG', 'CFG_KHONG_DM']) {
        for (const [ten, bv] of Object.entries(BV)) {
          chay(`kk-${tg}-${ten}`, `Thù lao kế toán: điểm ${ten}`, tg, '2027-01-05', 'kk_compute2_', [bv, 'ND006', '2026-12'], (ctx) => tinh(ctx, bv, 'ND006', '2026-12')); // prettier-ignore
        }
      }
      for (const nv of ['ND001', 'ND002', 'ND003', 'ND007']) {
        chay(`kk-vai-tro-${nv}`, 'Mức chuẩn theo vai trò', 'CFG', '2027-01-05', 'kk_compute2_', [BV.B, nv, '2026-12'], (ctx) => tinh(ctx, BV.B, nv, '2026-12')); // prettier-ignore
      }
      for (const ky of ['2025-12', '2026-10', '2026-12', '2027-05']) {
        chay(`muc-${ky}`, 'Mức thưởng chuẩn theo lịch sử', 'CFG', '2027-01-05', 'kk_mucChuan_', ['ND006', ky]); // prettier-ignore
      }
      for (const k of KHACH) {
        chay(`heso-${k.MaKH}`, 'Hệ số độ khó', 'CFG', '2027-01-05', 'kk_heSo_', [k], (ctx) => ctx.kk_heSo_(k, ctx.kk_cfg_())); // prettier-ignore
      }
      chay('cfg-md', 'Cài đặt mặc định', 'MD', '2027-01-05', 'kk_cfg_', []);
    },
  };
}
