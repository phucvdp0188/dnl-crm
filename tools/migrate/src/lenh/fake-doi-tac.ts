import { ENUM_NGHIEP_VU } from '@dnl/domain';
import { Faker, base, en, vi } from '@faker-js/faker';
import type { Dong } from '../io.js';
import { TIEU_DE_SHEET } from '../legacy/sheets.js';

/**
 * Dữ liệu giả của `DoiTac`, `NguoiGioiThieu`, `GioiThieuDT`, `HoaHong` (K18). Faker **riêng** (seed + 9003)
 * để dãy ngẫu nhiên của `fake.ts` không đổi. Mã `DT001` và `GT0001`–`GT0044` khớp các ô mà `fake.ts`
 * đã trỏ tới.
 */
const ma = (tien_to: string, n: number, dem: number) => tien_to + String(n).padStart(dem, '0');
const dong_rong = (sheet: string): Dong =>
  Object.fromEntries((TIEU_DE_SHEET[sheet] ?? []).map((c) => [c, ''])) as Dong;
const nhan = (ten: 'TT_DT' | 'TT_HH' | 'TT_GTD' | 'HHGT_KIEU'): string[] =>
  Object.values(ENUM_NGHIEP_VU[ten].nhan_cua_ma);

export interface DauVaoDoiTac {
  seed: number;
  sheet: Map<string, Dong[]>;
  nv: readonly string[];
}

export function sinh_doi_tac(vao: DauVaoDoiTac): void {
  const { sheet } = vao;
  const f = new Faker({ locale: [vi, en, base] });
  f.seed(vao.seed + 9003);
  const chon = <T>(ds: readonly T[]): T => f.helpers.arrayElement(ds as T[]);
  const co = (p: number) => f.number.float({ min: 0, max: 1 }) < p;
  const so = (min: number, max: number) => f.number.int({ min, max });
  const ngay = () =>
    new Date(Date.UTC(2024, 0, 1) + so(0, 1060) * 86_400_000).toISOString().slice(0, 10);
  const sdt = () => `09${f.string.numeric(8)}`;
  const khach = (sheet.get('KhachHang') ?? []).map((k) => k.MaKH!);
  const don = sheet.get('DonHang') ?? [];
  const phieu = sheet.get('ThanhToan') ?? [];

  const doi_tac: Dong[] = [];
  for (let i = 0; i < 6; i++) {
    const ten = `Công ty ${f.company.name()}`;
    doi_tac.push({
      ...dong_rong('DoiTac'),
      MaDT: ma('DT', i + 1, 3),
      TenDT: ten,
      MST: `01${f.string.numeric(8)}`,
      DiaChi: f.location.streetAddress(),
      NguoiDaiDien: f.person.fullName(),
      SDT: sdt(),
      Email: `doi.tac${i + 1}@example.test`,
      NganHang: chon(['VCB', 'ACB', 'MB']),
      SoTK: f.string.numeric(12),
      ChuTK: ten,
      CongNoDauKy: co(0.5) ? String(so(1, 50) * 100_000) : '',
      NgayDauKy: ngay(),
      TrangThai: chon(nhan('TT_DT')),
      GhiChu: co(0.3) ? f.lorem.sentence() : '',
      HHGioiThieu: co(0.3) ? chon(['10%', '200000']) : '',
    });
  }
  sheet.set('DoiTac', doi_tac);

  const ngt: Dong[] = [];
  for (let i = 0; i < 44; i++) {
    const ten = f.person.fullName();
    ngt.push({
      ...dong_rong('NguoiGioiThieu'),
      MaNGT: ma('GT', i + 1, 4),
      HoTen: ten,
      SDT: sdt(),
      Email: co(0.4) ? `gioi.thieu${i + 1}@example.test` : '',
      QuanHe: chon(['Kế toán', 'Bạn bè', 'Khách cũ', '']),
      TyLeHH: co(0.8) ? String(chon([5, 7, 10, 15])) : '',
      NganHang: co(0.5) ? chon(['VCB', 'ACB', 'MB']) : '',
      SoTK: co(0.5) ? f.string.numeric(12) : '',
      ChuTK: co(0.5) ? ten : '',
      NgayTao: ngay(),
      TrangThai: chon(nhan('TT_DT')),
      GhiChu: co(0.2) ? f.lorem.sentence() : '',
      HHGT_Kieu: co(0.3) ? chon(nhan('HHGT_KIEU')) : '',
      HHGT_Muc: co(0.3) ? String(chon([10, 20, 50_000])) : '',
      ChoDuyet: co(0.1) ? 'Có' : '',
    });
  }
  sheet.set('NguoiGioiThieu', ngt);

  const gtd: Dong[] = [];
  for (let i = 0; i < 7 && khach.length > 0; i++) {
    const d = don.length ? chon(don) : undefined;
    gtd.push({
      ...dong_rong('GioiThieuDT'),
      MaGTD: ma('GTD', i + 1, 5),
      NgayGui: `${ngay()} 09:00:00`,
      MaKH: d?.MaKH || chon(khach),
      MaDT: chon(doi_tac).MaDT!,
      DichVu: chon(['Chữ ký số', 'Hóa đơn điện tử', 'Bảo hiểm']),
      Kenh: chon(['Email', 'Zalo']),
      NguoiGui: chon(vao.nv),
      TieuDe: f.lorem.sentence(),
      NoiDung: f.lorem.paragraph(),
      DongYChiaSe: 'Có',
      TrangThai: chon(nhan('TT_GTD')),
      GhiChuDT: co(0.3) ? f.lorem.sentence() : '',
      NgayCapNhat: `${ngay()} 10:00:00`,
      MaDon: d && co(0.5) ? d.MaDon! : '',
    });
  }
  sheet.set('GioiThieuDT', gtd);

  // Mỗi phiếu thu chỉ nằm trong một lần chốt.
  const thu = phieu.filter((p) => p.Loai === 'Thu' && p.MaDon);
  const chi = phieu.filter((p) => p.Loai === 'Chi');
  const hh: Dong[] = [];
  for (let i = 0; i < 4 && thu.length >= (i + 1) * 3; i++) {
    const khoan = thu.slice(i * 3, i * 3 + 3).map((p) => {
      const b = Math.round(Number(p.SoTien) / 1.08);
      const r = chon([5, 7, 10]);
      return { t: p.MaTT!, d: p.MaDon!, b, r, h: Math.round((b * r) / 100) };
    });
    const tinh = khoan.reduce((s, k) => s + k.h, 0);
    const dieu_chinh = i === 1 ? -10_000 : 0;
    const da_chi = i === 0 && chi.length > 0;
    hh.push({
      ...dong_rong('HoaHong'),
      MaHH: ma('HH', i + 1, 5),
      Ky: `2025-0${i + 1}`,
      TuNgay: `2025-0${i + 1}-01`,
      DenNgay: `2025-0${i + 1}-28`,
      MaNGT: ngt[i]!.MaNGT!,
      SoDon: String(new Set(khoan.map((k) => k.d)).size),
      DoanhThuDaThu: String(khoan.reduce((s, k) => s + k.b, 0)),
      SoTienTinh: String(tinh),
      DieuChinh: String(dieu_chinh),
      SoTien: String(tinh + dieu_chinh),
      TrangThai: ENUM_NGHIEP_VU.TT_HH.nhan_cua_ma[da_chi ? 'da_chi' : 'chua_chi']!,
      NgayChi: da_chi ? `2025-0${i + 2}-05` : '',
      MaPhieuChi: da_chi ? chi[0]!.MaTT! : '',
      ChiTiet: JSON.stringify(khoan),
      NguoiChot: chon(vao.nv),
      NgayChot: `2025-0${i + 2}-01 08:00:00`,
      GhiChu: co(0.3) ? f.lorem.sentence() : '',
    });
  }
  sheet.set('HoaHong', hh);
}
