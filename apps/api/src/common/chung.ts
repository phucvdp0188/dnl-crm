/** Phần dùng chung của API liên hệ, cơ hội, khách hàng. */
import { khoa_sdt, type MangRieng, type MaVaiTro, type NhanVien } from '@dnl/domain';
import { and, eq, inArray, isNull, sql, type SQL } from 'drizzle-orm';
import type { AnyPgColumn } from 'drizzle-orm/pg-core';
import { z } from 'zod';
import type { UserActor } from '../auth/actor.js';
import { ProblemError } from './problem.js';
import type { DbOrTx } from '../db/client.js';
import { dichVu, khachHang, roles, users } from '../db/schema/index.js';
import type { CustomerColumns, ScopeService } from '../scope/scope.service.js';

export const KH_COLS: CustomerColumns = {
  id: khachHang.id,
  nvPhuTrach: khachHang.nvPhuTrach,
  truongNhom: khachHang.truongNhom,
  nvPhapLy: khachHang.nvPhapLy,
};

// ── Zod ──────────────────────────────────────────────────────────────

/** Chuỗi tùy chọn: bỏ khoảng trắng; `''` hoặc null nghĩa là xóa giá trị. */
export const text = (max = 500) =>
  z
    .string()
    .trim()
    .max(max)
    .nullable()
    .transform((v) => v || null)
    .optional();

export const uuidRef = z.uuid().nullable().optional();

export const ngay = z
  .union([z.iso.date(), z.literal(''), z.null()])
  .transform((v) => v || null)
  .optional();

export const tienVnd = z.number().int().min(0).max(999_999_999_999_999).nullable().optional();

export const maEnum = <T extends string>(ma: readonly T[]) =>
  z
    .enum(ma as [T, ...T[]])
    .nullable()
    .optional();

/** Bỏ các trường không gửi (undefined), để PATCH chỉ ghi trường có trong body. */
export function daGui<T extends object>(obj: T): Partial<T> {
  return Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== undefined)) as Partial<T>;
}

export function parseId(id: string): string {
  if (!z.uuid().safeParse(id).success) throw notFound();
  return id;
}

export const notFound = (detail = 'Không tìm thấy hoặc bạn không có quyền.') =>
  new ProblemError(404, 'not_found', detail);

export const outOfScope = (detail: string) => new ProblemError(403, 'out_of_scope', detail);

export const invalid = (detail: string) => new ProblemError(400, 'validation', detail);

// ── SQL ──────────────────────────────────────────────────────────────

/** `%q%` đã thoát ký tự đại diện, cho ILIKE. */
export const like = (q: string) => `%${q.replace(/[\\%_]/g, '\\$&')}%`;

/** Cùng quy tắc với `khoa_sdt` (`Leads.js:phoneKey_`), tính trong Postgres. */
export function khoaSdtSql(col: AnyPgColumn): SQL {
  const so = sql`regexp_replace(split_part(translate(coalesce(${col}, ''), ';/', ',,'), ',', 1), '\\D', '', 'g')`;
  return sql`(case when ${so} like '84%' and length(${so}) >= 11 then '0' || substr(${so}, 3) else ${so} end)`;
}

export const khoaSdtHopLe = (sdt: string | null | undefined) => khoa_sdt(sdt) || null;

/** Khóa theo tên đến hết transaction: tuần tự hóa việc kiểm trùng rồi ghi (SĐT, MST). */
export type TenKhoa =
  | 'lien_he.sdt'
  /** Một lần chốt hoặc hủy chốt hoa hồng một lúc. */
  | 'hoa_hong.chot'
  /** Một lead website một lúc (`Web.js` `withLock_`), để cùng `ref` không tạo hai cơ hội. */
  | 'web.lead'
  | 'khach_hang.mst'
  | 'hop_dong.so'
  | 'jobs.daily'
  | 'jobs.daily.nhac_bao_cao_nv'
  /** Lập một báo cáo công việc của một nhân viên một lúc; mã trùng kỳ kiểm rồi mới ghi. */
  | `bao_cao_nv.${string}`
  | 'mau_ban_giao'
  | 'tin_di.han_muc'
  /** Đọc số đã chi ZNS rồi xếp tin (`tich-hop/zns/so-zns.ts`). */
  | 'zns.ngan_sach'
  | 'nguoi_dung'
  | 'cai_dat.phan_mang'
  | 'cai_dat.dich_vu'
  | 'cai_dat.cong_tac_job'
  | 'cai_dat.khao_sat'
  | 'cai_dat.huong_dan'
  | 'cai_dat.mau_du_an'
  | 'cai_dat.bao_hiem'
  | 'danh_muc.to_khai_xml'
  | 'mau_cong_viec.thong_bao_nop'
  /** Lập phí tháng (thủ công và job): một lệnh lập một lúc. */
  | 'cong_no.lap'
  | 'jobs.daily.lap_cong_no'
  | 'jobs.daily.nhac_no'
  | 'jobs.daily.rui_ro_no'
  | 'jobs.daily.nhac_gia_han'
  | 'jobs.daily.giu_ket_noi'
  /** Thông báo "khách sắp mất Zalo": một vòng nền một lúc, mỗi ngày một lần. */
  | 'zalo.sap_mat'
  | 'jobs.daily.nhac_hddt'
  /** Kiểm trùng rồi ghi nợ thuế, nợ bảo hiểm, gói HĐĐT của một khách. */
  | `ho_so.${string}`
  /** Sinh việc định kỳ (thủ công và job): một lệnh một lúc. */
  | 'viec_dinh_ky.sinh'
  /** Cờ sinh hồ sơ chứng từ chỉ nằm ở một mẫu việc. */
  | 'mau_cong_viec.ho_so'
  | 'sys.he_thong_tk'
  /** Màn cài đặt: kiểm trùng rồi ghi. */
  | 'ngay_le'
  | 'quy_trinh_duyet'
  | 'cau_hinh_bang_viec'
  /** Một hồ sơ rủi ro nợ của một khách (tạo, đồng bộ, quyết định). */
  | `rui_ro.${string}`
  /** Thay cả nhóm khung bậc thang của một mã dịch vụ. */
  | `bac_thang.${string}`
  /** Khóa sổ một (khách, tháng) và sửa việc nhập liệu của tháng đó (`<khách>|<YYYY-MM>`). */
  | `khoa_so.${string}`
  /** Tiếp nhận chứng từ và báo khách của một khách. */
  | `nhan_ct.${string}`
  /** Lương, KPI đã chốt của một người (`sys.users.id`): chốt, điều chỉnh, chi, mở lại. */
  | `bang_luong.${string}`
  /** Đổi cả bộ cấu hình lương hoặc mức thưởng. */
  | 'cau_hinh_luong'
  /** Chốt điểm Bảng việc của một tháng. */
  | `diem_bang_viec.${string}`;

export async function khoaGhi(tx: DbOrTx, ten: TenKhoa): Promise<void> {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${ten}))`);
}

// ── Người dùng ───────────────────────────────────────────────────────

/** `Auth.js:mang_`: chỉ nhân viên không phải Admin mới bị giới hạn theo mảng. */
export function mangCua(u: { vai_tro: MaVaiTro; mang: string }): MangRieng | null {
  if (u.vai_tro === 'AD' || u.vai_tro === 'KH' || u.vai_tro === 'NCC') return null;
  return u.mang === 'ke_toan' || u.mang === 'phap_ly' ? u.mang : null;
}

export const mangCuaActor = (a: UserActor) => mangCua({ vai_tro: a.roleCode, mang: a.mang });

async function docNhanVien(tx: DbOrTx, id: string) {
  const [u] = await tx
    .select({
      id: users.id,
      ho_ten: users.hoTen,
      vai_tro: roles.code,
      loai: roles.actorType,
      mang: users.mang,
      quan_ly: users.quanLyTrucTiep,
    })
    .from(users)
    .innerJoin(roles, eq(roles.id, users.roleId))
    .where(and(eq(users.id, id), isNull(users.deletedAt)));
  return u;
}

function nhanVien(u: NonNullable<Awaited<ReturnType<typeof docNhanVien>>>): NhanVien {
  const vai_tro = u.vai_tro as MaVaiTro;
  return {
    id: u.id,
    ho_ten: u.ho_ten,
    vai_tro,
    mang: mangCua({ vai_tro, mang: u.mang }),
    quan_ly: u.quan_ly,
  };
}

/** Người được gán phụ trách phải là nhân viên chưa bị xóa (`kh_checkStaff_`, `isStaff_`). */
export async function layNhanVien(tx: DbOrTx, id: string, vaiTro: string): Promise<NhanVien> {
  const u = await docNhanVien(tx, id);
  if (!u || u.loai !== 'staff') throw invalid(`${vaiTro} không hợp lệ.`);
  return nhanVien(u);
}

export async function timNhanVien(tx: DbOrTx, id: string): Promise<NhanVien | null> {
  const u = await docNhanVien(tx, id);
  return u && u.loai === 'staff' ? nhanVien(u) : null;
}

export async function tenNguoiDung(
  tx: DbOrTx,
  ids: readonly (string | null)[],
): Promise<(id: string | null) => string | null> {
  const ds = [...new Set(ids.filter((x): x is string => !!x))];
  const rows = ds.length
    ? await tx.select({ id: users.id, ten: users.hoTen }).from(users).where(inArray(users.id, ds))
    : [];
  const m = new Map(rows.map((r) => [r.id, r.ten]));
  return (id) => (id ? (m.get(id) ?? null) : null);
}

/**
 * Gán người phụ trách (`ch_save_`): người khác mình và khác người đang phụ trách
 * thì phải thuộc nhóm của mình (Admin: ai cũng được).
 */
export async function kiemGiaoViec(
  tx: DbOrTx,
  scope: ScopeService,
  actor: UserActor,
  moi: string,
  hienTai: string | null,
  thongBao: string,
): Promise<void> {
  if (moi === actor.id || moi === hienTai) return;
  await layNhanVien(tx, moi, 'Người phụ trách');
  const ids = await scope.userIdsInScope(actor, tx);
  if (!ids.includes(moi)) throw outOfScope(thongBao);
}

// ── Danh mục dịch vụ ─────────────────────────────────────────────────

export interface DichVuDanhMuc {
  ten: string | null;
  nhom: string | null;
  don_gia: number;
}

/** `Billing.js:dv_catalog_`: ưu tiên dòng không riêng khách, không riêng lĩnh vực. */
export async function danhMucDichVu(
  tx: DbOrTx,
  maDv: readonly string[],
): Promise<Map<string, DichVuDanhMuc>> {
  const ds = [...new Set(maDv.filter(Boolean))];
  const out = new Map<string, DichVuDanhMuc>();
  if (!ds.length) return out;
  const rows = await tx
    .select()
    .from(dichVu)
    .where(and(inArray(dichVu.maDv, ds), isNull(dichVu.deletedAt)))
    .orderBy(
      sql`(${dichVu.khachHangId} is null and ${dichVu.linhVuc} is null) desc`,
      sql`length(${dichVu.code})`,
      dichVu.code,
    );
  for (const r of rows) {
    if (!out.has(r.maDv)) {
      out.set(r.maDv, { ten: r.tenDv, nhom: r.nhomDv, don_gia: Number(r.donGia ?? 0) });
    }
  }
  return out;
}

/** Điều kiện "khách trong phạm vi và chưa xóa". */
export const khachTrongPhamVi = (scope: ScopeService, actor: UserActor) =>
  and(isNull(khachHang.deletedAt), scope.customerCondition(actor, KH_COLS))!;

export const so = (v: string | null) => (v === null ? null : Number(v));
export const iso = (v: Date | null) => (v ? v.toISOString() : null);
