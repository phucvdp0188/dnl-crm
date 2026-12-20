import { Faker, base, en, vi } from '@faker-js/faker';
import type { Dong } from '../io.js';
import { TIEU_DE_SHEET } from '../legacy/sheets.js';

/**
 * Dữ liệu giả của `HoaDonDienTu` và `KH_CoQuan` (K08). Faker **riêng** (seed + 9002) để dãy ngẫu nhiên của
 * `fake.ts` không đổi; ngày cố định nên kết quả không đổi theo ngày chạy.
 */
const ma = (tien_to: string, n: number, dem: number) => tien_to + String(n).padStart(dem, '0');
const dong_rong = (sheet: string): Dong =>
  Object.fromEntries((TIEU_DE_SHEET[sheet] ?? []).map((c) => [c, ''])) as Dong;

export interface DauVaoHoSo {
  seed: number;
  sheet: Map<string, Dong[]>;
  nv: readonly string[];
}

export function sinh_ho_so(vao: DauVaoHoSo): void {
  const { sheet } = vao;
  const f = new Faker({ locale: [vi, en, base] });
  f.seed(vao.seed + 9002);
  const chon = <T>(ds: readonly T[]): T => f.helpers.arrayElement(ds as T[]);
  const co = (p: number) => f.number.float({ min: 0, max: 1 }) < p;
  const so = (min: number, max: number) => f.number.int({ min, max });
  const khach = (sheet.get('KhachHang') ?? []).map((k) => k.MaKH!);
  if (khach.length === 0) return;
  const don = (sheet.get('DonHang') ?? []).map((d) => d.MaDon!);
  const ngay = () =>
    new Date(Date.UTC(2024, 0, 1) + so(0, 1060) * 86_400_000).toISOString().slice(0, 10);

  const goi: Dong[] = [];
  for (let i = 0; i < Math.max(6, Math.round(khach.length * 0.6)); i++) {
    goi.push({
      ...dong_rong('HoaDonDienTu'),
      ID: ma('HDDT', i + 1, 5),
      // Mỗi khách vài gói: chọn trong nửa đầu danh sách.
      MaKH: chon(khach.slice(0, Math.ceil(khach.length / 2))),
      NhaCungCap: chon(['VNPT', 'Viettel', 'MISA']),
      KyHieu: `1C26T${f.string.alpha({ length: 2, casing: 'upper' })}`,
      GoiSoLuong: String(chon([100, 200, 300, 500, 1000])),
      NgayMua: ngay(),
      SoDaDungDauKy: co(0.3) ? String(so(1, 60)) : '',
      TrangThai: chon(['Đang dùng', 'Đang dùng', 'Đang dùng', 'Ngừng dùng', '']),
      FileHopDong: co(0.2) ? `https://drive.google.com/file/d/${f.string.alphanumeric(28)}` : '',
      GhiChu: co(0.2) ? f.lorem.sentence() : '',
      MaDon: co(0.2) && don.length ? chon(don) : '',
    });
  }
  sheet.set('HoaDonDienTu', goi);

  const co_quan: Dong[] = [];
  for (let i = 0; i < Math.round(khach.length * 0.8); i++) {
    const loai = chon(['Thuế', 'Bảo hiểm xã hội', 'Công đoàn', 'Hải quan', 'Khác']);
    co_quan.push({
      ...dong_rong('KH_CoQuan'),
      ID: ma('CQ', i + 1, 6),
      MaKH: chon(khach),
      Loai: loai,
      TenCoQuan: `${loai} ${f.location.city()}`,
      MaCoQuan: f.string.numeric(7),
      MaDonVi: loai === 'Bảo hiểm xã hội' ? `TA${f.string.numeric(4)}A` : '',
      CuPhapNop: co(0.5) ? '{MaDonVi} {TenKH} {MST} {Thang} {Nam}' : '',
      TaiKhoan: co(0.7)
        ? JSON.stringify([
            { so: f.string.numeric(13), nh: 'Kho bạc Nhà nước', ten: f.company.name() },
          ])
        : '',
      CanBo: f.person.fullName(),
      SDT: co(0.6) ? `09${f.string.numeric(8)}` : '',
      Email: co(0.4) ? `can.bo${i + 1}@example.test` : '',
      DiaChi: f.location.streetAddress(),
      GhiChu: co(0.2) ? f.lorem.sentence() : '',
      ThuTu: co(0.3) ? String(so(1, 5)) : '',
      NguoiCapNhat: chon(vao.nv),
      CapNhat: `${ngay()} 08:00:00`,
    });
  }
  sheet.set('KH_CoQuan', co_quan);
}
