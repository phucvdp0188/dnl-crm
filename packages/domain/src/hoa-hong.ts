/**
 * Hoa hồng người giới thiệu. Viết lại `Sales.js:don_calc_` (phần NCC thu trực tiếp), `hh_base_`, `hh_close_`,
 * `hh_adjust_`, `Leads.js:lk_ngtByPhone_` (bản 3.16.26, chưa đối chiếu 3.16.28/29).
 */
import { KHOAN_MUC_HOA_HONG_GT } from './don-hang.js';
import { khoa_sdt } from './lien-lac.js';
import { LoiNghiepVu } from './loi.js';

/** Làm tròn như hệ cũ; `+ 0` để không ra `-0`. */
const tron = (n: number) => Math.round(n) + 0;

/**
 * `don_calc_`: hoa hồng người giới thiệu trên phần NCC thu trực tiếp. Chưa cài cách tính riêng thì lấy % hoa hồng
 * công ty nhận, theo tỷ lệ của đơn.
 */
export function hoa_hong_ngt_phan_ncc(p: {
  kieu: string | null;
  muc: number | null;
  /** `TyLeHH` của đơn. */
  ty_le_don: number;
  /** Hoa hồng NCC trả công ty của đơn. */
  hoa_hong_ncc: number;
  /** Giá trị hàng (chưa VAT) các dòng NCC thu trực tiếp. */
  gia_tri_hang: number;
}): number {
  const kieu = p.kieu || 'hoa_hong_cong_ty_nhan';
  const muc = (p.kieu ? p.muc : p.ty_le_don) || 0;
  if (kieu === 'hoa_hong_cong_ty_nhan') return tron((p.hoa_hong_ncc * muc) / 100);
  if (kieu === 'gia_ncc_ban') return tron((p.gia_tri_hang * muc) / 100);
  if (kieu === 'so_tien_moi_don') return tron(muc);
  return 0;
}

export interface DonCoNgt {
  ngt_code: string;
  khach: string | null;
  tong_tien: number;
  tong_tien_hang: number;
  ty_le_hh: number;
  hoa_hong_ncc: number;
  hhngt_gt: number;
}

export interface PhieuTinhHoaHong {
  ma: string;
  ngay: string | null;
  loai: string | null;
  so_tien: number;
  doi_tuong: string | null;
  khoan_muc: string | null;
  don: string | null;
}

export interface KhoanHoaHong {
  phieu: string;
  don: string;
  ngt_code: string;
  khach: string | null;
  ngay: string | null;
  co_so: number;
  ty_le: number;
  hoa_hong: number;
  /** Mã bảng hoa hồng đã chốt khoản này. */
  da_chot: string | null;
  /** Khoản từ hoa hồng NCC trả công ty. */
  phan_ncc: boolean;
}

/**
 * `hh_base_`: mỗi phiếu thu, chi của đơn có người giới thiệu là một khoản. Phiếu khách: bỏ phần VAT. Phiếu hoa
 * hồng NCC: phần người giới thiệu theo tỷ lệ `hhngt_gt / hoa_hong_ncc`.
 */
export function co_so_hoa_hong(p: {
  phieu: readonly PhieuTinhHoaHong[];
  don: ReadonlyMap<string, DonCoNgt>;
  /** Mã phiếu → mã bảng đã chốt. */
  da_chot: ReadonlyMap<string, string>;
  tu?: string | null;
  den?: string | null;
}): KhoanHoaHong[] {
  const tu = p.tu || '';
  const den = p.den || '';
  const ra: KhoanHoaHong[] = [];
  for (const t of p.phieu) {
    const d = t.don ? p.don.get(t.don) : undefined;
    if (!d) continue;
    const ngay = (t.ngay ?? '').slice(0, 10);
    if ((tu && ngay < tu) || (den && ngay > den)) continue;
    const dau = t.loai === 'chi' ? -1 : 1;
    const chung = {
      phieu: t.ma,
      don: t.don!,
      ngt_code: d.ngt_code,
      khach: d.khach,
      ngay: t.ngay,
      da_chot: p.da_chot.get(t.ma) ?? null,
    };
    if (t.khoan_muc === KHOAN_MUC_HOA_HONG_GT && t.doi_tuong === 'doi_tac') {
      if (d.hoa_hong_ncc > 0 && d.hhngt_gt > 0) {
        ra.push({
          ...chung,
          co_so: dau * (t.so_tien || 0),
          ty_le: Math.round((d.hhngt_gt / d.hoa_hong_ncc) * 1000) / 10,
          hoa_hong: tron((dau * (t.so_tien || 0) * d.hhngt_gt) / d.hoa_hong_ncc),
          phan_ncc: true,
        });
      }
      continue;
    }
    if (t.doi_tuong && t.doi_tuong !== 'khach_hang') continue;
    const co_so =
      d.tong_tien > 0 ? tron((dau * (t.so_tien || 0) * d.tong_tien_hang) / d.tong_tien) : 0;
    ra.push({
      ...chung,
      co_so,
      ty_le: d.ty_le_hh || 0,
      hoa_hong: tron((co_so * (d.ty_le_hh || 0)) / 100),
      phan_ncc: false,
    });
  }
  return ra;
}

export interface BangHoaHong {
  ngt_code: string;
  so_don: number;
  doanh_thu_da_thu: number;
  so_tien_tinh: number;
  dieu_chinh: number;
  so_tien: number;
  khoan: KhoanHoaHong[];
}

/**
 * `hh_close_`: gom khoản chưa chốt thành một dòng mỗi người. Điều chỉnh chỉ áp khi chốt riêng một người. Tổng bằng
 * 0 và không điều chỉnh thì bỏ (khoản còn lại chưa chốt). Tổng âm (hoàn tiền sau khi chốt) vẫn tạo dòng, như hệ cũ.
 */
export function gom_chot_hoa_hong(p: {
  khoan: readonly KhoanHoaHong[];
  ngt_code?: string | null;
  dieu_chinh?: number | null;
}): BangHoaHong[] {
  const theo = new Map<string, KhoanHoaHong[]>();
  for (const k of p.khoan) {
    if (k.da_chot || (p.ngt_code && k.ngt_code !== p.ngt_code)) continue;
    theo.set(k.ngt_code, [...(theo.get(k.ngt_code) ?? []), k]);
  }
  const ra: BangHoaHong[] = [];
  for (const [ngt_code, ds] of theo) {
    const tinh = ds.reduce((a, b) => a + b.hoa_hong, 0);
    const dc = p.ngt_code ? Math.round(p.dieu_chinh || 0) : 0;
    if (!tinh && !dc) continue;
    ra.push({
      ngt_code,
      so_don: new Set(ds.map((k) => k.don)).size,
      doanh_thu_da_thu: ds.reduce((a, b) => a + b.co_so, 0),
      so_tien_tinh: tinh,
      dieu_chinh: dc,
      so_tien: tinh + dc,
      khoan: ds,
    });
  }
  if (!ra.length) {
    throw new LoiNghiepVu(
      'khong_co_khoan_chot',
      'Không có khoản thu nào chưa chốt hoa hồng trong kỳ này.',
    );
  }
  return ra;
}

/** `hh_adjust_`, `hh_pay_`, `hh_delete_`: dòng đã chi thì không sửa, không chi lại, không hủy. */
export function kiem_hoa_hong_chua_chi(trang_thai: string | null): void {
  if (trang_thai === 'da_chi') {
    throw new LoiNghiepVu('hoa_hong_da_chi', 'Hoa hồng đã chi, không sửa được.');
  }
}

/** `lk_ngtByPhone_`: người giới thiệu cùng SĐT chưa gắn người liên hệ khác. */
export function tim_ngt_theo_sdt<T extends { code: string; sdt: string | null }>(
  ds: readonly T[],
  da_gan: ReadonlySet<string>,
  sdt: string | null | undefined,
): T | null {
  const k = khoa_sdt(sdt);
  if (!k) return null;
  return ds.find((n) => khoa_sdt(n.sdt) === k && !da_gan.has(n.code)) ?? null;
}
