/**
 * Dữ liệu chung của theo dõi nhập liệu PMKT (`BangViec.js:pm_khach_`, `pm_tasks_`, `pm_lockMap_`): khách kế
 * toán trong phạm vi, việc nhập liệu đại diện của từng (khách, tháng) và bản ghi khóa sổ. Ba tab và lịch sử
 * đọc từ đây nên một (khách, tháng) giống nhau ở mọi nơi.
 */
import {
  chon_viec_nhap_lieu,
  loai_khach_bang_viec,
  type BanGhiKhoa,
  type ViecPmkt,
} from '@dnl/domain';
import { and, asc, eq, inArray, isNull, sql, type SQL } from 'drizzle-orm';
import type { UserActor } from '../auth/actor.js';
import { cauHinhCuaKy, gioVn, mauChoBang } from '../bang-viec/du-lieu-thang.js';
import { danhMucDichVu, khachTrongPhamVi, mangCuaActor } from '../common/chung.js';
import { chiNhanVien } from '../common/du-lieu.js';
import type { DbOrTx } from '../db/client.js';
import { congViec, khachHang, khDichVu, khoaSo, mauCongViec } from '../db/schema/index.js';
import type { ScopeService } from '../scope/scope.service.js';

export type ViecRow = typeof congViec.$inferSelect;
export type KhoaRow = typeof khoaSo.$inferSelect;

export interface KhachPmkt {
  id: string;
  code: string;
  ten: string;
  mst: string | null;
  linh_vuc: string | null;
  nv_phu_trach: string | null;
  trang_thai: string | null;
}

export interface MucLichSu {
  at: string;
  u?: string | null;
  hd: string;
  ly?: string | null;
}

export const lichSuDuyet = (x: unknown): MucLichSu[] =>
  Array.isArray(x) ? (x as MucLichSu[]) : [];

export const khoaO = (kh: string, ky: string) => `${kh}|${ky}`;

export const cuoiThang = (ky: string) =>
  new Date(Date.UTC(Number(ky.slice(0, 4)), Number(ky.slice(5)), 0)).toISOString().slice(0, 10);

export const viecPmkt = (v: ViecRow): ViecPmkt => ({
  trang_thai: v.trangThai ?? '',
  han: v.hanXuLy,
  tien_do: v.tienDo === null ? null : Number(v.tienDo),
  ngay_gui_duyet: v.ngayGuiDuyet ? gioVn(v.ngayGuiDuyet.toISOString()) : null,
  ngay_hoan_thanh: v.ngayHoanThanh,
  ngay_duyet: v.ngayDuyet ? gioVn(v.ngayDuyet.toISOString()) : null,
  hanh_dong_cuoi: lichSuDuyet(v.lichSuDuyet).at(-1)?.hd ?? null,
  nguoi_thuc_hien: v.nguoiThucHien,
  so_lan_tra_lai: v.soLanTraLai ?? 0,
});

export const banGhiKhoa = (k: KhoaRow | undefined): BanGhiKhoa | null =>
  k
    ? {
        trang_thai: k.trangThai === 'da_khoa' ? 'da_khoa' : 'da_mo_khoa',
        ngay_khoa: k.ngayKhoa ? gioVn(k.ngayKhoa.toISOString()) : null,
      }
    : null;

/** Khách trong phạm vi. Tài khoản chỉ mảng Pháp lý không thấy, như hồ sơ chứng từ (`Auth.js:433`). */
export async function khachTrongPham(
  tx: DbOrTx,
  scope: ScopeService,
  actor: UserActor,
  them?: SQL,
): Promise<KhachPmkt[]> {
  chiNhanVien(actor);
  if (mangCuaActor(actor) === 'phap_ly') return [];
  const rows = await tx
    .select({
      id: khachHang.id,
      code: khachHang.code,
      ten: khachHang.tenDn,
      mst: khachHang.mst,
      linh_vuc: khachHang.linhVuc,
      nv_phu_trach: khachHang.nvPhuTrach,
      trang_thai: khachHang.trangThai,
    })
    .from(khachHang)
    .where(and(khachTrongPhamVi(scope, actor), them));
  return rows.map((r) => ({ ...r, ten: r.ten ?? '' }));
}

/** Mã mẫu nhập liệu theo cấu hình Bảng việc của từng kỳ. */
async function mauTheoKy(tx: DbOrTx, kys: readonly string[]): Promise<Map<string, string>> {
  const mau = await mauChoBang(tx);
  const out = new Map<string, string>();
  for (const ky of kys) {
    const { cfg } = await cauHinhCuaKy(tx, ky, mau);
    if (cfg.pmkt_mau) out.set(ky, cfg.pmkt_mau);
  }
  return out;
}

/** Việc nhập liệu đại diện của mỗi (khách, tháng) trong số việc thỏa `loc`. */
export async function viecNhapLieu(
  tx: DbOrTx,
  khIds: readonly string[],
  loc: SQL,
): Promise<Map<string, ViecRow>> {
  if (!khIds.length) return new Map();
  const ds = await tx
    .select({ v: congViec, ma: mauCongViec.code })
    .from(congViec)
    .innerJoin(mauCongViec, eq(mauCongViec.id, congViec.mauCongViecId))
    .where(
      and(
        isNull(congViec.deletedAt),
        eq(congViec.luuTru, false),
        eq(congViec.loai, 'dinh_ky'),
        sql`${congViec.ky} ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'`,
        inArray(congViec.khachHangId, [...khIds]),
        loc,
      ),
    )
    .orderBy(asc(congViec.code));
  const mau = await mauTheoKy(tx, [...new Set(ds.map((d) => d.v.ky!))]);
  const theoO = new Map<string, (ViecRow & { trang_thai: string })[]>();
  for (const { v, ma } of ds) {
    if (mau.get(v.ky!) !== ma) continue;
    const k = khoaO(v.khachHangId!, v.ky!);
    theoO.set(k, [...(theoO.get(k) ?? []), { ...v, trang_thai: v.trangThai ?? '' }]);
  }
  return new Map([...theoO].map(([k, a]) => [k, chon_viec_nhap_lieu(a)!]));
}

export async function khoaTheoO(
  tx: DbOrTx,
  khIds: readonly string[],
  kys: readonly string[],
): Promise<Map<string, KhoaRow>> {
  const ds =
    khIds.length && kys.length
      ? await tx
          .select()
          .from(khoaSo)
          .where(
            and(
              inArray(khoaSo.khachHangId, [...khIds]),
              inArray(khoaSo.ky, [...kys]),
              isNull(khoaSo.deletedAt),
            ),
          )
      : [];
  return new Map(ds.map((k) => [khoaO(k.khachHangId, k.ky), k]));
}

/**
 * `pm_khach_`: khách có việc nhập liệu trong khoảng, hoặc đang hợp tác và đang dùng dịch vụ kế toán ở tháng
 * cuối khoảng. `nv`: khách người đó phụ trách hoặc có việc nhập liệu giao cho người đó.
 */
export async function khachKeToan(
  tx: DbOrTx,
  scope: ScopeService,
  actor: UserActor,
  kys: readonly string[],
  nv?: string,
) {
  const tat_ca = await khachTrongPham(tx, scope, actor);
  const ids = tat_ca.map((k) => k.id);
  const viec = await viecNhapLieu(tx, ids, inArray(congViec.ky, [...kys]));
  const dv = ids.length
    ? await tx
        .select()
        .from(khDichVu)
        .where(and(inArray(khDichVu.khachHangId, ids), isNull(khDichVu.deletedAt)))
    : [];
  const danhMuc = await danhMucDichVu(
    tx,
    dv.map((d) => d.maDv),
  );
  const cuoi = cuoiThang(kys.at(-1)!);
  const khach = tat_ca.filter((k) => {
    const cua = kys.flatMap((ky) => viec.get(khoaO(k.id, ky)) ?? []);
    if (nv && k.nv_phu_trach !== nv && !cua.some((v) => v.nguoiThucHien === nv)) return false;
    if (cua.length) return true;
    const dichVu = dv
      .filter((d) => d.khachHangId === k.id)
      .map((d) => ({
        ma_dv: d.maDv,
        trang_thai: d.trangThai,
        tu_ngay: d.tuNgay,
        den_ngay: d.denNgay,
        nhom_dv: danhMuc.get(d.maDv)?.nhom ?? null,
      }));
    return loai_khach_bang_viec(k.trang_thai, dichVu, cuoi) === 'kt';
  });
  khach.sort((a, b) => a.ten.localeCompare(b.ten, 'vi'));
  return { khach, viec };
}
