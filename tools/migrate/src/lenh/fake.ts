import {
  ENUM_NGHIEP_VU,
  MA_QUYEN,
  MA_TRAN_MAC_DINH,
  MO_TA_QUYEN,
  trang_thai_thanh_toan,
  type TenEnum,
} from '@dnl/domain';
import { Faker, base, en, vi } from '@faker-js/faker';
import path from 'node:path';
import { ghi_csv, ghi_manifest, tao_thu_muc, type Dong, type Manifest } from '../io.js';
import { TIEU_DE_SHEET } from '../legacy/sheets.js';
import { hash_pbkdf2_cu, hash_sha256_cu } from '../mat-khau.js';
import { BANG } from '../mapping/spec.js';
import { ghi_xlsx } from '../xlsx.js';

/**
 * Bộ dữ liệu giả theo đúng tiêu đề 18 sheet pilot (`docs/input/headers.csv`), dùng khi chưa có
 * export ẩn danh. Tỉ lệ số dòng giữa các bảng theo số dòng thật (schema-legacy.md, 151 khách).
 * Tất định theo `seed`. Không chứa dữ liệu thật.
 */

export const MAT_KHAU_GIA = 'matkhau-gia-123';

export interface TuyChonFake {
  khach: number;
  seed: number;
  /** Thêm dữ liệu lỗi có chủ đích để kiểm tra migration_issue. */
  loi?: boolean;
}

export interface BoDuLieuGia {
  sheet: Map<string, Dong[]>;
  seq: Map<string, number>;
  /** Ô số (sheet → cột) để ghi xlsx thành ô số như Sheets. */
  cot_so: Map<string, Set<string>>;
  /** Ô cố ý ghi dạng số trong cột chuỗi (giả lập Sheets làm mất số 0), chỉ khi `loi`. */
  o_so_hoa: Array<{ sheet: string; code: string; cot: string }>;
}

const nhan = (ten: TenEnum) => Object.values(ENUM_NGHIEP_VU[ten].nhan_cua_ma);
const p2 = (n: number) => String(n).padStart(2, '0');
const ma = (tien_to: string, n: number, dem: number) => tien_to + String(n).padStart(dem, '0');

const VIEC_MAU = [
  'Nhận hồ sơ',
  'Soạn hồ sơ',
  'Ký hồ sơ',
  'Nộp cơ quan',
  'Nhận kết quả',
  'Bàn giao khách',
];

export function sinh_du_lieu_gia(tc: TuyChonFake): BoDuLieuGia {
  const f = new Faker({ locale: [vi, en, base] });
  f.seed(tc.seed);
  const chon = <T>(ds: readonly T[]): T => f.helpers.arrayElement(ds as T[]);
  const co = (p: number) => f.number.float({ min: 0, max: 1 }) < p;
  const so = (min: number, max: number) => f.number.int({ min, max });
  const tien = (min: number, max: number) => so(min / 1000, max / 1000) * 1000;
  const ngay = (tu = '2023-01-01', den = '2026-11-20') => {
    const d = f.date.between({ from: `${tu}T00:00:00Z`, to: `${den}T00:00:00Z` });
    return `${d.getUTCFullYear()}-${p2(d.getUTCMonth() + 1)}-${p2(d.getUTCDate())}`;
  };
  const luc = (ng: string) => `${ng} ${p2(so(7, 18))}:${p2(so(0, 59))}:${p2(so(0, 59))}`;
  const cong_ngay = (ng: string, n: number) => {
    const d = new Date(`${ng}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + n);
    return d.toISOString().slice(0, 10);
  };
  const da_dung = new Set<string>();
  const duy_nhat = (sinh: () => string) => {
    for (;;) {
      const v = sinh();
      if (!da_dung.has(v)) {
        da_dung.add(v);
        return v;
      }
    }
  };
  // Nhiều MST, SĐT, CCCD có số 0 đầu: phải giữ được khi chuyển.
  const mst = () =>
    duy_nhat(() => '0' + f.string.numeric(9)) + (co(0.1) ? '-' + f.string.numeric(3) : '');
  const sdt = () => duy_nhat(() => '0' + chon(['3', '5', '7', '8', '9']) + f.string.numeric(8));
  const cccd = () => duy_nhat(() => '0' + f.string.numeric(11));
  const email = (ten: string) =>
    duy_nhat(
      () => `${f.internet.username({ firstName: ten }).toLowerCase()}${so(1, 999)}@example.com`,
    );
  const ho_ten = () => f.person.fullName();
  const ten_cty = () => `Công ty ${chon(['TNHH', 'CP', 'TNHH MTV'])} ${f.company.name()}`;
  const cau = () => f.lorem.sentence({ min: 3, max: 12 });

  const sheet = new Map<string, Dong[]>();
  const dat = (ten: string, dong: Dong[]) => sheet.set(ten, dong);
  const dong_rong = (ten: string): Dong =>
    Object.fromEntries(TIEU_DE_SHEET[ten]!.map((c) => [c, ''])) as Dong;

  // ── Người dùng: cây quản lý 3 cấp + tài khoản khách và NCC ──────────────────────────
  const nd: Dong[] = [];
  const them_nd = (vai: string, ql: string, them: Partial<Dong> = {}) => {
    const code = ma('ND', nd.length + 1, 3);
    const salt = f.string.hexadecimal({ length: 16, casing: 'lower', prefix: '' });
    const cu = nd.length % 5 === 4; // một số người còn hash SHA-256 cũ
    const ten = ho_ten();
    nd.push({
      ...dong_rong('NguoiDung'),
      MaND: code,
      TenDangNhap: code === 'ND001' ? 'admin' : `nv${code.slice(2)}`,
      MatKhauHash: cu ? hash_sha256_cu(salt, MAT_KHAU_GIA) : hash_pbkdf2_cu(salt, MAT_KHAU_GIA),
      Salt: salt,
      HoTen: ten,
      SDT: sdt(),
      Email: email(ten),
      VaiTro: vai,
      QuanLyTrucTiep: ql,
      Mang: chon(['Tất cả', 'Kế toán', 'Pháp lý', '']),
      TrangThai: 'Hoạt động',
      LanDangNhapCuoi: luc(ngay('2026-01-01')),
      DoiMK: '',
      ...them,
    });
    return code;
  };
  them_nd('Admin', '', { Mang: 'Tất cả' });
  const QL = [them_nd('Quản lý', ''), them_nd('Quản lý', '')];
  const TN = [
    them_nd('Trưởng nhóm', QL[0]!),
    them_nd('Trưởng nhóm', QL[0]!),
    them_nd('Trưởng nhóm', QL[1]!),
  ];
  const NV: string[] = [];
  for (let i = 0; i < 8; i++) NV.push(them_nd('Nhân viên', TN[i % 3]!));
  NV.push(them_nd('Nhân viên', NV[0]!)); // cấp thứ 4 dưới QL
  them_nd('Nhân viên', TN[1]!, { TrangThai: 'Khóa' });
  const NHAN_VIEN = [...TN, ...NV];
  const ai = () => chon(NHAN_VIEN);

  // ── Danh mục và cài đặt ─────────────────────────────────────────────────────────────
  const DM: Record<string, string[]> = {
    LoaiDuAn: ['Thành lập doanh nghiệp', 'Thay đổi ĐKKD', 'Giải thể', 'Giấy phép con', 'Hoàn thuế'],
    DanhMucCV: ['Kế toán', 'Thuế', 'Bảo hiểm', 'Pháp lý', 'Nội bộ', 'Chăm sóc khách'],
    ChucVuNDD: ['Giám đốc', 'Tổng giám đốc', 'Chủ tịch HĐTV', 'Chủ hộ kinh doanh'],
    VaiTroLH: ['Chủ doanh nghiệp', 'Kế toán', 'Đầu mối', 'Nhân sự'],
    NhaCungCap: ['VNPT', 'Viettel', 'BKAV', 'MISA'],
    LoaiBaoCao: ['Tờ khai GTGT', 'Báo cáo tài chính', 'Quyết toán TNCN', 'Báo cáo BHXH'],
  };
  const CAI_DAT = [
    'VAT_MacDinh=8%',
    'PhuThuXNK_MacDinh=20',
    'LuuTruSauThang=3',
    'HanThuNgay=10',
    'TenCongTy=Công ty Dịch vụ Thử nghiệm',
    'BoChungTu={"them":[],"bo":[]}',
    'EmailGui=',
    'ChiaSeFile=Riêng tư',
  ];
  const dm: Dong[] = [];
  for (const [nhom, ds] of Object.entries(DM)) {
    for (const g of ds)
      dm.push({ ID: ma('DM', dm.length + 1, 4), Nhom: nhom, GiaTri: g, MoTa: '' });
  }
  for (const g of CAI_DAT) {
    dm.push({ ID: ma('DM', dm.length + 1, 4), Nhom: 'CaiDat', GiaTri: g, MoTa: 'Cài đặt thử' });
  }
  dat('CH_DanhMuc', dm);

  // ── Phân quyền: ma trận mặc định + 6 dòng trùng như sheet thật (V6) ────────────────
  const pq: Dong[] = [];
  const dong_pq = (code: (typeof MA_QUYEN)[number]): Dong => ({
    ChucNang: code,
    MoTa: MO_TA_QUYEN[code],
    NhanVien: MA_TRAN_MAC_DINH.NV.has(code) ? 'Có' : 'Không',
    TruongNhom: MA_TRAN_MAC_DINH.TN.has(code) ? 'Có' : 'Không',
    QuanLy: MA_TRAN_MAC_DINH.QL.has(code) ? 'Có' : 'Không',
    KhachHang: MA_TRAN_MAC_DINH.KH.has(code) ? 'Có' : 'Không',
  });
  for (const code of MA_QUYEN) pq.push(dong_pq(code));
  for (const code of ['DX_TAO', 'DX_XEM', 'DX_CHI', 'HQ_XEM', 'KPI_XEM', 'KPI_CHOT'] as const) {
    pq.push(dong_pq(code));
  }
  dat('CH_PhanQuyen', pq);

  // ── Dịch vụ: dòng chung + dòng giá riêng theo lĩnh vực/khách (cùng MaDV) ────────────
  const so_kh = tc.khach;
  const MA_KH = Array.from({ length: so_kh }, (_, i) => ma('KH', i + 1, 4));
  const dv: Dong[] = [];
  const NHOM_DV = nhan('NHOM_DV');
  const MA_DV: string[] = [];
  const GIA_DV = new Map<string, number>();
  const ten_dv = new Map<string, string>();
  for (let i = 0; i < 30; i++) {
    const nhom = NHOM_DV[i % NHOM_DV.length]!;
    const ma_dv = `${['KT', 'TH', 'BH', 'PL', 'SP', 'KH'][i % 6]}${p2(Math.floor(i / 6) + 1)}`;
    MA_DV.push(ma_dv);
    const gia = tien(300_000, 8_000_000);
    GIA_DV.set(ma_dv, gia);
    ten_dv.set(ma_dv, `Dịch vụ ${nhom.toLowerCase()} ${i + 1}`);
    dv.push({
      ...dong_rong('CH_DichVu'),
      ID: ma('G', dv.length + 1, 4),
      MaDV: ma_dv,
      TenDV: ten_dv.get(ma_dv)!,
      NhomDV: nhom,
      CachTinhPhi: chon(nhan('CACH_TINH')),
      DonGia: String(gia),
      ChuKyThu: chon(nhan('CHU_KY_THU')),
      KichHoat: chon(['', 'Có', 'Có', 'Không']),
      DonGiaNhap: co(0.3) ? String(Math.round(gia * 0.6)) : '',
      ThueVAT_Ban: chon(nhan('VAT')),
      LoaiSP: co(0.2) ? chon(nhan('LOAI_SP')) : '',
      ThoiHanThang: co(0.2) ? String(chon([12, 24, 36])) : '',
      NhaCungCap: co(0.2) ? chon(DM.NhaCungCap!) : '',
      HoSoCanChuanBi: 'Giấy phép kinh doanh\nCCCD người đại diện',
      DVT: chon(['Tháng', 'Gói', 'Hồ sơ']),
      MoTa: cau(),
      TG_Tu: String(so(1, 5)),
      TG_Den: String(so(5, 15)),
      TG_DonVi: chon(nhan('TG_DONVI')),
      TG_HienNgay: chon(['', 'Có', 'Không']),
      TV_CamKetHoan: chon(['', ...nhan('CAM_KET_HOAN')]),
      CachBan: chon(nhan('CACH_BAN')),
      HHGioiThieu: co(0.2) ? chon(['10%', '150000']) : '',
      HoaHongNV: co(0.3) ? String(tien(50_000, 300_000)) : '',
    });
  }
  for (let i = 0; i < 10; i++) {
    const ma_dv = MA_DV[i]!;
    const rieng_kh = i % 2 === 0;
    dv.push({
      ...dv[i]!,
      ID: ma('G', dv.length + 1, 4),
      MaKH: rieng_kh ? chon(MA_KH) : '',
      LinhVuc: rieng_kh ? '' : chon(nhan('LINH_VUC')),
      DonGia: String(Math.round((GIA_DV.get(ma_dv)! * 0.9) / 1000) * 1000),
    });
  }
  dat('CH_DichVu', dv);

  // ── Liên hệ ──────────────────────────────────────────────────────────────────────────
  const lh: Dong[] = [];
  const so_lh = Math.round(so_kh * 0.87);
  for (let i = 0; i < so_lh; i++) {
    const ten = ho_ten();
    const zalo = co(0.3);
    lh.push({
      ...dong_rong('LienHe'),
      MaLH: ma('LH', i + 1, 5),
      HoTen: ten,
      SDT: sdt(),
      Email: co(0.7) ? email(ten) : '',
      ChucDanh: chon(['Giám đốc', 'Kế toán trưởng', 'Chủ hộ', '']),
      DiaChi: co(0.5) ? f.location.streetAddress() : '',
      NguoiPhuTrach: ai(),
      NgayTao: ngay(),
      GhiChu: co(0.4) ? cau() : '',
      ZaloUID: zalo ? f.string.numeric(18) : '',
      ZaloTen: zalo ? ten : '',
      ZaloTuongTacCuoi: zalo ? luc(ngay('2026-01-01')) : '',
      ZaloKhongPH: zalo ? String(so(0, 3)) : '',
      ZaloUuTienEmail: zalo && co(0.3) ? 'Có' : '',
      ZaloMaMoi: zalo ? f.string.alphanumeric(8) : '',
    });
  }
  dat('LienHe', lh);
  const MA_LH = lh.map((d) => d.MaLH!);

  // ── Khách hàng ───────────────────────────────────────────────────────────────────────
  const kh: Dong[] = [];
  for (let i = 0; i < so_kh; i++) {
    const loai = chon(['Doanh nghiệp', 'Doanh nghiệp', 'Doanh nghiệp', 'Hộ kinh doanh', 'Cá nhân']);
    const ca_nhan = loai === 'Cá nhân';
    const ten_ndd = ho_ten();
    const tn = chon(TN);
    kh.push({
      ...dong_rong('KhachHang'),
      MaKH: MA_KH[i]!,
      TenDN: ca_nhan ? ten_ndd : ten_cty(),
      MST: ca_nhan ? '' : mst(),
      DiaChi: f.location.streetAddress({ useFullAddress: true }),
      NguoiDaiDien: ten_ndd,
      ChucVuNDD: chon(DM.ChucVuNDD!),
      SDT: sdt(),
      Email: email(ten_ndd),
      LoaiHinh: ca_nhan ? '' : chon(nhan('LOAI_HINH')),
      LinhVuc: chon(nhan('LINH_VUC')),
      CoXNK: chon(['Có', 'Không']),
      PhuThuXNK: co(0.2) ? String(chon([10, 20, 30])) : '',
      ThueVAT: chon(nhan('VAT')),
      KyKeKhaiThue: chon(nhan('KY_KE_KHAI')),
      CoLaoDong: chon(['Có', 'Không']),
      NgayBatDau: ngay('2020-01-01'),
      TinhTrang: chon(nhan('TINH_TRANG_DN')),
      TrangThai: chon(nhan('TT_KH')),
      LoaiKH: loai,
      NguonKhach: chon(nhan('NGUON_KH')),
      MaNGT: co(0.2) ? ma('GT', so(1, 44), 4) : '',
      MaLH: co(0.6) ? chon(MA_LH) : '',
      NV_PhuTrach: chon(NV),
      TruongNhom: tn,
      NV_PhapLy: co(0.4) ? chon(NV) : '',
      ThuMucDrive: `https://drive.google.com/drive/folders/${f.string.alphanumeric(28)}`,
      GhiChu: co(0.3) ? cau() : '',
      BoChungTu: co(0.15) ? JSON.stringify({ them: ['Bảng lương'], bo: [] }) : '',
      KyKetXuat: chon(['', ...nhan('KY_KET_XUAT')]),
      KyKiemKe: chon(['', ...nhan('KY_KIEM_KE')]),
      DongKPCD: chon(['', 'Có', 'Không']),
      HanNopBH: chon(['', '20', '30']),
      CCCD: ca_nhan ? cccd() : '',
      NgayCapCCCD: ca_nhan ? ngay('2018-01-01', '2024-12-31') : '',
      NoiCapCCCD: ca_nhan ? 'Cục Cảnh sát QLHC về TTXH' : '',
      TenDNDuKien: ca_nhan && co(0.5) ? ten_cty() : '',
      LaDoiTacGui: co(0.05) ? 'Có' : '',
      MaDTGui: i > 10 && co(0.05) ? MA_KH[so(0, 9)]! : '',
    });
  }
  dat('KhachHang', kh);

  // tài khoản khách và nhà cung cấp
  them_nd('Khách hàng', '', { MaKH: MA_KH[1]!, Mang: '' });
  them_nd('Khách hàng', '', { MaKH: MA_KH[2]!, Mang: '', DoiMK: 'Có' });
  them_nd('Nhà cung cấp', '', { MaDT: 'DT001', Mang: '' });
  dat('NguoiDung', nd);

  // ── KH_LienHe, KH_DichVu ────────────────────────────────────────────────────────────
  const klh: Dong[] = [];
  for (let i = 0; i < Math.round(so_kh * 0.15); i++) {
    klh.push({
      ...dong_rong('KH_LienHe'),
      ID: ma('KLH', i + 1, 5),
      MaKH: chon(MA_KH),
      MaLH: chon(MA_LH),
      VaiTro: chon(DM.VaiTroLH!),
      NhanTB: chon(['', 'Có']),
      GhiChu: co(0.2) ? cau() : '',
      NgayTao: ngay(),
      NguoiTao: ai(),
      LoaiTin: co(0.3) ? 'bao_cao, de_nghi_tt' : '',
      KenhTin: chon(['', 'Chỉ Email', 'Chỉ Zalo']),
    });
  }
  dat('KH_LienHe', klh);
  const kdv: Dong[] = [];
  for (let i = 0; i < Math.round(so_kh * 0.75); i++) {
    const tu = ngay('2022-01-01');
    kdv.push({
      ...dong_rong('KH_DichVu'),
      ID: ma('DVK', i + 1, 5),
      MaKH: chon(MA_KH),
      MaDV: chon(MA_DV),
      MucPhiRieng: co(0.3) ? String(tien(500_000, 5_000_000)) : '',
      TuNgay: tu,
      DenNgay: co(0.3) ? cong_ngay(tu, so(90, 720)) : '',
      TrangThai: chon(nhan('TT_DV')),
      GhiChu: co(0.2) ? cau() : '',
      KyThuPhi: chon(['', ...nhan('KY_THU_KH')]),
      GiamGia: co(0.1) ? chon(['5%', '300000']) : '',
      HanThuNgay: co(0.2) ? String(so(5, 20)) : '',
    });
  }
  dat('KH_DichVu', kdv);

  // ── Cơ hội và hoạt động ─────────────────────────────────────────────────────────────
  const ch: Dong[] = [];
  for (let i = 0; i < Math.round(so_kh * 0.57); i++) {
    const gd = chon(nhan('GD_CH'));
    const tao = ngay('2024-01-01');
    ch.push({
      ...dong_rong('CoHoi'),
      MaCH: ma('CH', i + 1, 5),
      TenCH: `Tư vấn ${chon(['thành lập', 'kế toán', 'thuế', 'giấy phép'])} ${i + 1}`,
      MaLH: chon(MA_LH),
      MaKH: co(0.5) ? chon(MA_KH) : '',
      TenDNMoi: co(0.3) ? ten_cty() : '',
      DichVu: f.helpers.arrayElements(MA_DV, { min: 1, max: 3 }).join(','),
      GiaTriDuKien: String(tien(1_000_000, 50_000_000)),
      GiaiDoan: gd,
      NguonKhach: chon(nhan('NGUON_KH')),
      NguoiPhuTrach: ai(),
      NgayTao: tao,
      NgayDuKienChot: cong_ngay(tao, so(7, 60)),
      NgayHenTiep: co(0.5) ? cong_ngay(tao, so(1, 30)) : '',
      NgayChot: gd === 'Thắng' || gd === 'Thua' ? cong_ngay(tao, so(5, 90)) : '',
      LyDoThua: gd === 'Thua' ? cau() : '',
      NguoiTao: ai(),
      GhiChu: co(0.4) ? cau() : '',
    });
  }
  const hd_ch: Dong[] = [];
  for (let i = 0; i < Math.round(so_kh * 1.95); i++) {
    const c = chon(ch);
    hd_ch.push({
      ID: ma('HCH', i + 1, 6),
      MaCH: c.MaCH!,
      ThoiGian: luc(cong_ngay(c.NgayTao!, so(0, 40))),
      MaND: ai(),
      Loai: chon(nhan('LOAI_HDCH')),
      NoiDung: cau(),
      NgayHenTiep: co(0.3) ? cong_ngay(c.NgayTao!, so(1, 50)) : '',
    });
  }
  dat('CoHoi_HoatDong', hd_ch);

  // ── Báo giá, đơn hàng, chi tiết đơn, hợp đồng, thu chi ──────────────────────────────
  const dong_gia = (ma_dv: string, tuy_chon = false) => {
    const sl = so(1, 3);
    const dg = GIA_DV.get(ma_dv)!;
    const vat = chon(['8%', '10%', 'KCT']);
    const tt = sl * dg;
    const tien_vat = vat === 'KCT' ? 0 : Math.round((tt * parseInt(vat, 10)) / 100);
    return {
      MaDV: ma_dv,
      TenDV: ten_dv.get(ma_dv)!,
      CachTinhPhi: 'Cố định',
      ChuKyThu: chon(nhan('CHU_KY_THU')),
      DonGia: dg,
      SoLuong: sl,
      ThanhTien: tt,
      GhiChu: co(0.2) ? cau() : '',
      ThueVAT: vat,
      TienVAT: tien_vat,
      ...(tuy_chon ? { TuyChon: 1 } : {}),
      ...(co(0.2)
        ? { TG_Set: 1, TG_Tu: so(1, 5), TG_Den: so(6, 20), TG_DonVi: 'Ngày làm việc' }
        : {}),
    };
  };
  const bg: Dong[] = [];
  for (let i = 0; i < Math.round(so_kh * 0.72); i++) {
    const kh_co = co(0.7) ? chon(kh) : undefined;
    const dongs = Array.from({ length: so(1, 4) }, (_, j) => dong_gia(chon(MA_DV), j === 3));
    const tinh = dongs.filter((d) => !('TuyChon' in d));
    const truoc = tinh.reduce((s, d) => s + d.ThanhTien, 0);
    const vat = tinh.reduce((s, d) => s + d.TienVAT, 0);
    const lap = ngay('2024-01-01');
    bg.push({
      ...dong_rong('BaoGia'),
      MaBG: ma('BG', i + 1, 5),
      MaKH: kh_co?.MaKH ?? '',
      TenKhach: kh_co?.TenDN ?? ten_cty(),
      MST: kh_co?.MST ?? mst(),
      DiaChi: kh_co?.DiaChi ?? f.location.streetAddress(),
      NguoiLienHe: ho_ten(),
      ChucVuNDD: chon(DM.ChucVuNDD!),
      SDT: kh_co?.SDT ?? sdt(),
      Email: kh_co?.Email ?? '',
      LinhVuc: chon(nhan('LINH_VUC')),
      ThueVAT: chon(nhan('VAT')),
      NgayLap: lap,
      HieuLucDen: cong_ngay(lap, 30),
      ChiTiet: JSON.stringify(dongs),
      TongTruocThue: String(truoc),
      TienVAT: String(vat),
      TongTien: String(truoc + vat),
      TrangThai: chon(nhan('TT_BG')),
      NguoiLap: ai(),
      GhiChu: co(0.3) ? cau() : '',
      KH_Token: co(0.5) ? f.string.alphanumeric(32) : '',
      KH_Luc: co(0.3) ? luc(cong_ngay(lap, 3)) : '',
      TG_Cach: chon(nhan('TG_CACH')),
      TG_HienNgay: chon(nhan('TG_HIEN')),
      LoaiKH: chon(nhan('LOAI_KH')),
      MaCH: co(0.5) ? chon(ch).MaCH! : '',
      MauVB: chon(nhan('MAU_VB_BAO_GIA')),
      TV_CamKetHoan: chon(['', ...nhan('CAM_KET_HOAN')]),
    });
  }

  const dh: Dong[] = [];
  const ctd: Dong[] = [];
  const ctd_cua_don = new Map<string, string[]>();
  for (let i = 0; i < Math.round(so_kh * 2.7); i++) {
    const code = ma('DH', i + 1, 6);
    const k = chon(MA_KH);
    const dk = ngay('2023-06-01');
    let hang = 0;
    let vat = 0;
    const ds: string[] = [];
    for (let j = 0; j < so(1, 2); j++) {
      const d = dong_gia(chon(MA_DV));
      hang += d.ThanhTien;
      vat += d.TienVAT;
      const id = ma('CTD', ctd.length + 1, 7);
      ds.push(id);
      ctd.push({
        ...dong_rong('ChiTietDon'),
        ID: id,
        MaDon: code,
        MaKH: k,
        MaDV: d.MaDV,
        TenDV: d.TenDV,
        SoLuong: String(d.SoLuong),
        DonGia: String(d.DonGia),
        ThanhTien: String(d.ThanhTien),
        ThueVAT: d.ThueVAT,
        TienVAT: String(d.TienVAT),
        DonGiaNhap: co(0.3) ? String(Math.round(d.DonGia * 0.6)) : '',
        ThoiHanThang: co(0.2) ? '12' : '',
        NgayBatDau: co(0.2) ? dk : '',
        NgayHetHan: co(0.2) ? cong_ngay(dk, 365) : '',
        SoSerial: co(0.1) ? f.string.alphanumeric(16).toUpperCase() : '',
        TrangThaiNCC: co(0.2) ? chon(nhan('TT_NCC')) : '',
        NgayNCCCapNhat: co(0.1) ? luc(cong_ngay(dk, 2)) : '',
        CachBan: chon(nhan('CACH_BAN')),
        GhiChu: co(0.1) ? cau() : '',
      });
    }
    ctd_cua_don.set(code, ds);
    dh.push({
      ...dong_rong('DonHang'),
      MaDon: code,
      NgayDangKy: dk,
      MaKH: k,
      NguoiPhuTrach: ai(),
      TyLeHH: co(0.2) ? String(so(5, 20)) : '',
      HinhThucGiao: chon(nhan('HINH_THUC_GIAO')),
      TongTienHang: String(hang),
      TienVAT: String(vat),
      TongTien: String(hang + vat),
      DaThu: '0',
      ConLai: String(hang + vat),
      TrangThai: chon(nhan('TT_DON')),
      // Ghi đè sau vòng phiếu thu. Vẫn rút ở đây để các sheet khác không đổi theo seed
      // (e2e dựa vào mẫu dự án của seed 42).
      TrangThaiTT: chon(nhan('TT_TT_DON')),
      GhiChu: co(0.2) ? cau() : '',
      NguoiTao: ai(),
      NgayTao: luc(dk),
      BenThanhToan: chon(['', 'Bên A', 'Khách cuối']),
      CachThanhToan: chon(['', 'Trả trước từng vụ', 'Đối soát cuối tháng']),
      TamUngPT: co(0.3) ? String(chon([30, 50, 100])) : '',
    });
  }
  // nối báo giá ↔ đơn, cơ hội thắng ↔ đơn
  for (const b of bg) {
    if (b.TrangThai === 'Chấp nhận' && co(0.8)) {
      const d = chon(dh);
      b.MaDon = d.MaDon!;
      d.MaBG = b.MaBG!;
    }
  }
  for (const c of ch) if (c.GiaiDoan === 'Thắng') c.MaDon = chon(dh).MaDon!;

  const hdg: Dong[] = [];
  for (let i = 0; i < Math.round(so_kh * 0.44); i++) {
    const d = chon(dh);
    const ky = ngay('2024-01-01');
    const code = ma('HDG', i + 1, 5);
    d.MaHD = code;
    hdg.push({
      ...dong_rong('HopDong'),
      MaHD: code,
      MaKH: d.MaKH!,
      MaBG: d.MaBG ?? '',
      SoHD: `${so(1, 999)}/${ky.slice(0, 4)}/HĐDV`,
      LoaiHD: chon(nhan('LOAI_HD')),
      MauVB: chon(['', ...nhan('MAU_VB_HOP_DONG')]),
      NgayKy: ky,
      TuNgay: ky,
      DenNgay: cong_ngay(ky, 365),
      GiaTri: d.TongTien!,
      TrangThai: chon(nhan('TT_HD')),
      MaDon: d.MaDon!,
      GhiChu: co(0.2) ? cau() : '',
    });
  }

  const tt: Dong[] = [];
  let so_cn = 0;
  for (let i = 0; i < Math.round(so_kh * 4.95); i++) {
    const thu = co(0.9);
    // Như hệ mới và hệ cũ: không thu vào đơn đã hủy hoặc đã thu đủ.
    const con_no = dh.filter((x) => x.TrangThai !== 'Hủy' && Number(x.ConLai) > 0);
    const d = co(0.6) && con_no.length ? chon(con_no) : undefined;
    const so_tien = d
      ? Math.min(Number(d.ConLai), tien(200_000, 10_000_000))
      : tien(200_000, 5_000_000);
    if (d && thu) {
      d.DaThu = String(Number(d.DaThu) + so_tien);
      d.ConLai = String(Number(d.TongTien) - Number(d.DaThu));
    }
    const phan_bo =
      thu && !d && co(0.5)
        ? (() => {
            const a = Math.round(so_tien / 2000) * 1000;
            so_cn += 2;
            return `${ma('CN', so_cn - 1, 6)}:${a}, ${ma('CN', so_cn, 6)}:${so_tien - a}`;
          })()
        : '';
    tt.push({
      ...dong_rong('ThanhToan'),
      MaTT: ma('PT', i + 1, 6),
      Loai: thu ? 'Thu' : 'Chi',
      MaKH: thu ? (d?.MaKH ?? chon(MA_KH)) : '',
      DanhSachCN: phan_bo,
      NgayTT: ngay('2023-06-01'),
      SoTien: String(so_tien),
      HinhThuc: chon(nhan('HINH_THUC_TT')),
      NguoiThu: ai(),
      DoiTuong: thu ? 'Khách hàng' : chon(['Đối tác', 'Nhân viên', 'Khác']),
      MaDoiTuong: thu ? '' : chon(['DT001', 'ND007', '']),
      MaDon: d?.MaDon ?? '',
      GhiChu: co(0.3) ? cau() : '',
      KhoanMuc: thu ? '' : chon(['Chi phí văn phòng', 'Trả NCC']),
      TenDoiTuong: !thu && co(0.3) ? ho_ten() : '',
    });
  }

  // `Sales.js:don_calc_`: còn lại và trạng thái thanh toán suy từ số đã thu.
  for (const d of dh) {
    const tong = Number(d.TongTien);
    const thu = Number(d.DaThu);
    d.ConLai = String(d.TrangThai === 'Hủy' ? 0 : tong - thu);
    d.TrangThaiTT = ENUM_NGHIEP_VU.TT_TT_DON.nhan_cua_ma[trang_thai_thanh_toan(tong, thu)]!;
  }

  // ── Dự án, công việc, mẫu dự án ─────────────────────────────────────────────────────
  const da: Dong[] = [];
  for (let i = 0; i < Math.round(so_kh * 0.56); i++) {
    const d = chon(dh);
    const bd = ngay('2024-01-01');
    const tv = f.helpers.arrayElements(NV, { min: 1, max: 3 });
    da.push({
      ...dong_rong('DuAn'),
      MaDA: ma('DA', i + 1, 4),
      TenDA: `${chon(DM.LoaiDuAn!)} ${i + 1}`,
      MaKH: d.MaKH!,
      LoaiDA: chon(DM.LoaiDuAn!),
      QuanLyDA: chon(TN),
      ThanhVien: tv.join(','),
      NgayBatDau: bd,
      HanHoanThanh: cong_ngay(bd, so(15, 90)),
      NgayKetThuc: co(0.4) ? cong_ngay(bd, so(10, 100)) : '',
      TrangThai: chon(nhan('TT_DA')),
      GiaTri: d.TongTien!,
      MaDon: d.MaDon!,
      MaCH: co(0.4) ? chon(ch).MaCH! : '',
      ThuMuc: `https://drive.google.com/drive/folders/${f.string.alphanumeric(28)}`,
      MoTa: cau(),
      NguoiTao: ai(),
      NgayTao: bd,
      PhuTrachHS: co(0.5) ? chon(NV) : '',
      KhongTinhKPI: chon(['', 'Có', 'Không']),
      CK_So: co(0.4) ? String(so(5, 30)) : '',
      CK_DonVi: co(0.4) ? chon(nhan('TG_DONVI')) : '',
      MaBG: d.MaBG ?? '',
      DongDon: JSON.stringify(ctd_cua_don.get(d.MaDon!) ?? []),
      ThanhVienPH: co(0.2) ? chon(NV) : '',
      SoLoiHS: co(0.2) ? String(so(0, 3)) : '',
      NguoiChot: co(0.3) ? chon(NV) : '',
    });
  }
  for (const c of ch) if (c.GiaiDoan === 'Thắng' && co(0.5)) c.MaDA = chon(da).MaDA!;
  dat('CoHoi', ch);
  dat('BaoGia', bg);
  dat('DonHang', dh);
  dat('ChiTietDon', ctd);
  dat('HopDong', hdg);
  dat('ThanhToan', tt);
  dat('DuAn', da);

  const cv_dong = (code: string, du_an?: Dong): Dong => {
    const tao = du_an?.NgayBatDau ?? ngay('2024-01-01');
    const muc = f.helpers.arrayElements(VIEC_MAU, { min: 0, max: 4 });
    const checklist = muc.map((t, j) => ({
      t,
      x: j < 2,
      ...(j < 2 ? { u: chon(NV), at: luc(cong_ngay(tao, j + 1)) } : {}),
    }));
    const tt_cv = chon(nhan('TT_CV'));
    return {
      ...dong_rong('CongViec'),
      MaCV: code,
      MaKH: du_an?.MaKH ?? chon(MA_KH),
      TieuDe: `${chon(['Lập', 'Nộp', 'Kiểm tra', 'Gửi'])} ${chon(DM.LoaiBaoCao!).toLowerCase()} kỳ ${tao.slice(0, 7)}`,
      DanhMuc: chon(DM.DanhMucCV!),
      Loai: du_an ? 'Sự vụ' : chon(nhan('LOAI_CV')),
      MaMau: co(0.3) ? ma('M', so(1, 22), 2) : '',
      Ky: tao.slice(0, 7),
      NgayTao: tao,
      HanXuLy: cong_ngay(tao, so(3, 30)),
      NguoiThucHien: chon(NV),
      NguoiPhoiHop: co(0.3) ? f.helpers.arrayElements(NV, { min: 1, max: 2 }).join(',') : '',
      NguoiGiamSat: co(0.3) ? chon(TN) : '',
      NguoiGiao: chon(TN),
      UuTien: chon(nhan('UU_TIEN')),
      TrangThai: tt_cv,
      TienDo: String(tt_cv === 'Hoàn thành' ? 100 : so(0, 90)),
      Checklist: checklist.length ? JSON.stringify(checklist) : '',
      MaBC: co(0.2) ? ma('BC', so(1, 150), 6) : '',
      NgayHoanThanh: tt_cv === 'Hoàn thành' ? cong_ngay(tao, so(1, 20)) : '',
      GhiChu: co(0.2) ? cau() : '',
      MaDA: du_an?.MaDA ?? '',
      BatDau: co(0.3) ? tao : '',
      SoNgayBuoc: du_an ? String(so(1, 10)) : '',
      CongDoanKPI: du_an && co(0.5) ? String(so(1, 3)) : '',
      NgayGuiDuyet: tt_cv === 'Chờ duyệt' ? luc(cong_ngay(tao, 2)) : '',
      NguoiDuyet: tt_cv === 'Hoàn thành' && co(0.5) ? chon(TN) : '',
      NgayDuyet: tt_cv === 'Hoàn thành' && co(0.5) ? luc(cong_ngay(tao, 5)) : '',
      LichSuDuyet:
        tt_cv === 'Hoàn thành' && co(0.3)
          ? JSON.stringify([{ at: luc(cong_ngay(tao, 3)), u: chon(TN), hd: 'xn' }])
          : '',
      SoLanTraLai: co(0.1) ? String(so(1, 2)) : '',
    };
  };
  const cv: Dong[] = [];
  const so_cv = Math.round(so_kh * 7.1);
  for (let i = 0; i < so_cv; i++) {
    const du_an = co(0.25) ? chon(da) : undefined;
    const d = cv_dong(ma('CV', i + 1, 6), du_an);
    // việc sau trong cùng dự án chờ việc trước
    const truoc = du_an ? [...cv].reverse().find((x) => x.MaDA === du_an.MaDA) : undefined;
    if (truoc && co(0.6)) d.ChoViec = truoc.MaCV!;
    cv.push(d);
  }
  dat('CongViec', cv);
  // sheet lưu trữ: việc cũ đã hoàn thành (Archive.js), mã tiếp nối sau sheet chính
  const cv_lt: Dong[] = [];
  for (let i = 0; i < Math.round(so_kh * 0.2); i++) {
    const d = cv_dong(ma('CV', so_cv + i + 1, 6));
    d.TrangThai = 'Hoàn thành';
    d.TienDo = '100';
    d.NgayHoanThanh = cong_ngay(d.NgayTao!, 5);
    cv_lt.push(d);
  }
  dat('CongViec_LT', cv_lt);

  const mda: Dong[] = [];
  for (const loai of DM.LoaiDuAn!) {
    const so_buoc = so(5, 8);
    for (let b = 1; b <= so_buoc; b++) {
      mda.push({
        ...dong_rong('CH_MauDuAn'),
        ID: ma('MDA', mda.length + 1, 4),
        LoaiDA: loai,
        ThuTu: String(b),
        TenViec: VIEC_MAU[(b - 1) % VIEC_MAU.length]!,
        DanhMuc: chon(DM.DanhMucCV!),
        BatDauSau: String(b - 1),
        SoNgay: String(so(1, 5)),
        SauBuoc: b > 2 ? String(b - 1) : '',
        CongDoanKPI: chon(['', '1', '2', '3']),
        GiaoCho: chon(nhan('GIAO_CHO')),
        LoaiBC: co(0.3) ? chon(DM.LoaiBaoCao!) : '',
        Checklist: '- Kiểm tra giấy tờ\n- Ký nháy\n- Lưu hồ sơ',
        KichHoat: chon(['', 'Có']),
      });
    }
  }
  dat('CH_MauDuAn', mda);

  // ── Bộ đếm seq_*: một số bảng đã cấp mã vượt quá dòng hiện có (dòng đã xóa) ────────
  const seq = new Map<string, number>();
  for (const b of BANG) {
    const ds = [...(sheet.get(b.sheet) ?? []), ...(b.sheet === 'CongViec' ? cv_lt : [])];
    seq.set(b.sheet, ds.length + (co(0.3) ? so(1, 5) : 0));
  }

  const o_so_hoa: BoDuLieuGia['o_so_hoa'] = [];
  if (tc.loi) gay_loi(sheet, o_so_hoa);

  const cot_so = new Map<string, Set<string>>();
  for (const b of BANG) {
    const s = new Set<string>();
    for (const [nguon, , , qt] of b.cot) {
      if (/^(tien|so|phan_tram)$/.test(qt.replace(/!$/, ''))) s.add(nguon);
    }
    cot_so.set(b.sheet, s);
  }
  cot_so.set('CongViec_LT', cot_so.get('CongViec')!);
  return { sheet, seq, cot_so, o_so_hoa };
}

/** Lỗi có chủ đích, mỗi loại một dòng, để test kiểm tra migration_issue và verify FAIL. */
function gay_loi(sheet: Map<string, Dong[]>, o_so_hoa: BoDuLieuGia['o_so_hoa']): void {
  const lay = (ten: string) => sheet.get(ten)!;
  // 1. Quan hệ bắt buộc mồ côi → bỏ dòng (lỗi)
  lay('KH_LienHe')[0]!.MaKH = 'KH9999';
  lay('ChiTietDon')[0]!.MaDon = 'DH999999';
  // 2. Quan hệ tùy chọn mồ côi → null (cảnh báo)
  lay('CoHoi')[0]!.MaKH = 'KH9998';
  // 3. Trùng mã → bỏ dòng sau (lỗi)
  const lh = lay('LienHe');
  lh.push({ ...lh[0]!, HoTen: 'Trùng mã' });
  // 4. Ngày sai, enum lạ (cảnh báo)
  lay('CoHoi')[1]!.NgayTao = '31/02/2025';
  lay('DonHang')[0]!.TrangThai = 'Đang chờ';
  // 5. Sheets biến MST thành số: mất số 0 đầu (cảnh báo, đệm lại)
  const kh = lay('KhachHang').find((k) => /^0\d{9}$/.test(k.MST ?? ''))!;
  kh.MST = kh.MST!.slice(1);
  o_so_hoa.push({ sheet: 'KhachHang', code: kh.MaKH!, cot: 'MST' });
  // 6. Salt bị Sheets đổi sang dạng số mũ (lỗi, phải đặt lại mật khẩu)
  lay('NguoiDung')[5]!.Salt = '1.23456789012346E+15';
  // 7. JSON hỏng
  lay('BaoGia')[0]!.ChiTiet = '[{"MaDV":';
}

/** Lệnh `fake --out <dir> --khach 200 --seed 42 [--dinh-dang xlsx|csv] [--loi]`. */
export async function lenh_fake(tc: TuyChonFake & { ra: string; dinh_dang: 'xlsx' | 'csv' }) {
  const bo = sinh_du_lieu_gia(tc);
  tao_thu_muc(tc.ra);
  const manifest: Manifest = {
    phien_ban: 1,
    buoc: 'fake',
    nguon: 'fake',
    tao_luc: new Date().toISOString(),
    sheet: {},
    ghi_chu: [`khach=${tc.khach}`, `seed=${tc.seed}`, ...(tc.loi ? ['co_loi'] : [])],
  };
  const tieu_de = (ten: string) => TIEU_DE_SHEET[ten === 'CongViec_LT' ? 'CongViec' : ten]!;
  const seq_dong = [...bo.seq].map(([k, v]) => ({ khoa: `seq_${k}`, gia_tri: String(v) }));
  if (tc.dinh_dang === 'xlsx') {
    const file = path.join(tc.ra, 'dnl-fake.xlsx');
    await ghi_xlsx(file, bo, tieu_de);
    ghi_csv(path.join(tc.ra, 'seq.csv'), ['khoa', 'gia_tri'], seq_dong);
  } else {
    for (const [ten, ds] of bo.sheet) {
      const sha = ghi_csv(path.join(tc.ra, `${ten}.csv`), tieu_de(ten), ds);
      manifest.sheet[ten] = { so_dong: ds.length, sha256: sha };
    }
    ghi_csv(path.join(tc.ra, 'seq.csv'), ['khoa', 'gia_tri'], seq_dong);
  }
  for (const [ten, ds] of bo.sheet) {
    manifest.sheet[ten] ??= { so_dong: ds.length, sha256: '' };
  }
  ghi_manifest(tc.ra, manifest);
  return bo;
}
