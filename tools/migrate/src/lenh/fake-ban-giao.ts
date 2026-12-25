/** Báo cáo công việc và mẫu bàn giao giả theo hình dạng sheet cũ. Không dùng faker. */
import { MAU_BAN_GIAO_MAC_DINH, nhan_enum } from '@dnl/domain';
import { TIEU_DE_SHEET } from '../legacy/sheets.js';
import type { Dong } from '../io.js';

const rong = (sheet: string): Dong =>
  Object.fromEntries((TIEU_DE_SHEET[sheet] ?? []).map((c) => [c, ''])) as Dong;

export function sinh_ban_giao(sheet: Map<string, Dong[]>, nguoi: readonly string[]): void {
  sheet.set(
    'CH_MauBanGiao',
    MAU_BAN_GIAO_MAC_DINH.map((m, i) => ({
      ...rong('CH_MauBanGiao'),
      ID: `MB${String(i + 1).padStart(3, '0')}`,
      ThuTu: String(m.thu_tu),
      Nhom: m.nhom,
      TenHoSo: m.ten_ho_so,
      DonVi: m.don_vi,
      HinhThuc: nhan_enum('HINH_THUC_HS', m.hinh_thuc) ?? '',
      NguonDuLieu: (m.nguon && nhan_enum('NGUON_BG', m.nguon)) || '',
      KichHoat: 'Có',
    })),
  );
  const viec = (sheet.get('CongViec') ?? []).slice(0, 3);
  const so_lieu = JSON.stringify({
    tu: '2026-09-01',
    den: '2026-09-31',
    tinhLuc: '2026-10-01 08:00:00',
    khach: { tong: 5, dangHopTac: 4 },
    congViec: {
      hoanThanh: 3,
      dungHan: 2,
      tyLeDungHan: 67,
      moiGiao: 4,
      dangMo: 2,
      quaHan: 1,
      phoiHop: 0,
      theoDanhMuc: { 'Kế toán': 3 },
    },
    baoCao: { daNop: 1, hoanTat: 1, dangXuLy: 2 },
    taiChinh: { daThu: 1500000, soPhieuThu: 1, congNoConLai: 500000 },
    chungTuThieu: 2,
    dsHoanThanh: viec.map((v) => ({
      MaCV: v.MaCV,
      MaKH: v.MaKH,
      TenKH: 'Công ty Thử nghiệm',
      TieuDe: v.TieuDe,
      TrangThai: 'Hoàn thành',
      NgayHoanThanh: '2026-09-15',
      QuaHan: false,
    })),
    dsDangMo: [],
    dsBaoCaoDang: [],
  });
  sheet.set(
    'BaoCaoNV',
    nguoi.slice(0, 4).map((MaND, i) => ({
      ...rong('BaoCaoNV'),
      MaBCNV: `BN${String(i + 1).padStart(5, '0')}`,
      MaND,
      LoaiKy: 'Tháng',
      Ky: '2026-09',
      TuNgay: '2026-09-01',
      DenNgay: '2026-09-30',
      SoLieu: so_lieu,
      KetQua: 'Hoàn thành hồ sơ trong tháng',
      TrangThai: i % 2 ? 'Đã gửi' : 'Nháp',
      NguoiNhan: nguoi[4] ?? '',
      NgayGui: i % 2 ? '2026-10-01 09:00:00' : '',
    })),
  );
}
