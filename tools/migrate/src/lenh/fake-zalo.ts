import { Faker, base, en, vi } from '@faker-js/faker';
import type { Dong } from '../io.js';
import { TIEU_DE_SHEET } from '../legacy/sheets.js';

/**
 * Dữ liệu giả của `ZaloLog` và `TraoDoi` (S7-M3 lát d). Faker **riêng** (seed + 9001) để dãy ngẫu nhiên của
 * `fake.ts` không đổi. Thời điểm cố định trong 2026-04-01 … 2026-12-10 nên có cả dòng trong và ngoài 90 ngày
 * khi nạp (nội dung dòng cũ bị bỏ, Q21), và kết quả không đổi theo ngày chạy.
 * Nhãn `Kenh` đúng như `Zalo.js:zl_log_` ghi.
 */
const p2 = (n: number) => String(n).padStart(2, '0');
const ma = (tien_to: string, n: number, dem: number) => tien_to + String(n).padStart(dem, '0');
const dong_rong = (sheet: string): Dong =>
  Object.fromEntries((TIEU_DE_SHEET[sheet] ?? []).map((c) => [c, ''])) as Dong;

export interface DauVaoZalo {
  seed: number;
  sheet: Map<string, Dong[]>;
  nv: readonly string[];
}

export function sinh_zalo(vao: DauVaoZalo): void {
  const { sheet } = vao;
  const f = new Faker({ locale: [vi, en, base] });
  f.seed(vao.seed + 9001);
  const chon = <T>(ds: readonly T[]): T => f.helpers.arrayElement(ds as T[]);
  const co = (p: number) => f.number.float({ min: 0, max: 1 }) < p;
  const so = (min: number, max: number) => f.number.int({ min, max });
  const cau = () => f.lorem.sentence({ min: 3, max: 9 });
  const thoi_diem = () => {
    const d = new Date(Date.UTC(2026, 3, 1) + so(0, 253) * 86_400_000);
    return `${d.toISOString().slice(0, 10)} ${p2(so(7, 18))}:${p2(so(0, 59))}:${p2(so(0, 59))}`;
  };
  const khach = (sheet.get('KhachHang') ?? []).map((k) => k.MaKH!);
  if (khach.length === 0) return;

  // Mỗi uid một người; vài uid cùng gắn nhiều khách (Z63).
  const uids = Array.from({ length: Math.max(3, Math.round(khach.length * 0.4)) }, () =>
    String(so(100_000_000, 999_999_999)),
  );
  const ten = new Map(uids.map((u) => [u, f.person.fullName()]));
  const so_dong = Math.min(667, Math.max(30, khach.length * 3));
  const log: Dong[] = [];
  const kenhs = [
    'Nhận',
    'Nhận',
    'Nhận (chưa liên kết)',
    'Liên kết',
    'Zalo tư vấn',
    'Zalo tư vấn',
    'ZNS',
    'Email',
    'Giữ kết nối',
    'Lỗi token',
    'Lỗi đồng bộ',
  ];
  for (let i = 0; i < so_dong; i++) {
    const kenh = chon(kenhs);
    const co_uid = !['ZNS', 'Email', 'Lỗi token', 'Lỗi đồng bộ'].includes(kenh);
    const uid = co_uid ? chon(uids) : '';
    const loi = kenh.startsWith('Lỗi') || (kenh !== 'Nhận' && co(0.1));
    log.push({
      ...dong_rong('ZaloLog'),
      ID: ma('ZL', i + 1, 7),
      ThoiGian: thoi_diem(),
      MaKH: kenh === 'Nhận (chưa liên kết)' || kenh.startsWith('Lỗi') ? '' : chon(khach),
      Kenh: kenh,
      ZaloUID: uid,
      TenZalo: uid ? ten.get(uid)! : '',
      NoiDung: kenh.startsWith('Lỗi') ? '' : cau(),
      KetQua: loi
        ? `Lỗi: ${cau()}`
        : kenh.startsWith('Nhận') || kenh === 'Liên kết'
          ? ''
          : 'Đã gửi',
      MaLoi: loi ? String(chon([-216, -124, -14014, 1000])) : kenh.startsWith('Nhận') ? '0' : '0',
      NguoiGui: kenh.startsWith('Zalo') || kenh === 'ZNS' ? chon(vao.nv) : '',
    });
  }
  log.sort((a, b) => a.ThoiGian!.localeCompare(b.ThoiGian!));
  sheet.set('ZaloLog', log);

  const td: Dong[] = [];
  const so_td = Math.max(5, Math.round(khach.length * 0.3));
  for (let i = 0; i < so_td; i++) {
    const zalo = co(0.6);
    const kh = chon(khach);
    const khach_gui = co(0.6);
    td.push({
      ...dong_rong('TraoDoi'),
      ID: ma('TD', i + 1, 7),
      MaKH: kh,
      ThoiGian: thoi_diem(),
      NguoiGui: khach_gui ? '' : chon(vao.nv),
      BenGui: khach_gui ? 'Khách' : 'Công ty',
      NoiDung: cau(),
      Kenh: zalo ? 'Zalo' : 'Cổng khách',
      MaZalo: zalo ? `z:${so(10 ** 9, 10 ** 10 - 1)}@${kh}` : '',
    });
  }
  td.sort((a, b) => a.ThoiGian!.localeCompare(b.ThoiGian!));
  sheet.set('TraoDoi', td);
}
