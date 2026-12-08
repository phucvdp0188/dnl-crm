/**
 * Tạo, sửa đơn thủ công: chuyển giữa dữ liệu API và ô nhập.
 * PATCH thay cả danh sách dòng: dòng đang có chỉ gửi `id`, `ma_dv` và trường đã đổi
 * (trường không gửi thì API giữ giá trị cũ, kể cả ngày hết hạn và giá nhập).
 */
import { hoacNull, phanTichTien, tienHoacNull } from '../../lib/dinh-dang';
import type { S } from '../../lib/kieu';
import { thayDoi } from '../../lib/thay-doi';

type DongGui = S['OrderLineInput'];

export interface DongNhap {
  /** Chỉ để React giữ đúng ô khi thêm, xóa dòng. */
  khoa: string;
  /** Có khi là dòng đang có của đơn. */
  id?: string;
  ma_dv: string;
  ten_dv: string;
  so_luong: string;
  don_gia: string;
  thue_vat: string;
  thoi_han_thang: string;
  ngay_bat_dau: string;
  ghi_chu: string;
}

/** Khóa React cho dòng mới: bộ đếm, không cần `crypto` (chỉ có ở ngữ cảnh bảo mật). */
let demDong = 0;
export const dongMoi = (): DongNhap => ({
  khoa: `moi-${++demDong}`,
  ma_dv: '',
  ten_dv: '',
  so_luong: '1',
  don_gia: '',
  thue_vat: '',
  thoi_han_thang: '',
  ngay_bat_dau: '',
  ghi_chu: '',
});

export function dongTuApi(l: S['OrderLine']): DongNhap {
  return {
    khoa: l.id,
    id: l.id,
    ma_dv: l.ma_dv ?? '',
    ten_dv: l.ten_dv ?? '',
    so_luong: l.so_luong === null || l.so_luong === undefined ? '' : String(l.so_luong),
    don_gia: l.don_gia === null || l.don_gia === undefined ? '' : String(l.don_gia),
    thue_vat: l.thue_vat ?? '',
    thoi_han_thang:
      l.thoi_han_thang === null || l.thoi_han_thang === undefined ? '' : String(l.thoi_han_thang),
    ngay_bat_dau: l.ngay_bat_dau ?? '',
    ghi_chu: l.ghi_chu ?? '',
  };
}

/**
 * Số lượng: số thập phân tối đa hai chữ số, dấu phẩy hoặc chấm. Chuỗi mơ hồ như "1.000"
 * (có thể là một nghìn hoặc một) bị từ chối. Rỗng hoặc sai thì undefined.
 */
export function docSo(s: string): number | undefined {
  const t = s.trim();
  if (!/^\d+([.,]\d{1,2})?$/.test(t)) return undefined;
  return Number(t.replace(',', '.'));
}

/** Lỗi nhập của một dòng, tính từ số dòng (1…). Rỗng nghĩa là hợp lệ. */
export function kiemDong(d: DongNhap, i: number): string | null {
  const t = `Dòng ${i + 1}`;
  if (!d.ma_dv) return `${t}: chọn dịch vụ.`;
  if (d.so_luong.trim()) {
    const sl = docSo(d.so_luong);
    if (sl === undefined) {
      return `${t}: số lượng không hợp lệ (số, tối đa hai chữ số thập phân, ví dụ 1,5).`;
    }
    if (sl <= 0 || sl > 100_000) return `${t}: số lượng phải lớn hơn 0.`;
  }
  if (phanTichTien(d.don_gia).loi) {
    return `${t}: đơn giá phải là số nguyên không âm (VND), ví dụ 1.200.000.`;
  }
  if (d.thoi_han_thang.trim()) {
    const th = docSo(d.thoi_han_thang);
    if (th === undefined || !Number.isInteger(th) || th < 0 || th > 600) {
      return `${t}: thời hạn là số tháng từ 0 đến 600.`;
    }
  }
  return null;
}

export function kiemDongDon(ds: readonly DongNhap[]): string | null {
  if (!ds.length) return 'Đơn cần ít nhất một dòng dịch vụ.';
  for (const [i, d] of ds.entries()) {
    const l = kiemDong(d, i);
    if (l) return l;
  }
  return null;
}

/** Các trường người dùng sửa được của một dòng, đã đổi sang kiểu API (ô trống bỏ qua). */
function truongDong(d: DongNhap): Omit<DongGui, 'id' | 'ma_dv'> {
  const sl = docSo(d.so_luong);
  const th = docSo(d.thoi_han_thang);
  const gia = d.don_gia.trim() ? tienHoacNull(d.don_gia) : null;
  return {
    ...(d.ten_dv.trim() ? { ten_dv: d.ten_dv.trim() } : {}),
    ...(sl !== undefined ? { so_luong: sl } : {}),
    ...(gia !== null ? { don_gia: gia } : {}),
    ...(d.thue_vat ? { thue_vat: d.thue_vat as DongGui['thue_vat'] } : {}),
    ...(th !== undefined ? { thoi_han_thang: th } : {}),
    ...(d.ngay_bat_dau ? { ngay_bat_dau: d.ngay_bat_dau } : {}),
    ...(d.ghi_chu.trim() ? { ghi_chu: d.ghi_chu.trim() } : {}),
  };
}

/** Dòng gửi lên: dòng cũ chỉ kèm trường đã đổi so với `goc`; dòng mới gửi đủ phần đã nhập. */
export function thanhDong(moi: readonly DongNhap[], goc: readonly DongNhap[]): DongGui[] {
  const theoId = new Map(goc.map((g) => [g.id, g]));
  return moi.map((d) => {
    const cu = d.id ? theoId.get(d.id) : undefined;
    if (!cu) return { ma_dv: d.ma_dv, ...truongDong(d) };
    const doi = thayDoi(truongDong(d), truongDong(cu)) as Omit<DongGui, 'id' | 'ma_dv'>;
    return { id: d.id, ma_dv: d.ma_dv, ...doi };
  });
}

/** Có dòng nào khác bản gốc (thêm, xóa, đổi dịch vụ hoặc đổi trường) hay không. */
export function dongDaDoi(moi: readonly DongNhap[], goc: readonly DongNhap[]): boolean {
  if (moi.length !== goc.length) return true;
  const theoId = new Map(goc.map((g) => [g.id, g]));
  return thanhDong(moi, goc).some((l, i) => {
    const cu = moi[i]!.id ? theoId.get(moi[i]!.id) : undefined;
    return !cu || cu.ma_dv !== l.ma_dv || Object.keys(l).some((k) => k !== 'id' && k !== 'ma_dv');
  });
}

export function tuDon(d: S['Order'] | undefined, nguoi: string) {
  return {
    ngay_dang_ky: d?.ngay_dang_ky ?? '',
    nguoi_phu_trach: d ? (d.nguoi_phu_trach ?? '') : nguoi,
    ngay_giao: d?.ngay_giao ?? '',
    hinh_thuc_giao: d?.hinh_thuc_giao ?? '',
    don_vi_vc: d?.don_vi_vc ?? '',
    ma_van_don: d?.ma_van_don ?? '',
    ghi_chu: d?.ghi_chu ?? '',
  };
}
export type DauDon = ReturnType<typeof tuDon>;

export function thanhDau(v: DauDon): S['OrderUpdate'] {
  return {
    ngay_dang_ky: v.ngay_dang_ky || null,
    nguoi_phu_trach: v.nguoi_phu_trach || null,
    ngay_giao: v.ngay_giao || null,
    hinh_thuc_giao: (v.hinh_thuc_giao || null) as S['OrderUpdate']['hinh_thuc_giao'],
    don_vi_vc: hoacNull(v.don_vi_vc),
    ma_van_don: hoacNull(v.ma_van_don),
    ghi_chu: hoacNull(v.ghi_chu),
  };
}

/** Đầu đơn khi tạo: bỏ trường trống để máy chủ tự điền. */
export function dauKhiTao(v: DauDon): S['OrderUpdate'] {
  return Object.fromEntries(
    Object.entries(thanhDau(v)).filter(([, x]) => x !== null),
  ) as S['OrderUpdate'];
}

/** Body PATCH: trường đầu đơn đã đổi, kèm `dong` khi dòng có đổi. */
export function bodySua(
  v: DauDon,
  goc: DauDon,
  dong: readonly DongNhap[],
  dongGoc: readonly DongNhap[],
): S['OrderUpdate'] {
  const dau = thayDoi(thanhDau(v), thanhDau(goc));
  return dongDaDoi(dong, dongGoc) ? { ...dau, dong: thanhDong(dong, dongGoc) } : dau;
}

/** Tạm tính chưa VAT, chỉ để xem; số chính thức do máy chủ tính. */
export function tamTinhChuaVat(ds: readonly DongNhap[]): number {
  return ds.reduce((t, d) => t + (docSo(d.so_luong) ?? 1) * (tienHoacNull(d.don_gia) ?? 0), 0);
}
