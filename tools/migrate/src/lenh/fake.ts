import {
  cks_den_ngay,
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
import { sinh_ban_giao } from './fake-ban-giao.js';
import { ma_de_xuat, sinh_de_xuat, SO_DE_XUAT } from './fake-de-xuat.js';
import { SHEET_LUU_TRU, SHEET_THAM_CHIEU, TIEU_DE_SHEET, sheet_goc } from '../legacy/sheets.js';
import { hash_pbkdf2_cu, hash_sha256_cu } from '../mat-khau.js';
import { BANG } from '../mapping/spec.js';
import { trang_thai_tu_so } from './cong-no.js';
import { sinh_zalo } from './fake-zalo.js';
import { sinh_zns } from './fake-zns.js';
import { sinh_doi_tac } from './fake-doi-tac.js';
import { sinh_ho_so } from './fake-ho-so.js';
import { gay_loi_viec_dinh_ky, sinh_viec_dinh_ky } from './fake-viec-dinh-ky.js';
import { ghi_xlsx } from '../xlsx.js';

/**
 * Bộ dữ liệu giả theo đúng tiêu đề 39 sheet đã chuyển (`docs/input/headers.csv`), dùng khi chưa có
 * export ẩn danh. Tỉ lệ số dòng giữa các bảng theo số dòng thật (schema-legacy.md, 151 khách).
 * Tất định theo `seed`. Không chứa dữ liệu thật.
 */

export const MAT_KHAU_GIA = 'matkhau-gia-123';
/** Giá trị đứng chỗ bí mật trong cài đặt; test tìm các chuỗi này để chắc ETL không chép. */
export const BI_MAT_GIA = { web: 'bi-mat-gia-khoa-web-7f3a', zalo: 'bi-mat-gia-zalo-app-91c2' };

export interface TuyChonFake {
  khach: number;
  seed: number;
  /** Thêm dữ liệu lỗi có chủ đích để kiểm tra migration_issue. */
  loi?: boolean;
  /** Số kỳ tháng của công nợ và hóa đơn tháng (mặc định 24). */
  thang?: number;
}

export interface BoDuLieuGia {
  sheet: Map<string, Dong[]>;
  seq: Map<string, number>;
  /** Ô số (sheet → cột) để ghi xlsx thành ô số như Sheets. */
  cot_so: Map<string, Set<string>>;
  /** Ô cố ý ghi dạng số trong cột chuỗi (giả lập Sheets làm mất số 0), chỉ khi `loi`. */
  o_so_hoa: Array<{ sheet: string; code: string; cot: string }>;
  /** Sheet chỉ đọc vài cột mã (`SHEET_THAM_CHIEU`), ghi ra cùng các sheet khác. */
  tham_chieu: Map<string, Dong[]>;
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
    // Bí mật và công tắc job như sheet thật (giá trị bịa): ETL phải loại và tắt.
    `WebKhoa=${BI_MAT_GIA.web}`,
    `ZaloApp_ID=${BI_MAT_GIA.zalo}`,
    'NhacNo_CauHinh={"bat":true,"moc":[5,10],"hanDon":20}',
    'RuiRoNo_CauHinh={"bat":"Có","m1":4,"taoViec":true}',
    'KhaoSat_CauHinh={"bat":"Có","hanNgay":21}',
    'KPIKT_CauHinh={"donGiaKH":200000,"tyLeA":100,"apBat":"Có"}',
    'KPIKT_MucThuong={"ND007":[{"tu":"2026-01","muc":3500000,"boi":"ND001","luc":"2026-01-02 08:00:00"}]}',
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
      // Q7: có khách ghi 0 (miễn phụ thu) – hệ cũ coi như chưa nhập.
      PhuThuXNK: co(0.25) ? String(chon([0, 10, 20, 30])) : '',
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
      LoaiTin: co(0.3) ? 'duyetBC, thanhToan' : '',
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
    // Thẻ chống trùng của form website (`Web.js`), không lấy thêm số ngẫu nhiên để dữ liệu khác không đổi.
    if (i % 17 === 0) {
      const d = ch[i]!;
      d.NguonKhach = 'Website';
      d.GhiChu = ['Nguồn: Form liên hệ', d.GhiChu, `[WEB:fake-${i + 1}]`]
        .filter(Boolean)
        .join('\n');
    }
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
      // 'Thay thế' chỉ có ở hệ mới (S55, bản cũ khi có phiên bản mới): sheet cũ không có, và thêm nhãn làm lệch dãy ngẫu nhiên.
      TrangThai: chon(nhan('TT_BG').filter((x) => x !== 'Thay thế')),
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

  // ── Phí định kỳ, công nợ, đối chiếu, nhắc nợ, rủi ro (S7-CN, ADR-007) ──────────────
  const so_thang = tc.thang ?? 24;
  /** `so_thang` kỳ tháng liên tiếp, kỳ cuối là 2026-11 (như khoảng ngày của bộ giả). */
  const KY: string[] = [];
  for (let y = 2026, m = 11, i = 0; i < so_thang; i++) {
    KY.unshift(`${y}-${p2(m)}`);
    if (--m === 0) {
      m = 12;
      y--;
    }
  }
  const ky_dau = KY[0]!;
  const ky_cuoi = KY[KY.length - 1]!;
  const ngay_vn = (ng: string) => `${ng.slice(8, 10)}/${ng.slice(5, 7)}/${ng.slice(0, 4)}`;
  const file_drive = () => `https://drive.google.com/file/d/${f.string.alphanumeric(28)}`;

  // Dịch vụ tính phí theo bậc thang, thu theo tháng; dịch vụ cuối cố ý thu theo năm (Q5: verify cảnh báo).
  const BAC_THANG = MA_DV.slice(0, 4);
  for (const d of dv) {
    if (d.MaKH || d.LinhVuc || !BAC_THANG.includes(d.MaDV!)) continue;
    d.CachTinhPhi = 'Bậc thang';
    d.ChuKyThu = d.MaDV === BAC_THANG[3] ? 'Năm' : 'Tháng';
  }

  // CH_BacThang: khung chung, khung theo lĩnh vực, khung riêng khách; có dòng 0–0 và bậc vượt mức.
  const bt: Dong[] = [];
  const them_bt = (o: Partial<Dong>) =>
    bt.push({ ...dong_rong('CH_BacThang'), ID: ma('BT', bt.length + 1, 4), ...o } as Dong);
  const them_khung = (ma_dv: string, kh: string, linh_vuc: string) => {
    const goc = GIA_DV.get(ma_dv)!;
    const chung = { MaDV: ma_dv, MaKH: kh, LinhVuc: linh_vuc };
    const lam_tron = (n: number) => String(Math.round(n / 1000) * 1000);
    // Dòng `0–0`: mức phí khi tháng không có hóa đơn (`priceTier_` bước 3).
    them_bt({ ...chung, TuSoHD: '0', DenSoHD: '0', MucPhi: lam_tron(goc * 0.5) });
    them_bt({ ...chung, TuSoHD: '1', DenSoHD: '20', MucPhi: String(goc) });
    them_bt({ ...chung, TuSoHD: '21', DenSoHD: '50', MucPhi: lam_tron(goc * 2) });
    // `DenSoHD` trống = "trở lên", kèm bậc vượt mức (`MoiThemHD` hóa đơn thêm `PhiThem`).
    them_bt({
      ...chung,
      TuSoHD: '51',
      DenSoHD: '',
      MucPhi: lam_tron(goc * 3),
      MoiThemHD: '10',
      PhiThem: lam_tron(goc * 0.2),
    });
  };
  them_khung(BAC_THANG[0]!, '', '');
  them_khung(BAC_THANG[1]!, '', 'Thương mại - Có XNK');
  them_khung(BAC_THANG[2]!, MA_KH[0]!, '');
  them_khung(BAC_THANG[3]!, '', '');
  for (const mk of MA_KH.slice(1, 9)) them_khung(chon(BAC_THANG), mk, '');
  // Khung có lỗ hổng bậc 11–20 (Q2: verify cảnh báo `bac_thang_lo_hong`).
  them_bt({ MaDV: MA_DV[4]!, TuSoHD: '1', DenSoHD: '10', MucPhi: String(GIA_DV.get(MA_DV[4]!)!) });
  them_bt({
    MaDV: MA_DV[4]!,
    TuSoHD: '21',
    DenSoHD: '30',
    MucPhi: String(GIA_DV.get(MA_DV[4]!)! * 2),
  });
  // Khung chỉ có một dòng `0–0`: là bậc duy nhất, không phải bậc "không có hóa đơn".
  them_bt({ MaDV: MA_DV[5]!, TuSoHD: '0', DenSoHD: '0', MucPhi: String(GIA_DV.get(MA_DV[5]!)!) });
  dat('CH_BacThang', bt);

  // HoaDonThang: đủ `so_thang` kỳ cho khách dùng dịch vụ bậc thang; thiếu vài kỳ (chờ số liệu).
  const hdt: Dong[] = [];
  const KH_HDT = MA_KH.slice(0, Math.max(1, Math.round((so_kh * 0.3) / so_thang)));
  for (const mk of KH_HDT) {
    for (const ky of KY) {
      if (co(0.08)) continue; // kỳ chưa có số liệu
      const khong_ps = co(0.1);
      hdt.push({
        ...dong_rong('HoaDonThang'),
        ID: ma('HD', hdt.length + 1, 6),
        MaKH: mk,
        Ky: ky,
        SoHD_DauVao: khong_ps ? '0' : String(so(0, 60)),
        SoHD_DauRa: khong_ps ? '0' : String(so(0, 40)),
        TongTien_DauVao: khong_ps ? '0' : String(tien(0, 500_000_000)),
        TongTien_DauRa: khong_ps ? '0' : String(tien(0, 500_000_000)),
        ThueGTGT_DauVao: khong_ps ? '0' : String(tien(0, 40_000_000)),
        ThueGTGT_DauRa: khong_ps ? '0' : String(tien(0, 40_000_000)),
        // `Db.js:NUM_BLANK`: trống ≠ 0 (trống = theo hồ sơ khách, 0 = đã kiểm, không có tờ khai).
        ToKhaiXNK: chon(['', '0', String(so(1, 8))]),
        GhiChu: khong_ps ? 'Không phát sinh' : co(0.2) ? cau() : '',
      });
    }
  }
  dat('HoaDonThang', hdt);
  // Khách có HoaDonThang phải dùng ít nhất một dịch vụ bậc thang (đầu vào bộ golden B).
  for (const mk of KH_HDT) {
    if (kdv.some((x) => x.MaKH === mk && BAC_THANG.includes(x.MaDV!))) continue;
    kdv.push({
      ...dong_rong('KH_DichVu'),
      ID: ma('DVK', kdv.length + 1, 5),
      MaKH: mk,
      MaDV: BAC_THANG[0]!,
      TuNgay: `${ky_dau}-01`,
      TrangThai: 'Đang dùng',
      KyThuPhi: 'Tháng',
    });
  }

  // CongNo: phí định kỳ `[DVK…]`, nợ cũ `[NOCU]`, nhập tay; kỳ tháng, quý và năm.
  const kdv_cua_kh = new Map<string, Dong[]>();
  for (const d of kdv) {
    const g = kdv_cua_kh.get(d.MaKH!) ?? [];
    g.push(d);
    kdv_cua_kh.set(d.MaKH!, g);
  }
  const VAT_TY_LE: Record<string, number> = {
    '0%': 0,
    '5%': 0.05,
    '8%': 0.08,
    '10%': 0.1,
    KCT: 0,
    KKKNT: 0,
  };
  const cn: Dong[] = [];
  const cn_dong = (o: Partial<Dong>): Dong => ({
    ...dong_rong('CongNo'),
    MaCN: ma('CN', cn.length + 1, 6),
    DaThu: '0',
    GiamTru: '0',
    ...o,
  });
  /** Tiền một dòng công nợ (`Billing.js`): SoTien = ĐơnGiá × SL + PhụThu − GiảmGiá. */
  const tien_cn = (
    d: Dong,
    don_gia: number,
    sl: number,
    phu_thu: number,
    giam_gia: number,
    vat: string,
  ) => {
    const so_tien = Math.max(0, don_gia * sl + phu_thu - giam_gia);
    d.SoLuongHD = sl === 1 ? '' : String(sl);
    d.DonGia = String(don_gia);
    d.PhuThu = phu_thu ? String(phu_thu) : '';
    d.GiamGia = giam_gia ? String(giam_gia) : '';
    d.SoTien = String(so_tien);
    d.ThueVAT = vat;
    d.TienVAT = String(Math.round((so_tien * VAT_TY_LE[vat]!) / 1000) * 1000);
    d.TongTien = String(so_tien + Number(d.TienVAT));
  };
  for (const mk of MA_KH) {
    const dsv = (kdv_cua_kh.get(mk) ?? []).filter((x) => x.TrangThai !== 'Kết thúc');
    const n_ky = so(1, 4);
    for (let k = 0; k < n_ky; k++) {
      const ky = KY[KY.length - 1 - k] ?? ky_cuoi;
      if (!dsv.length) {
        // Khách không đăng ký dịch vụ nào: khoản nhập tay từng vụ.
        const d = cn_dong({
          MaKH: mk,
          Ky: ky,
          HanTT: cong_ngay(`${ky}-01`, so(40, 55)),
          DienGiai: `Phí dịch vụ từng vụ kỳ ${ky}`,
        });
        tien_cn(d, tien(500_000, 6_000_000), 1, 0, 0, chon(['8%', 'KCT']));
        cn.push(d);
        continue;
      }
      for (const s of dsv.slice(0, 3)) {
        const bac = BAC_THANG.includes(s.MaDV!);
        const d = cn_dong({
          MaKH: mk,
          Ky: ky,
          MaDV: s.MaDV!,
          HanTT: cong_ngay(`${ky}-01`, so(40, 55)),
          DienGiai: `[${s.ID}] Phí ${ten_dv.get(s.MaDV!) ?? 'dịch vụ'} kỳ ${ky}`,
        });
        // Khách đầu của HoaDonThang luôn có một kỳ chờ số liệu (bộ golden B cần ca này).
        if (bac && (co(0.2) || (k === 0 && mk === KH_HDT[0]))) {
          // Chưa có HoaDonThang của kỳ → hệ cũ lập dòng 0 đồng, chờ số liệu.
          tien_cn(d, 0, 1, 0, 0, 'KCT');
          d.TrangThai = 'Chờ số liệu';
        } else {
          const don_gia = Number(s.MucPhiRieng || GIA_DV.get(s.MaDV!) || 1_000_000);
          tien_cn(
            d,
            don_gia,
            bac ? so(1, 3) : 1,
            co(0.15) ? tien(100_000, 500_000) : 0,
            co(0.1) ? tien(50_000, 200_000) : 0,
            chon(['8%', '10%', 'KCT']),
          );
        }
        if (co(0.05) && Number(d.TongTien) > 0) {
          const loai = chon(nhan('LOAI_GIAM_TRU'));
          d.GiamTru = String(Math.min(Number(d.TongTien), tien(100_000, 1_000_000)));
          d.LyDoGiamTru = `${loai}: ${cau()} (${ho_ten()}, ${ngay_vn(d.HanTT!)})`;
        }
        cn.push(d);
      }
    }
    if (co(0.18)) {
      // Nợ cũ chốt khi bắt đầu dùng app: có số đã thu nhưng không có phiếu thu.
      const d = cn_dong({
        MaKH: mk,
        Ky: ky_dau,
        HanTT: cong_ngay(`${ky_dau}-01`, 45),
        DienGiai: '[NOCU] Nợ còn lại trước khi dùng app',
      });
      tien_cn(d, tien(1_000_000, 20_000_000), 1, 0, 0, 'KCT');
      if (co(0.5)) d.DaThu = String(Math.round(Number(d.TongTien) / 2000) * 1000);
      cn.push(d);
    }
    if (co(0.15)) {
      // Kỳ quý: nhãn "· Thu theo Quý n/YYYY" của hệ cũ (`Billing.js:QUY_TAG`).
      const y = Number(ky_cuoi.slice(0, 4));
      const q = so(1, 4);
      const d = cn_dong({
        MaKH: mk,
        Ky: `${y}-Q${q}`,
        MaDV: chon(MA_DV),
        HanTT: `${y}-${p2(q * 3)}-25`,
        DienGiai: `Phí dịch vụ quý ${q} · Thu theo Quý ${q}/${y}`,
      });
      tien_cn(d, tien(1_000_000, 9_000_000), 1, 0, 0, '8%');
      cn.push(d);
    }
    if (co(0.06)) {
      const y = Number(ky_dau.slice(0, 4));
      const d = cn_dong({
        MaKH: mk,
        Ky: String(y),
        HanTT: `${y}-12-31`,
        DienGiai: 'Phí dịch vụ trọn năm',
      });
      tien_cn(d, tien(5_000_000, 30_000_000), 1, 0, 0, '10%');
      cn.push(d);
    }
  }
  for (const d of cn) {
    // Gia hạn hạn thanh toán và hóa đơn đã xuất.
    if (Number(d.TongTien) > 0 && co(0.07)) {
      d.HanGiaHan = cong_ngay(d.HanTT!, so(15, 45));
      d.GiaHanLan = '1';
    }
    if (Number(d.TongTien) > 0 && co(0.3)) {
      d.SoHDXuat = `C26T${f.string.numeric(5)}`;
      d.NgayHDXuat = d.HanTT!;
      d.FileHDXuat = co(0.5) ? file_drive() : '';
    }
    d.ConLai = String(Number(d.TongTien) - Number(d.DaThu) - Number(d.GiamTru));
  }
  dat('CongNo', cn);
  const no_theo_kh = new Map<string, Dong[]>();
  for (const d of cn) {
    if (d.TrangThai === 'Chờ số liệu') continue;
    const g = no_theo_kh.get(d.MaKH!) ?? [];
    g.push(d);
    no_theo_kh.set(d.MaKH!, g);
  }

  // CongNo_LT: kỳ cũ đã thu đủ, đã chuyển sang sheet lưu trữ (`Archive.js`).
  const cn_lt: Dong[] = [];
  for (let i = 0; i < Math.max(2, Math.round(so_kh * 0.1)); i++) {
    const d: Dong = {
      ...dong_rong('CongNo'),
      MaCN: ma('CN', cn.length + cn_lt.length + 1, 6),
      MaKH: MA_KH[i % so_kh]!,
      Ky: ky_dau,
      HanTT: cong_ngay(`${ky_dau}-01`, 45),
      DienGiai: 'Phí dịch vụ kỳ đã lưu trữ',
      GiamTru: '0',
    };
    tien_cn(d, tien(500_000, 5_000_000), 1, 0, 0, '8%');
    d.DaThu = d.TongTien!;
    d.ConLai = '0';
    d.TrangThai = 'Đã thu';
    cn_lt.push(d);
  }
  dat('CongNo_LT', cn_lt);

  // DoiChieuCN: đủ trạng thái từ nháp tới đã xử lý.
  const dc: Dong[] = [];
  const TT_DC = nhan('TT_DC');
  for (let i = 0; i < Math.max(2, Math.round(so_kh * 0.09)); i++) {
    const tu = `${KY[Math.max(0, KY.length - 4)]!}-01`;
    const den = cong_ngay(tu, 89);
    const dau = tien(0, 20_000_000);
    const ps = tien(1_000_000, 30_000_000);
    const thu = Math.min(dau + ps, tien(0, 25_000_000));
    const tt_dc = TT_DC[i % TT_DC.length]!;
    const da_tra_loi = ['Khách đồng ý', 'Có chênh lệch', 'Đã xử lý'].includes(tt_dc);
    dc.push({
      ...dong_rong('DoiChieuCN'),
      MaDC: ma('DC', i + 1, 6),
      MaKH: MA_KH[(i * 7) % so_kh]!,
      TuNgay: tu,
      DenNgay: den,
      DauKy: String(dau),
      PhatSinh: String(ps),
      DaThu: String(thu),
      CuoiKy: String(dau + ps - thu),
      ChiTiet: JSON.stringify([{ ky: KY[KY.length - 2] ?? ky_cuoi, tong: ps, thu }]),
      NgayLap: luc(den),
      NguoiLap: ai(),
      TrangThai: tt_dc,
      NgayGui: tt_dc === 'Nháp' ? '' : luc(cong_ngay(den, 2)),
      Kenh: tt_dc === 'Nháp' ? '' : chon(nhan('KENH_DC')),
      // Q12: token cũ không chuyển (ẩn danh xóa, ETL bỏ cột).
      Token: f.string.alphanumeric(32),
      KH_Luc: da_tra_loi ? luc(cong_ngay(den, 4)) : '',
      KH_Ten: da_tra_loi ? ho_ten() : '',
      KH_SoTien:
        tt_dc === 'Có chênh lệch'
          ? String(Math.max(0, dau + ps - thu - tien(100_000, 2_000_000)))
          : '',
      KH_YKien: da_tra_loi ? cau() : '',
      KH_File: da_tra_loi && co(0.3) ? file_drive() : '',
      XuLy: tt_dc === 'Đã xử lý' ? cau() : '',
      NhacLan: String(so(0, 3)),
    });
  }
  dat('DoiChieuCN', dc);

  // Khảo sát hài lòng (K28). Không gọi faker để các sheet sau giữ nguyên số.
  const ks: Dong[] = [];
  for (let i = 0; i < Math.min(16, so_kh); i++) {
    const ngay_gui = `${ky_cuoi}-${p2(1 + i)}`;
    const tt = nhan('TT_KS')[i % 5]!;
    const tra_loi = ['Đã trả lời', 'Cần xử lý', 'Đã xử lý'].includes(tt);
    const diem = tt === 'Đã trả lời' ? 4 + (i % 2) : 2;
    ks.push({
      ...dong_rong('KhaoSat'),
      MaKS: ma('KS', i + 1, 6),
      MaKH: MA_KH[(i * 3) % so_kh]!,
      Loai: 'Định kỳ',
      Nguon: ky_cuoi,
      NgayGui: `${ngay_gui} 08:00:00`,
      Kenh: nhan('KENH_KS')[i % 3]!,
      Token: `${'k'.repeat(20)}${i}|${cong_ngay(ngay_gui, 30)}`,
      TrangThai: tt,
      Diem: tra_loi ? String(diem) : '',
      NPS: tra_loi ? String(diem * 2 - (i % 2)) : '',
      TieuChi: tra_loi ? JSON.stringify({ 'Đúng hạn': diem }) : '',
      YKien: tra_loi ? 'Ý kiến thử' : '',
      LucTraLoi: tra_loi ? `${ngay_gui} 17:00:00` : '',
      NguoiTraLoi: tra_loi ? `Người Thử ${i}` : '',
      NV: NHAN_VIEN[i % NHAN_VIEN.length]!,
      XuLy: tt === 'Đã xử lý' ? 'Đã gọi lại khách' : '',
      NguoiXuLy: tt === 'Đã xử lý' ? NHAN_VIEN[0]! : '',
      NgayXuLy: tt === 'Đã xử lý' ? `${ngay_gui} 18:00:00` : '',
      NguoiGui: i % 2 === 0 ? 'HỆ THỐNG' : NHAN_VIEN[i % NHAN_VIEN.length]!,
    });
  }
  dat('KhaoSat', ks);

  // NhacNo: nhãn đúng `Config.js:E` và cả dạng có hậu tố (`ma_loai_nhac_no` khớp theo tiền tố).
  const nn: Dong[] = [];
  const LOAI_NN = [
    ...nhan('LOAI_NHAC_NO'),
    'Rủi ro nợ: lên mức 2',
    'Thông báo nợ lần 1 (quá hạn 30 ngày)',
    'TB tạm ngừng dịch vụ từ 01/12',
  ];
  for (let i = 0; i < Math.max(LOAI_NN.length, Math.round(so_kh * 0.08)); i++) {
    const ng = ngay('2025-06-01');
    nn.push({
      ...dong_rong('NhacNo'),
      ID: ma('NN', i + 1, 7),
      MaKH: MA_KH[(i * 11) % so_kh]!,
      NgayGio: luc(ng),
      Loai: LOAI_NN[i % LOAI_NN.length]!,
      Moc: chon(['', '7', '15', '30', '60']),
      SoTien: String(tien(500_000, 30_000_000)),
      Kenh: chon(nhan('KENH_NHAC')),
      NguoiThucHien: ai(),
      KetQua: co(0.6) ? cau() : '',
      GhiChu: co(0.3) ? cau() : '',
      HenTra: co(0.3) ? cong_ngay(ng, so(5, 30)) : '',
    });
  }
  dat('NhacNo', nn);

  // GiaHanTT: đề nghị gia hạn gắn với các khoản còn nợ thật của chính khách đó.
  const gh: Dong[] = [];
  const no_tat_ca = cn.filter((c) => Number(c.ConLai) > 0);
  const TT_GH_GIA = ['Chờ duyệt', 'Đã duyệt', 'Từ chối'];
  for (let i = 0; no_tat_ca.length && i < Math.max(3, Math.round(so_kh * 0.015)); i++) {
    const dau_ds = no_tat_ca[(i * 17) % no_tat_ca.length]!;
    const mk = dau_ds.MaKH!;
    const ds_no = no_tat_ca.filter((c) => c.MaKH === mk).slice(0, 2);
    const tong = ds_no.reduce((s, c) => s + Number(c.ConLai), 0);
    const tt_gh = TT_GH_GIA[i % TT_GH_GIA.length]!;
    const ng = ngay('2026-01-01');
    gh.push({
      ...dong_rong('GiaHanTT'),
      MaGH: ma('GH', gh.length + 1, 5),
      MaKH: mk,
      DsCN: ds_no.map((c) => c.MaCN!).join(', '),
      SoTien: String(tong),
      HanCu: dau_ds.HanTT!,
      HanMoi: cong_ngay(dau_ds.HanTT!, so(15, 60)),
      ThoaThuan: cau(),
      FileDinhKem: co(0.3) ? file_drive() : '',
      Lan: String(so(1, 2)),
      CapDuyet: tong > 20_000_000 ? 'Giám đốc' : 'Trưởng nhóm',
      NguoiDeNghi: ai(),
      NgayDeNghi: luc(ng),
      NguoiDuyet: chon(TN),
      TrangThai: tt_gh,
      NguoiQD: tt_gh === 'Chờ duyệt' ? '' : chon(TN),
      NgayQD: tt_gh === 'Chờ duyệt' ? '' : luc(cong_ngay(ng, 2)),
      YKien: tt_gh === 'Từ chối' ? cau() : '',
    });
  }
  dat('GiaHanTT', gh);

  // RuiRoNo: nhiều nhất một hồ sơ đang mở cho mỗi khách (`rr_case_`).
  const rr: Dong[] = [];
  const TT_RR = nhan('TT_RR');
  for (let i = 0; i < Math.min(so_kh, Math.max(TT_RR.length, Math.round(so_kh * 0.3))); i++) {
    const tt_rr = TT_RR[i % TT_RR.length]!;
    const vao = ngay('2025-01-01');
    const len = cong_ngay(vao, so(10, 120));
    rr.push({
      ...dong_rong('RuiRoNo'),
      MaRR: ma('RR', i + 1, 5),
      MaKH: MA_KH[i]!,
      Muc: String(so(1, 3)),
      NgayVao: luc(vao),
      NgayLenMuc: luc(len),
      SoThang: String(so(1, 12)),
      TongNo: String(tien(1_000_000, 80_000_000)),
      BuocTiep: cau(),
      HanBuoc: cong_ngay(len, so(7, 30)),
      NguoiXuLy: ai(),
      TrangThai: tt_rr,
      NhatKy: JSON.stringify([{ at: luc(len), u: ai(), t: cau() }]),
      NgayDong: tt_rr === 'Đã giải quyết' ? luc(cong_ngay(len, so(5, 60))) : '',
    });
  }
  dat('RuiRoNo', rr);

  const tt: Dong[] = [];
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
    const mk_tt = thu ? (d?.MaKH ?? chon(MA_KH)) : '';
    // Phiếu thu công nợ: phân bổ vào đúng các khoản còn nợ của khách, không vượt `ConLai`.
    let phan_bo = '';
    if (thu && !d && mk_tt && co(0.5)) {
      const phan: string[] = [];
      let con = so_tien;
      for (const c of no_theo_kh.get(mk_tt) ?? []) {
        if (con <= 0 || phan.length >= 2) break;
        const a = Math.min(Number(c.ConLai), con);
        if (a <= 0) continue;
        c.DaThu = String(Number(c.DaThu) + a);
        c.ConLai = String(Number(c.TongTien) - Number(c.DaThu) - Number(c.GiamTru));
        phan.push(`${c.MaCN}:${a}`);
        con -= a;
      }
      phan_bo = phan.join(', ');
    }
    tt.push({
      ...dong_rong('ThanhToan'),
      MaTT: ma('PT', i + 1, 6),
      Loai: thu ? 'Thu' : 'Chi',
      MaKH: mk_tt,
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

  // `Billing.js:debtStatus_`: còn lại và trạng thái công nợ suy từ số đã thu, không random.
  for (const d of cn) {
    d.ConLai = String(Number(d.TongTien) - Number(d.DaThu) - Number(d.GiamTru));
    if (d.TrangThai === 'Chờ số liệu') continue;
    d.TrangThai =
      ENUM_NGHIEP_VU.TT_CN.nhan_cua_ma[
        trang_thai_tu_so(BigInt(d.TongTien!), BigInt(d.DaThu!), BigInt(d.GiamTru!))
      ]!;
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

  // ── ChuKySo, DichVuCoHan (S18): hạn trải quanh ngày chạy để có đủ hết hạn, sắp hết, còn hạn ──
  const ma_don = dh.map((d) => d.MaDon!);
  const so_cks = Math.round(so_kh * 1.2);
  const cks: Dong[] = [];
  for (let i = 0; i < so_cks; i++) {
    const goi = chon(nhan('GOI_CKS'));
    const tu = ngay('2022-06-01', '2026-12-01');
    const den = cks_den_ngay(tu, ENUM_NGHIEP_VU.GOI_CKS.ma_cua_nhan[goi]!)!;
    const loai = i % 9; // 0: đã thay thế bằng dòng kế, 1: ngừng, 2: trống trạng thái như dữ liệu cũ
    cks.push({
      ...dong_rong('ChuKySo'),
      ID: ma('CKS', i + 1, 5),
      MaKH: chon(MA_KH),
      NhaCungCap: chon(DM.NhaCungCap!),
      TenTrenCKS: ten_cty(),
      SoSerial: co(0.9) ? '5404' + f.string.numeric(12) : '',
      GoiNam: goi,
      TuNgay: tu,
      DenNgay: den,
      NguoiGiuToken: chon(['Khách giữ', 'Văn phòng DNL']),
      FileChungThu: co(0.3) ? file_drive() : '',
      GhiChu: co(0.2) ? cau() : '',
      MaDon: co(0.3) ? chon(ma_don) : '',
      TrangThaiLH: chon(nhan('TT_LH')),
      LanNhacCuoi: co(0.4) ? luc(ngay('2026-06-01')) : '',
      KenhNhacCuoi: co(0.4) ? chon(['Email', 'Zalo', 'Gọi điện']) : '',
      TrangThaiSD:
        loai === 0 ? 'Đã thay thế' : loai === 1 ? 'Ngừng sử dụng' : loai === 2 ? '' : 'Đang dùng',
      NgayNgung: loai <= 1 ? den : '',
      LyDoNgung: loai === 1 ? 'Khách không sử dụng nữa' : loai === 0 ? 'Cấp chứng thư mới' : '',
      ThayBang: loai === 0 && i + 1 < so_cks ? ma('CKS', i + 2, 5) : '',
      LichSu: co(0.3)
        ? JSON.stringify([
            { luc: tu, nguon: 'Gia hạn cùng chứng thư', tu, den, goi, nguoi: ho_ten() },
          ])
        : '',
    });
  }
  // Bản bị thay thế phải cùng khách với bản thay (hệ cũ tạo bản mới từ chính bản cũ).
  cks.forEach((c) => {
    if (c.ThayBang) c.MaKH = cks.find((x) => x.ID === c.ThayBang)!.MaKH!;
  });
  if (tc.loi && cks[3]) cks[3].LichSu = '[{hỏng';
  dat('ChuKySo', cks);
  const dvh: Dong[] = [];
  for (let i = 0; i < Math.round(so_kh * 0.7); i++) {
    const tu = ngay('2024-01-01', '2026-11-30');
    const dv = chon(MA_DV);
    dvh.push({
      ...dong_rong('DichVuCoHan'),
      ID: ma('DVH', i + 1, 5),
      MaKH: chon(MA_KH),
      MaDV: dv,
      TenDV: co(0.8) ? `Dịch vụ ${dv}` : 'Phần mềm kế toán MISA',
      NhaCungCap: co(0.5) ? chon(DM.NhaCungCap!) : '',
      SoSerial: co(0.4) ? f.string.alphanumeric({ length: 10, casing: 'upper' }) : '',
      TuNgay: tu,
      DenNgay: cong_ngay(tu, chon([180, 365, 730])),
      MaDon: co(0.3) ? chon(ma_don) : '',
      TrangThai: chon(nhan('TT_DVCH')),
      TrangThaiLH: chon(nhan('TT_LH')),
      LanNhacCuoi: co(0.3) ? luc(ngay('2026-06-01')) : '',
      KenhNhacCuoi: co(0.3) ? chon(['Email', 'Zalo']) : '',
      GhiChu: co(0.2) ? cau() : '',
    });
  }
  dat('DichVuCoHan', dvh);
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
  for (const [i_loai, loai] of DM.LoaiDuAn!.entries()) {
    // Số bước không vượt `VIEC_MAU`: hai bước cùng tên trong một loại dự án là dữ liệu vô lý và làm
    // locator theo tên việc gặp hai kết quả. Loại đầu tiên luôn đủ cả `VIEC_MAU` đúng thứ tự vì e2e
    // của web dựng dữ liệu bằng chính bộ giả này (`apps/web/e2e/ho-tro.ts` `LOAI_DU_AN`,
    // `luong-pilot.spec.ts` `BUOC`) – xem `docs/handover/S5.md`.
    const so_buoc = Math.max(so(5, VIEC_MAU.length), i_loai === 0 ? VIEC_MAU.length : 0);
    for (let b = 1; b <= so_buoc; b++) {
      mda.push({
        ...dong_rong('CH_MauDuAn'),
        ID: ma('MDA', mda.length + 1, 4),
        LoaiDA: loai,
        ThuTu: String(b),
        TenViec: VIEC_MAU[b - 1]!,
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

  // Trao đổi trên công việc và dự án (S37): Faker riêng nên các dãy ngẫu nhiên khác không đổi.
  sinh_trao_doi(tc.seed, sheet, [...NV, ...TN], dong_rong);

  // Việc định kỳ, báo cáo thuế (S7-M2): Faker riêng nên dãy ngẫu nhiên ở trên không đổi.
  sinh_viec_dinh_ky({
    seed: tc.seed,
    sheet,
    khach: so_kh,
    thang: tc.thang ?? 24,
    nv: NV,
    tn: TN,
    ql: QL,
  });
  // Zalo (S7-M3 lát d): Faker riêng, dãy ngẫu nhiên phía trên không đổi.
  sinh_zalo({ seed: tc.seed, sheet, nv: NV });
  // Chiến dịch ZNS (K35a): Faker riêng.
  sinh_zns({ seed: tc.seed, sheet, nv: NV });
  // Gói HĐĐT, cơ quan quản lý (K08): Faker riêng.
  sinh_ho_so({ seed: tc.seed, sheet, nv: NV });
  // Đối tác, người giới thiệu, hoa hồng (K18): Faker riêng.
  sinh_doi_tac({ seed: tc.seed, sheet, nv: NV });

  // Báo cáo công việc, mẫu bàn giao (K23): không dùng faker.
  sinh_ban_giao(
    sheet,
    sheet.get('NguoiDung')!.map((u) => u.MaND!),
  );

  // ── Bộ đếm seq_*: một số bảng đã cấp mã vượt quá dòng hiện có (dòng đã xóa) ────────
  const seq = new Map<string, number>();
  for (const b of BANG) {
    // Sheet Zalo sinh bằng Faker riêng; không rút số ở đây để dãy ngẫu nhiên phía sau không đổi.
    const faker_rieng = ['ZaloLog', 'TraoDoi', 'HoaDonDienTu', 'KH_CoQuan', 'DoiTac'];
    faker_rieng.push('ZNS_Mau', 'ZNS_ChienDich', 'ZNS_Gui');
    faker_rieng.push('NguoiGioiThieu', 'GioiThieuDT', 'HoaHong', 'BaoCaoNV', 'CH_MauBanGiao');
    faker_rieng.push(
      'CH_Luong3P',
      'CH_ThuLaoPL',
      'NV_CheDo',
      'L3P_CongThang',
      'KPI_Chot',
      'KPI_KT',
    );
    if (faker_rieng.includes(b.sheet)) continue;
    const lt = SHEET_LUU_TRU[b.sheet];
    const ds = [...(sheet.get(b.sheet) ?? []), ...(lt ? (sheet.get(lt) ?? []) : [])];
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
  for (const [chinh, lt] of Object.entries(SHEET_LUU_TRU)) cot_so.set(lt, cot_so.get(chinh)!);
  // Phiếu chi "Nhân viên" đầu tiên sinh từ đề xuất, tiếp theo là chi lương (không dùng faker để
  // dữ liệu các sheet khác không đổi).
  const chi_nv = tt
    .filter((t) => t.Loai === 'Chi' && t.DoiTuong === 'Nhân viên')
    .map((t) => t.MaTT!);
  sinh_de_xuat(
    sheet,
    sheet
      .get('NguoiDung')!
      .filter((u) => ['Nhân viên', 'Trưởng nhóm', 'Quản lý'].includes(u.VaiTro!))
      .map((u) => u.MaND!),
    chi_nv.slice(0, 3),
  );
  sinh_luong(
    sheet,
    NV,
    tt.filter((t) => chi_nv.slice(3, 5).includes(t.MaTT!)),
    dong_rong,
  );
  const tham_chieu = new Map<string, Dong[]>();

  return { sheet, seq, cot_so, o_so_hoa, tham_chieu };
}

/** Lương, thù lao, KPI (K26): không dùng faker, số bịa cố định. */
function sinh_luong(
  sheet: Map<string, Dong[]>,
  nv: readonly string[],
  phieu_chi: readonly Dong[],
  dong_rong: (ten: string) => Dong,
): void {
  const dat = (ten: string, ds: Partial<Dong>[]) =>
    sheet.set(
      ten,
      ds.map((d) => ({ ...dong_rong(ten), ...d }) as Dong),
    );
  const ten = (id: string) => sheet.get('NguoiDung')!.find((u) => u.MaND === id)!.HoTen!;
  dat('CH_Luong3P', [
    { ID: 'L3001', Loai: 'Tham số', Ma: 'ngay_cong_chuan', SoTien: '26', KichHoat: 'Có' },
    { ID: 'L3002', Loai: 'Bậc P2', Ma: 'B1', Ten: 'Bậc 1', SoTien: '1500000', DieuKien: '0' },
  ]);
  dat('CH_ThuLaoPL', [
    { ID: 'TL001', NhomHS: 'Thành lập mới', CachTinh: 'Cố định', CD1: '100000', KichHoat: 'Có' },
    { ID: 'TL002', NhomHS: 'Giấy phép', CachTinh: '% giá bán', PhanTramGiaBan: '10' },
  ]);
  dat(
    'NV_CheDo',
    nv.slice(0, 3).map((MaND, i) => ({
      ID: ma('CD', i + 1, 4),
      MaND,
      TuThang: '2026-01',
      CapBac: 'Chuyên viên',
      LuongCB: String(5_310_000 + i * 1_000_000),
      LuongHQ: '4270000',
      BHXH_PT: '10,5',
      CheDoLuong: i === 0 ? '3P' : 'Công đoạn',
      PhuCapRieng: i === 0 ? 'AN = 730000' : '',
    })),
  );
  dat('L3P_CongThang', [
    { ID: 'CC000001', Ky: '2026-09', MaND: nv[0]!, NgayCong: '24', DiTre: '1', SoLoi: '0' },
  ]);
  dat(
    'KPI_Chot',
    phieu_chi.map((p, i) => {
      const nguoi = nv[i]!;
      const net = Number(p.SoTien);
      const du_lieu = {
        ...(i === 0 ? { CheDoLuong: '3P', CheDo: { CachThue: 'Lũy tiến' } } : {}),
        Ky: '2026-09',
        MaND: nguoi,
        HoTen: ten(nguoi),
        tong: { gross: net, net, dot1: net, dot2: 0, quyTet: 0 },
        keys: [`DA0000${i + 1}:cd1`],
      };
      return {
        ID: ma('KP', i + 1, 6),
        Ky: '2026-09',
        MaND: nguoi,
        TrangThai: 'Đã chi đủ',
        DuLieu: JSON.stringify(du_lieu),
        DieuChinh: '[]',
        ThucLinh: String(net),
        Dot1: String(net),
        Dot2: '0',
        QuyTet: '0',
        NguoiChot: 'ND001',
        NgayChot: '2026-10-03 09:00:00',
        MaTT1: p.MaTT!,
      };
    }),
  );
  dat('KPI_KT', [
    {
      ID: 'KK000001',
      Ky: '2026-09',
      MaND: nv[2]!,
      DuLieu: JSON.stringify({
        ky: '2026-09',
        nv: nv[2],
        tenNV: ten(nv[2]!),
        diem: 92,
        xepLoai: 'B',
        thuLaoDong: [['Theo khách', '12 khách × 200.000', 2400000]],
        thuLao: 2400000,
      }),
      Diem: '92',
      XepLoai: 'B',
      ThuLao: '2400000',
      DieuChinh: '0',
      TrangThai: 'Đã chốt',
      NguoiChot: 'ND001',
      NgayChot: '2026-10-03 09:00:00',
    },
  ]);
}

function sinh_trao_doi(
  seed: number,
  sheet: Map<string, Dong[]>,
  nguoi: readonly string[],
  dong_rong: (ten: string) => Dong,
): void {
  const f = new Faker({ locale: [vi, en, base] });
  f.seed(seed + 37);
  const chon = <T>(ds: readonly T[]): T => f.helpers.arrayElement(ds as T[]);
  const luc = () =>
    `2026-0${f.number.int({ min: 1, max: 9 })}-1${f.number.int({ min: 0, max: 9 })} 09:30:00`;
  const chung = () => ({
    ThoiGian: luc(),
    MaND: chon(nguoi),
    NoiDung: f.lorem.sentence({ min: 3, max: 12 }),
    FileDinhKem:
      f.number.int({ min: 0, max: 9 }) === 0 ? `https://example.com/tep/${f.string.uuid()}` : '',
  });
  const ma_so = (tien_to: string, i: number, dem: number) =>
    `${tien_to}${String(i + 1).padStart(dem, '0')}`;

  const viec = sheet.get('CongViec')!;
  sheet.set(
    'TraoDoiNB',
    Array.from({ length: 30 }, (_, i) => {
      // Cứ 10 dòng có một dòng của đề xuất nội bộ: ETL chuyển sang trao đổi đề xuất.
      const la_dx = i % 10 === 9;
      return {
        ...dong_rong('TraoDoiNB'),
        ID: ma_so('TD', i, 7),
        Loai: la_dx ? 'DX' : 'CV',
        MaDT: la_dx ? ma_de_xuat(i % SO_DE_XUAT) : chon(viec).MaCV!,
        ...chung(),
        NhacTen: i % 4 === 0 ? chon(nguoi) : '',
      };
    }),
  );
  const du_an = sheet.get('DuAn')!;
  sheet.set(
    'DuAn_TraoDoi',
    Array.from({ length: 60 }, (_, i) => ({
      ...dong_rong('DuAn_TraoDoi'),
      ID: ma_so('DAT', i, 6),
      MaDA: chon(du_an).MaDA!,
      ...chung(),
    })),
  );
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
  // 8. Công nợ: lệch `TongTien = SoTien + TienVAT` (cảnh báo, giữ TongTien)
  const cn = lay('CongNo');
  const cn_lech = cn.find((c) => Number(c.TongTien) > 0)!;
  cn_lech.TienVAT = String(Number(cn_lech.TienVAT) + 123_000);
  // 9. `[DVK…]` không còn dịch vụ khách → nguồn "nhập tay" (cảnh báo `dvk_mo_coi`)
  cn.find((c) => (c.DienGiai ?? '').startsWith('[DVK'))!.DienGiai = '[DVK99999] Phí mồ côi';
  // 10. Dòng sửa tay: ConLai không khớp TongTien − DaThu − GiamTru (verify chỉ cảnh báo)
  const cn_con_lai = cn.find((c) => c !== cn_lech && Number(c.TongTien) > 0)!;
  cn_con_lai.ConLai = String(Number(cn_con_lai.ConLai) + 500_000);
  // 11. Kỳ sai dạng → bỏ dòng (lỗi)
  cn[cn.length - 1]!.Ky = 'thang 13/2026';
  // 12. HoaDonThang trùng (khách, kỳ) → giữ dòng đầu (lỗi)
  const hdt = lay('HoaDonThang');
  hdt.push({ ...hdt[0]!, ID: 'HD999999', GhiChu: 'Dòng trùng kỳ' });
  // 13. Hai hồ sơ rủi ro đang mở cùng khách → đóng hồ sơ cũ (cảnh báo)
  const rr = lay('RuiRoNo');
  const rr_mo = rr.find((x) => x.TrangThai !== 'Đã giải quyết')!;
  rr.push({ ...rr_mo, MaRR: 'RR999', NgayDong: '' });
  // 14. Gia hạn trỏ vào khoản công nợ không tồn tại → bỏ dòng con (lỗi)
  const gh = lay('GiaHanTT');
  if (gh[0]) gh[0].DsCN = `${gh[0].DsCN}, CN999999`;
  gay_loi_viec_dinh_ky(sheet);
}

/** Lệnh `fake --out <dir> --khach 200 --seed 42 [--thang 24] [--dinh-dang xlsx|csv] [--loi]`. */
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
  const tieu_de = (ten: string) => SHEET_THAM_CHIEU[ten] ?? TIEU_DE_SHEET[sheet_goc(ten)]!;
  const tat_ca = new Map([...bo.sheet, ...bo.tham_chieu]);
  const seq_dong = [...bo.seq].map(([k, v]) => ({ khoa: `seq_${k}`, gia_tri: String(v) }));
  if (tc.dinh_dang === 'xlsx') {
    const file = path.join(tc.ra, 'dnl-fake.xlsx');
    await ghi_xlsx(file, { ...bo, sheet: tat_ca }, tieu_de);
    ghi_csv(path.join(tc.ra, 'seq.csv'), ['khoa', 'gia_tri'], seq_dong);
  } else {
    for (const [ten, ds] of tat_ca) {
      const sha = ghi_csv(path.join(tc.ra, `${ten}.csv`), tieu_de(ten), ds);
      manifest.sheet[ten] = { so_dong: ds.length, sha256: sha };
    }
    ghi_csv(path.join(tc.ra, 'seq.csv'), ['khoa', 'gia_tri'], seq_dong);
  }
  for (const [ten, ds] of tat_ca) {
    manifest.sheet[ten] ??= { so_dong: ds.length, sha256: '' };
  }
  ghi_manifest(tc.ra, manifest);
  return bo;
}
