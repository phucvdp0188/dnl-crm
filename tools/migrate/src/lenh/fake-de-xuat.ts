/** Đề xuất nội bộ giả theo hình dạng sheet cũ. Không dùng faker để dữ liệu sheet khác không đổi. */
import { LOAI_DE_XUAT_MAC_DINH, TRU_TAM_UNG } from '@dnl/domain';
import { TIEU_DE_SHEET } from '../legacy/sheets.js';
import type { Dong } from '../io.js';

const rong = (sheet: string): Dong =>
  Object.fromEntries((TIEU_DE_SHEET[sheet] ?? []).map((c) => [c, ''])) as Dong;

const NHOM = {
  nhan_su: 'Nhân sự',
  tai_chinh: 'Tài chính',
  hanh_chinh: 'Hành chính',
  nghiep_vu: 'Nghiệp vụ',
  khac: 'Khác',
} as const;
const co = (v: boolean) => (v ? 'Có' : 'Không');

export const ma_de_xuat = (i: number) => `DX${String(i + 1).padStart(6, '0')}`;
export const SO_DE_XUAT = 12;

export function sinh_de_xuat(
  sheet: Map<string, Dong[]>,
  nguoi: readonly string[],
  phieu_chi: readonly string[],
): void {
  sheet.set(
    'CH_LoaiDeXuat',
    LOAI_DE_XUAT_MAC_DINH.map((l) => ({
      ...rong('CH_LoaiDeXuat'),
      MaLoai: l.code,
      TenLoai: l.ten_loai,
      Nhom: NHOM[l.nhom],
      Icon: l.icon,
      MoTa: l.mo_ta,
      Truong: JSON.stringify(l.truong),
      LuongDuyet: JSON.stringify(
        l.luong_duyet.map((c) => ({ ...c, ai: c.ai.replace('ROLE:QL', 'ROLE:Quản lý') })),
      ),
      CheDo: 'Nối tiếp',
      ChiHo: co(l.chi_ho),
      CanChi: co(l.can_chi),
      KichHoat: 'Có',
      ThuTu: String(l.thu_tu),
    })),
  );
  const khach = (sheet.get('KhachHang') ?? []).map((k) => k.MaKH!);
  const no = (sheet.get('CongNo') ?? []).map((c) => c.MaCN!);
  const lay = (ds: readonly string[], i: number) => ds[i % ds.length] ?? '';
  const mau = [
    {
      loai: 'LDX002',
      tt: 'Đã chi',
      du: { MucDich: 'Đi nộp hồ sơ', HinhThuc: 'Chuyển khoản', STK: '0123456789' },
    },
    {
      loai: 'LDX003',
      tt: 'Đã chi',
      du: { LoaiPhi: 'Lệ phí môn bài', NoiDung: 'Hồ sơ thử', ThuLai: 'Có' },
    },
    { loai: 'LDX004', tt: 'Đã chi', du: { NoiDung: 'Xăng xe', HinhThuc: TRU_TAM_UNG } },
    { loai: 'LDX001', tt: 'Đã duyệt', du: { LoaiNghi: 'Phép năm', SoNgay: 1, LyDo: 'Việc nhà' } },
    { loai: 'LDX007', tt: 'Chờ duyệt', du: { NoiDung: 'Góp ý quy trình' } },
    { loai: 'LDX005', tt: 'Từ chối', du: { HangMuc: 'Máy in' } },
  ];
  sheet.set(
    'DeXuat',
    Array.from({ length: SO_DE_XUAT }, (_, i) => {
      const m = mau[i % mau.length]!;
      const tao = lay(nguoi, i);
      const duyet = lay(nguoi, i + 1);
      const coTien = m.loai !== 'LDX001' && m.loai !== 'LDX007';
      const soTien = coTien ? 100_000 * (i + 1) : 0;
      const kh = m.loai === 'LDX003' ? lay(khach, i) : '';
      const xong = m.tt !== 'Chờ duyệt';
      const kq = m.tt === 'Từ chối' ? 'Từ chối' : xong ? 'Duyệt' : '';
      const du = {
        ...m.du,
        ...(coTien && { SoTien: soTien }),
        ...(kh && { MaKH: kh }),
        ...(m.loai === 'LDX001' && { TuNgay: '2026-09-01', DenNgay: '2026-09-01', BanGiao: duyet }),
      };
      return {
        ...rong('DeXuat'),
        MaDX: ma_de_xuat(i),
        MaLoai: m.loai,
        TenLoai: LOAI_DE_XUAT_MAC_DINH.find((l) => l.code === m.loai)!.ten_loai,
        TieuDe: `Đề xuất thử số ${i + 1}`,
        NguoiTao: tao,
        NgayTao: `2026-09-${String(10 + i).padStart(2, '0')} 08:30:00`,
        DuLieu: JSON.stringify(du),
        SoTien: coTien ? String(soTien) : '',
        MaKH: kh,
        TuNgay: m.loai === 'LDX001' ? '2026-09-01' : '',
        DenNgay: m.loai === 'LDX001' ? '2026-09-01' : '',
        CheDo: 'Nối tiếp',
        Buoc: JSON.stringify([
          {
            ten: 'Quản lý trực tiếp',
            ai: 'QLTT',
            nguoi: [duyet],
            kq,
            gc: kq === 'Từ chối' ? 'Chưa cần thiết' : '',
            ...(kq && { by: duyet, at: `2026-09-${String(11 + i).padStart(2, '0')} 09:00:00` }),
          },
        ]),
        NguoiDuyet: xong ? '' : duyet,
        TrangThai: m.tt,
        NgayXong: xong ? `2026-09-${String(11 + i).padStart(2, '0')} 09:00:00` : '',
        MaCN: m.loai === 'LDX003' && i < mau.length ? lay(no, i) : '',
        // Ba phiếu chi "Nhân viên" đầu tiên sinh từ đề xuất.
        MaTT: i < 3 ? (phieu_chi[i] ?? '') : '',
      };
    }),
  );
}
