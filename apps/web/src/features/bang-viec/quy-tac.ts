/**
 * Quy tắc thuần của Bảng việc, duyệt việc, khóa sổ: tab theo quyền, nhãn trạng thái, lọc dòng.
 * Quy tắc nghiệp vụ (ai được duyệt, khi nào được khóa) nằm ở API; web chỉ đọc cờ và hiện lỗi trả về.
 */
import { khong_dau } from '../../components/tim-nhanh-loc';
import type { MauNhan } from '../../components/ui';
import { ngay, tien } from '../../lib/dinh-dang';
import type { S } from '../../lib/kieu';
import type { Me } from '../../lib/phien';

export const TRANG_BANG_VIEC = ['/work-board', '/period-locks'] as const;

export function tabBangViec(me: Pick<Me, 'permissions'>) {
  const co = (ma: S['MaQuyen']) => me.permissions.includes(ma);
  return [
    { href: '/work-board', ten: 'Bảng việc', hien: co('KH_XEM') },
    { href: '/work-board/review', ten: 'Chờ duyệt', hien: co('BV_DUYET') },
    { href: '/work-board/team', ten: 'Nhóm', hien: co('BV_XEMNHOM') },
    { href: '/work-board/company', ten: 'Toàn công ty', hien: co('BV_XEMCTY') },
    { href: '/period-locks', ten: 'Khóa sổ', hien: co('KH_XEM') },
  ].filter((t) => t.hien);
}

export const LA_KY = /^\d{4}-(0[1-9]|1[0-2])$/;

/** `2026-11` → `11/2026`. */
export const tenKy = (ky: string) => (LA_KY.test(ky) ? `${ky.slice(5)}/${ky.slice(0, 4)}` : ky);

type TrangThaiO = S['TrangThaiO'];

export const O_BANG: Record<TrangThaiO, { nhan: string; mau: MauNhan }> = {
  over7: { nhan: 'Quá hạn trên 7 ngày', mau: 'xau' },
  over: { nhan: 'Quá hạn', mau: 'xau' },
  ret: { nhan: 'Bị trả lại', mau: 'xau' },
  soon: { nhan: 'Sắp tới hạn', mau: 'canh' },
  todo: { nhan: 'Chưa làm', mau: 'thuong' },
  doing: { nhan: 'Đang làm', mau: 'chinh' },
  wait: { nhan: 'Đang chờ', mau: 'canh' },
  late: { nhan: 'Xong trễ', mau: 'canh' },
  done: { nhan: 'Xong', mau: 'tot' },
  kps: { nhan: 'Không phát sinh', mau: 'thuong' },
  q: { nhan: 'Chưa tới kỳ', mau: 'thuong' },
  na: { nhan: '—', mau: 'thuong' },
};

type O = S['OBangViec'];

/** Chữ trạng thái trong ô: nói rõ chờ ai. */
export function nhanO(o: Pick<O, 'st' | 'cho'>): string {
  if (o.st === 'wait' && o.cho) return o.cho === 'duyet' ? 'Chờ duyệt' : 'Chờ khách';
  return O_BANG[o.st].nhan;
}

/** Dòng phụ của ô: tiến độ, hạn, số ngày trễ, tiền còn phải thu (chỉ khi API trả). */
export function chiTietO(o: O): string[] {
  if (o.st === 'na') return [];
  const ra: string[] = [];
  if (o.tong) ra.push(`${o.xong ?? 0}/${o.tong}`);
  if (o.so_hoa_don !== undefined) ra.push(`${o.so_hoa_don} hóa đơn`);
  if (o.con_lai) ra.push(`còn ${tien(o.con_lai)}`);
  if (o.thu_ngay) ra.push(`thu ${ngay(o.thu_ngay).slice(0, 5)}`);
  else if (o.tre) ra.push(`trễ ${o.tre} ngày`);
  else if (o.han && o.st !== 'done') ra.push(`hạn ${ngay(o.han).slice(0, 5)}`);
  if (o.so_viec && o.so_viec > 1) ra.push(`${o.so_viec} việc`);
  if (o.ton) ra.push('việc tồn');
  return ra;
}

type TrangThaiThang = S['PeriodLockRow']['o']['st'];

export const O_THANG: Record<TrangThaiThang, { nhan: string; mau: MauNhan }> = {
  khoa: { nhan: 'Đã khóa', mau: 'tot' },
  done: { nhan: 'Đã xác nhận', mau: 'tot' },
  late: { nhan: 'Đã xác nhận (trễ)', mau: 'canh' },
  wait: { nhan: 'Chờ duyệt', mau: 'canh' },
  sua: { nhan: 'Đang sửa sau mở khóa', mau: 'canh' },
  ret: { nhan: 'Bị trả lại', mau: 'xau' },
  over: { nhan: 'Quá hạn', mau: 'xau' },
  doing: { nhan: 'Đang nhập', mau: 'chinh' },
  todo: { nhan: 'Chưa làm', mau: 'thuong' },
  kps: { nhan: 'Không phát sinh', mau: 'thuong' },
  none: { nhan: 'Chưa có việc', mau: 'thuong' },
};

/**
 * Dòng chọn được để khóa sổ (`BangViec.js` `khoaDuoc`): chưa khóa, và việc nhập liệu đã xác nhận hoặc không có.
 */
export function khoaDuoc(r: S['PeriodLockRow']): boolean {
  const viec = r.trang_thai_viec;
  return r.o.st !== 'khoa' && (!viec || viec === 'hoan_thanh' || viec === 'huy');
}

/** Tháng gõ xong: đủ `YYYY-MM` và năm 20xx (đang gõ năm thì trình duyệt cho ra 0002, 0020…). */
export const thangGoXong = (v: string) => /^20\d{2}-(0[1-9]|1[0-2])$/.test(v);

/** Tối đa một lần khóa (giới hạn của API). */
export const TOI_DA_KHOA = 300;

export interface LocKhoaSo {
  q: string;
  st: string;
  nv: string;
}

export function locKhoaSo(rows: S['PeriodLockRow'][], loc: LocKhoaSo): S['PeriodLockRow'][] {
  const q = loc.q.trim().toLocaleLowerCase('vi');
  return rows.filter(
    (r) =>
      (!loc.st || r.o.st === loc.st) &&
      (!loc.nv || r.nv_phu_trach === loc.nv) &&
      (!q || `${r.ma_khach_hang} ${r.ten_khach_hang ?? ''}`.toLocaleLowerCase('vi').includes(q)),
  );
}

const HANH_DONG: Record<string, string> = {
  gui: 'Gửi duyệt',
  xn: 'Xác nhận',
  tl: 'Trả lại',
  khoa: 'Khóa sổ',
  mo: 'Mở khóa sổ',
};
export const tenHanhDong = (ma: string) => HANH_DONG[ma] ?? ma;

const PHAN_QUAN_LY = {
  rieng: 'Việc của mình',
  nhom: 'Điểm nhóm',
  duyet: 'Duyệt đúng hạn',
} as const;
export const tenPhan = (p: keyof typeof PHAN_QUAN_LY) => PHAN_QUAN_LY[p];

/** Một chữ số thập phân kiểu Việt; null → gạch. */
export const diemSo = (v: number | null | undefined) =>
  v === null || v === undefined ? '—' : (Math.round(v * 10) / 10).toLocaleString('vi-VN');

type DongMaTran = S['WorkBoard']['hang'][number];

export const LOAI_KHACH: Record<DongMaTran['loai'], string> = {
  kt: 'Đang dùng dịch vụ kế toán',
  ngung: 'Đã ngừng dịch vụ kế toán',
  gp: 'Chỉ giấy phép',
};

/** Trạng thái chọn được để lọc; "Quá hạn" gồm cả quá hạn trên 7 ngày. */
export const TRANG_THAI_LOC = [
  'over',
  'ret',
  'soon',
  'todo',
  'doing',
  'wait',
  'late',
  'done',
  'kps',
] as const satisfies readonly TrangThaiO[];

export interface LocMaTran {
  q: string;
  st: string;
  loai: string;
}

export const LOC_MA_TRAN_TRONG: LocMaTran = { q: '', st: '', loai: '' };

/** Giữ khách khớp mã hoặc tên (không cần gõ dấu), loại khách, và có ít nhất một ô đúng trạng thái. */
export function locMaTran(hang: DongMaTran[], loc: LocMaTran): DongMaTran[] {
  const q = khong_dau(loc.q);
  const hop = (st: TrangThaiO) => st === loc.st || (loc.st === 'over' && st === 'over7');
  return hang.filter(
    (h) =>
      (!loc.loai || h.loai === loc.loai) &&
      (!loc.st || Object.values(h.o).some((o) => hop(o.st))) &&
      (!q || khong_dau(`${h.ma_khach_hang ?? ''} ${h.ten_khach_hang}`).includes(q)),
  );
}

export type TrangThaiGon = 'qua_han' | 'xong' | 'dang' | 'khong';

export const O_GON: Record<TrangThaiGon, { dau: string; nhan: string; mau: MauNhan }> = {
  xong: { dau: '✓', nhan: 'xong', mau: 'tot' },
  dang: { dau: '●', nhan: 'đang làm hoặc chờ', mau: 'canh' },
  qua_han: { dau: '!', nhan: 'quá hạn', mau: 'xau' },
  khong: { dau: '–', nhan: 'không có việc', mau: 'thuong' },
};

/** Ô không có việc phải làm: không tính, như khi đếm xong/tổng (`BangViec.js`). */
const KHONG_VIEC: TrangThaiO[] = ['na', 'kps', 'q'];

/**
 * Trạng thái một nhóm việc của một khách trên lưới gọn (`AppBangViec.html:gSt`, bản 3.16.26, chưa đối
 * chiếu 3.16.28). Khác bản cũ: ô `kps`, `q` không làm ô thành "đang làm".
 */
export function o_gon(cac: readonly TrangThaiO[]): TrangThaiGon {
  const st = cac.filter((x) => !KHONG_VIEC.includes(x));
  if (!st.length) return 'khong';
  if (st.some((x) => x === 'over' || x === 'over7')) return 'qua_han';
  return st.every((x) => x === 'done' || x === 'late') ? 'xong' : 'dang';
}

/** Các cột của nhóm mà khách này có ô (kể cả KPS, chưa tới kỳ, để xem được trong hộp). */
export function viecTrongNhom<C extends { id: string }>(h: { o: Record<string, O> }, cot: C[]) {
  return cot.flatMap((c) => {
    const o = h.o[c.id];
    return o && o.st !== 'na' ? [{ c, o }] : [];
  });
}

export type KieuXem = 'ma-tran' | 'gon';

/** Câu mô tả bộ lọc ma trận đang chọn; dùng cho bản in và file Excel. */
export function moTaLoc(loc: LocMaTran): string {
  return [
    loc.q ? `Tìm "${loc.q}"` : '',
    loc.st ? `Trạng thái ô: ${O_BANG[loc.st as TrangThaiO]?.nhan ?? loc.st}` : '',
    loc.loai ? `Loại khách: ${LOAI_KHACH[loc.loai as keyof typeof LOAI_KHACH] ?? loc.loai}` : '',
  ]
    .filter(Boolean)
    .join('; ');
}
