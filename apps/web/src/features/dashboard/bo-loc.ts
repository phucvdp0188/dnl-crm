/** Bộ lọc Tổng quan (menu 01) nằm trên URL, ánh xạ thẻ sang màn web, và các phép tính nhỏ của màn hình. */
import type { S } from '../../lib/kieu';

export type KyTq = 'd0' | 'w0' | 'w1' | 'm0' | 'm1' | 'q0' | 'q1' | 'y0' | 'y1' | 'tuy';
export type KhachTt = S['KhachTt'];
export type Mang = 'ke_toan' | 'phap_ly';

export interface BoLoc {
  nv: string;
  mang: '' | Mang;
  khach_tt: KhachTt;
  ky: KyTq;
  tu: string;
  den: string;
}

export const KY_TQ: { ma: KyTq; nhan: string }[] = [
  { ma: 'd0', nhan: 'Hôm nay' },
  { ma: 'w0', nhan: 'Tuần này' },
  { ma: 'w1', nhan: 'Tuần trước' },
  { ma: 'm0', nhan: 'Tháng này' },
  { ma: 'm1', nhan: 'Tháng trước' },
  { ma: 'q0', nhan: 'Quý này' },
  { ma: 'q1', nhan: 'Quý trước' },
  { ma: 'y0', nhan: 'Năm nay' },
  { ma: 'y1', nhan: 'Năm trước' },
  { ma: 'tuy', nhan: 'Tùy chọn' },
];

export const KHACH_TT: { ma: KhachTt; nhan: string }[] = [
  { ma: 'dang_hop_tac', nhan: 'Đang hợp tác' },
  { ma: 'tam_dung', nhan: 'Đang hợp tác và tạm dừng' },
  { ma: 'tat_ca', nhan: 'Tất cả khách' },
];

export const MANG: { ma: Mang; nhan: string }[] = [
  { ma: 'ke_toan', nhan: 'Kế toán' },
  { ma: 'phap_ly', nhan: 'Pháp lý' },
];

const HOP_LE = <T extends string>(
  v: string | null | undefined,
  ds: readonly { ma: T }[],
): T | undefined => ds.find((d) => d.ma === v)?.ma;
const NGAY = /^\d{4}-\d{2}-\d{2}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Đọc bộ lọc từ URL; giá trị lạ về mặc định (đang hợp tác, tháng này). */
export function docBoLoc(sp: { get(k: string): string | null }): BoLoc {
  const ky = HOP_LE(sp.get('ky'), KY_TQ) ?? 'm0';
  const tu = sp.get('tu') ?? '';
  const den = sp.get('den') ?? '';
  return {
    nv: sp.get('nv') ?? '',
    mang: HOP_LE(sp.get('mang'), MANG) ?? '',
    khach_tt: HOP_LE(sp.get('khach_tt'), KHACH_TT) ?? 'dang_hop_tac',
    ky,
    tu: ky === 'tuy' && NGAY.test(tu) ? tu : '',
    den: ky === 'tuy' && NGAY.test(den) ? den : '',
  };
}

/** Chuỗi query của URL trang: chỉ ghi giá trị khác mặc định. */
export function chuoiBoLoc(l: BoLoc): string {
  const p = new URLSearchParams();
  if (l.nv) p.set('nv', l.nv);
  if (l.mang) p.set('mang', l.mang);
  if (l.khach_tt !== 'dang_hop_tac') p.set('khach_tt', l.khach_tt);
  if (l.ky !== 'm0') p.set('ky', l.ky);
  if (l.ky === 'tuy') {
    if (l.tu) p.set('tu', l.tu);
    if (l.den) p.set('den', l.den);
  }
  return p.toString();
}

/** Tham số gửi `GET /v1/overview` (chỉ trường có giá trị). */
export function thamSoApi(l: BoLoc) {
  return {
    nv: l.nv || undefined,
    mang: l.mang || undefined,
    khach_tt: l.khach_tt,
    ky: l.ky,
    tu: l.ky === 'tuy' ? l.tu || undefined : undefined,
    den: l.ky === 'tuy' ? l.den || undefined : undefined,
  };
}

/** Bấm tên nhân viên: chọn người đó; bấm lại người đang chọn thì bỏ lọc. */
export const doiNv = (l: BoLoc, nv: string | null): BoLoc => ({
  ...l,
  nv: !nv || l.nv === nv ? '' : nv,
});

/**
 * Tham số mà liên kết từ Tổng quan gắn thêm vào URL của màn danh sách (không có ô lọc riêng). Giá trị lạ bị bỏ, để
 * số dòng trên màn đích bằng số trên thẻ mà không gửi tham số hỏng cho API.
 */
export function locTuThe(sp: { get(k: string): string | null }) {
  const nv = sp.get('nv');
  return {
    nv: nv && UUID.test(nv) ? nv : undefined,
    mang: HOP_LE(sp.get('mang'), MANG),
    khach_tt: HOP_LE(sp.get('khach_tt'), KHACH_TT),
  };
}

/** `/customers` với `query` API trả kèm khối "Khách tôi quản lý", thêm nhóm hay tình trạng của ô được bấm. */
export function duongDanKhach(
  query: Record<string, string>,
  them: Record<string, string> = {},
): string {
  const s = new URLSearchParams({ ...query, ...them }).toString();
  return s ? `/customers?${s}` : '/customers';
}

/** Màn web ứng với API danh sách mà thẻ trỏ tới. */
const MAN_THEO_API: Record<string, string> = {
  '/v1/tasks': '/tasks',
  '/v1/reports': '/reports',
  '/v1/receivables': '/receivables',
  '/v1/contracts': '/contracts',
  '/v1/digital-signatures': '/digital-signatures',
  '/v1/document-checklists': '/document-checklists',
  '/v1/tax-debts': '/records?tab=no-thue',
  '/v1/insurance-debts': '/records?tab=bao-hiem',
};

/** Thẻ chưa có danh sách riêng: mở màn liên quan (không hứa khớp số). */
const MAN_THEO_KHOA: Record<string, string> = {
  bc_cho_toi_duyet: '/reports',
  bc_cho_chap_nhan_tre: '/reports?trang_thai=da_nop_cho_chap_nhan',
  hddt_sap_het: '/records?tab=goi-hddt',
  hddt_het_so: '/records?tab=goi-hddt',
  hddt_duoi_10: '/records?tab=goi-hddt',
  du_an_tre_cam_ket: '/projects',
  du_an_sap_cam_ket: '/projects',
  pmkt_tre: '/accounting-entry',
  pmkt_cho_khoa: '/accounting-entry',
  pmkt_phan_mem: '/accounting-entry?tab=phan-mem',
  dich_vu_sap_het: '/term-services',
  dich_vu_het_han: '/term-services',
  don_phap_ly_chua_du_an: '/orders',
};

/** Thẻ nhận hai trường để bấm: đường dẫn API và query. Trả null khi không có màn nào. */
export function duongDanThe(
  khoa: string,
  the: { duong_dan: string | null; query: Record<string, string> | null },
): string | null {
  const goc = (the.duong_dan && MAN_THEO_API[the.duong_dan]) ?? MAN_THEO_KHOA[khoa] ?? null;
  if (!goc) return null;
  const [duong = '', cu = ''] = goc.split('?');
  const p = new URLSearchParams(cu);
  for (const [k, v] of Object.entries(the.query ?? {})) p.set(k, v);
  // Màn việc mặc định "của tôi": thẻ đã chọn người (hoặc cả phạm vi) thì không để "của tôi" đè lên.
  if (duong === '/tasks') p.set('cua_toi', 'false');
  const s = p.toString();
  return s ? `${duong}?${s}` : duong;
}

/** % đổi so với kỳ trước, "—" khi không có (kỳ trước bằng 0 hoặc thiếu quyền). */
export function nhanPhanTram(v: number | null | undefined): string {
  if (v === null || v === undefined) return '—';
  return `${v > 0 ? '+' : ''}${v}%`;
}

/** Hướng thay đổi cho màu và mũi tên: lên, xuống, hoặc không đổi/không rõ. */
export const huongDoi = (v: number | null | undefined): 'len' | 'xuong' | 'giu' =>
  !v ? 'giu' : v > 0 ? 'len' : 'xuong';

/** Màn chi tiết của một mục tìm kiếm. */
export const MAN_TIM: Record<string, { duong: string; ds: string }> = {
  khach_hang: { duong: '/customers', ds: '/customers' },
  don_hang: { duong: '/orders', ds: '/orders' },
  bao_gia: { duong: '/quotes', ds: '/quotes' },
  hop_dong: { duong: '/contracts', ds: '/contracts' },
  bao_cao: { duong: '/reports', ds: '/reports' },
  cong_viec: { duong: '/tasks', ds: '/tasks' },
  du_an: { duong: '/projects', ds: '/projects' },
  co_hoi: { duong: '/leads', ds: '/leads' },
  lien_he: { duong: '/contacts', ds: '/contacts' },
};
