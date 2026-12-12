/**
 * Phần dùng chung của gia hạn dịch vụ có thời hạn và chữ ký số (S18, việc 2.2).
 * "Gia hạn" ở hệ mới đã là gia hạn thanh toán (`fin.gia_han_tt`): ở đây dùng `chu_ky_so`, `dich_vu_co_han`.
 * Quy tắc thuần nằm ở `@dnl/domain` (`gia-han-dich-vu.ts`).
 */
import { CKS_LICH_SU_TOI_DA, ENUM_NGHIEP_VU, ngay_viet_nam } from '@dnl/domain';
import { inArray } from 'drizzle-orm';
import { z } from 'zod';
import type { DbOrTx } from '../db/client.js';
import { khachHang } from '../db/schema/index.js';
import { iso } from '../common/chung.js';

const E = ENUM_NGHIEP_VU;

export const maTtLh = E.TT_LH.ma as [string, ...string[]];

/** Dòng lịch sử gia hạn một chữ ký số (JSON như hệ cũ, tối đa 30 mục). */
export interface MucLichSu {
  luc?: string;
  nguon?: string;
  tu?: string;
  den?: string;
  goi?: string;
  serial?: string;
  ncc?: string;
  nguoi?: string;
  [khoa: string]: unknown;
}

/** `cks_hist_`: chuỗi JSON hỏng, không phải mảng → rỗng. */
export function docLichSu(raw: unknown): MucLichSu[] {
  let v = raw;
  if (typeof v === 'string') {
    try {
      v = JSON.parse(v);
    } catch {
      return [];
    }
  }
  return Array.isArray(v)
    ? v.filter((x): x is MucLichSu => !!x && typeof x === 'object' && !Array.isArray(x))
    : [];
}

export const themLichSu = (cu: unknown, muc: MucLichSu): MucLichSu[] =>
  [...docLichSu(cu), muc].slice(-CKS_LICH_SU_TOI_DA);

/** `dd/MM`, như dòng ghi chú của `gh_mark_`. */
const ngayThang = (d: string) => d.slice(5).split('-').reverse().join('/');

/** Nối một dòng vào ghi chú (`gh_mark_`): `dd/MM Tên: nội dung`. */
export function noiGhiChu(
  cu: string | null,
  hoTen: string,
  noiDung: string,
  homNay = ngay_viet_nam(),
) {
  return `${cu ? cu + '\n' : ''}${ngayThang(homNay)} ${hoTen}: ${noiDung}`.slice(0, 4000);
}

export interface KhachTom {
  id: string;
  code: string;
  ten_dn: string | null;
  mst: string | null;
  sdt: string | null;
  email: string | null;
  nguoi_dai_dien: string | null;
  nv_phu_trach: string | null;
  trang_thai: string | null;
}

export async function khachTheoId(
  tx: DbOrTx,
  ids: readonly (string | null)[],
): Promise<Map<string, KhachTom>> {
  const ds = [...new Set(ids.filter((x): x is string => !!x))];
  if (!ds.length) return new Map();
  const rows = await tx
    .select({
      id: khachHang.id,
      code: khachHang.code,
      ten_dn: khachHang.tenDn,
      mst: khachHang.mst,
      sdt: khachHang.sdt,
      email: khachHang.email,
      nguoi_dai_dien: khachHang.nguoiDaiDien,
      nv_phu_trach: khachHang.nvPhuTrach,
      trang_thai: khachHang.trangThai,
    })
    .from(khachHang)
    .where(inArray(khachHang.id, ds));
  return new Map(rows.map((r) => [r.id, r]));
}

export const thoiDiem = iso;

/** Ngày hiện tại theo giờ Việt Nam. */
export const homNay = () => ngay_viet_nam();

export const KenhNhac = z.string().trim().min(1).max(50);
