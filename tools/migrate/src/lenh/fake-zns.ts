import { Faker, base, en, vi } from '@faker-js/faker';
import type { Dong } from '../io.js';
import { TIEU_DE_SHEET } from '../legacy/sheets.js';

/**
 * Dữ liệu giả của `ZNS_Mau`, `ZNS_ChienDich`, `ZNS_Gui` và `KhachHang.ZNS_TuChoi` (K35a). Faker **riêng**
 * (seed + 9007) để dãy ngẫu nhiên của `fake.ts` không đổi. Giá trị ghi đúng như `ZaloZNS.js` 3.16.30.
 */
const ma = (tien_to: string, n: number, dem: number) => tien_to + String(n).padStart(dem, '0');
const dong_rong = (sheet: string): Dong =>
  Object.fromEntries((TIEU_DE_SHEET[sheet] ?? []).map((c) => [c, ''])) as Dong;
const sdt84 = (s: string) => (/^0\d{9}$/.test(s) ? `84${s.slice(1)}` : '');

export interface DauVaoZns {
  seed: number;
  sheet: Map<string, Dong[]>;
  nv: readonly string[];
}

export function sinh_zns(vao: DauVaoZns): void {
  const { sheet } = vao;
  const f = new Faker({ locale: [vi, en, base] });
  f.seed(vao.seed + 9007);
  const chon = <T>(ds: readonly T[]): T => f.helpers.arrayElement(ds as T[]);
  const co = (p: number) => f.number.float({ min: 0, max: 1 }) < p;
  const so = (min: number, max: number) => f.number.int({ min, max });
  const khach = sheet.get('KhachHang') ?? [];
  if (khach.length === 0) return;
  for (const k of khach) k.ZNS_TuChoi = co(0.05) ? 'Có' : '';

  const mau: Dong[] = [
    ['Thông báo đã nộp báo cáo', '1', 'Đã duyệt', '300'],
    ['Nhắc thanh toán', '1', 'Đã duyệt', '300'],
    ['Chúc mừng ngày thành lập', '2', 'Đã duyệt', '400'],
    ['Giới thiệu dịch vụ mới', '3', 'PENDING_REVIEW', '600'],
  ].map(([ten, tag, tt, gia], i) => ({
    ...dong_rong('ZNS_Mau'),
    ID: ma('ZM', i + 1, 4),
    TemplateID: String(300100 + i),
    Ten: ten!,
    Tag: tag!,
    DonGia: gia!,
    GiaTay: i === 1 ? 'Có' : '',
    ThamSo: JSON.stringify([{ name: 'ten_khach', require: true, type: 'STRING' }]),
    Map: JSON.stringify({ ten_khach: '{TenKH}' }),
    TrangThai: tt!,
    ChiChienDich: tag === '3' ? 'Có' : '',
    DongBoLuc: '2026-12-01 08:00:00',
  }));
  sheet.set('ZNS_Mau', mau);

  const co_sdt = khach.filter((k) => sdt84(k.SDT ?? ''));
  const chien_dich: Dong[] = ['Nháp', 'Chờ duyệt', 'Đang gửi', 'Xong'].map((tt, i) => {
    const da_duyet = tt === 'Đang gửi' || tt === 'Xong';
    const ds = da_duyet
      ? co_sdt.slice(i * 5, i * 5 + 12).map((k) => ({ MaKH: k.MaKH!, phone: sdt84(k.SDT!) }))
      : [];
    return {
      ...dong_rong('ZNS_ChienDich'),
      MaCD: ma('CD', i + 1, 4),
      Ten: `Chiến dịch ${f.lorem.words(3)}`,
      TemplateID: chon(mau).TemplateID!,
      ThamSo: JSON.stringify({ ten_khach: '{TenKH}' }),
      BoLoc: JSON.stringify({ trangThai: 'Đang hợp tác', nv: chon(vao.nv), khongNhanNgay: 30 }),
      NoiDungOA: `Chào {TenKH}, ${f.lorem.sentence()}`,
      Lich: chon(['ngay', 'hen', 'chiaDot']),
      MoiNgay: '50',
      TrangThai: tt,
      NguoiTao: chon(vao.nv),
      NgayTao: '2026-11-20 09:00:00',
      NguoiDuyet: da_duyet ? vao.nv[0]! : '',
      NgayDuyet: da_duyet ? '2026-11-21 09:00:00' : '',
      UocTinh: String(ds.length),
      UocOA: '0',
      UocChiPhi: String(ds.length * 300),
      DanhSach: da_duyet ? JSON.stringify(ds) : '',
    };
  });
  sheet.set('ZNS_ChienDich', chien_dich);

  const gui: Dong[] = [];
  const so_dong = Math.max(20, khach.length);
  for (let i = 0; i < so_dong; i++) {
    const k = chon(khach);
    const cd = co(0.3) ? chien_dich[chon([2, 3])]! : undefined;
    const oa = cd !== undefined && co(0.1);
    const tt = oa ? 'Thành công' : chon(['Thành công', 'Thành công', 'Thành công', 'Lỗi', 'Chặn']);
    const m = chon(mau);
    gui.push({
      ...dong_rong('ZNS_Gui'),
      ID: ma('ZG', i + 1, 7),
      ThoiGian: `2026-${chon(['10', '11', '12'])}-${String(so(1, 26)).padStart(2, '0')} 09:${String(so(0, 59)).padStart(2, '0')}:00`,
      Nguon: cd ? 'chienDich' : 'tuDong',
      MaCD: cd?.MaCD ?? '',
      MaKH: k.MaKH!,
      SDT: oa ? 'OA' : sdt84(k.SDT ?? ''),
      TemplateID: oa ? 'OA' : m.TemplateID!,
      DonGia: tt === 'Thành công' && !oa ? m.DonGia! : '0',
      TrangThai: tt,
      MaLoi: tt === 'Lỗi' ? '-124' : '',
      KetQua: tt === 'Thành công' ? (cd ? '' : chon(['daNop', 'thanhToan'])) : 'Lỗi gửi tin',
      MsgID: tt === 'Thành công' ? f.string.hexadecimal({ length: 20, prefix: '' }) : '',
    });
  }
  sheet.set('ZNS_Gui', gui);
}
