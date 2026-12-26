/** Người gọi, phạm vi và khóa ghi dùng chung cho lương, thù lao, KPI (ADR-004). */
import { duoc_xem_phieu, type NguoiThaoTacKpi } from '@dnl/domain';
import { can, type UserActor } from '../auth/actor.js';
import { khoaGhi } from '../common/chung.js';
import { chiNhanVien } from '../common/du-lieu.js';
import { ProblemError } from '../common/problem.js';
import type { DbOrTx } from '../db/client.js';
import type { ScopeService } from '../scope/scope.service.js';
import type { NguoiDung, SoNguoi } from './du-lieu.js';

export interface NguoiGoi extends NguoiThaoTacKpi {
  uuid: string;
}

/** Người gọi theo dạng domain: id là mã, `pham_vi` là mã của chính mình và cấp dưới (`scopeUsers_`). */
export async function nguoiGoi(
  scope: ScopeService,
  tx: DbOrTx,
  actor: UserActor,
  so: SoNguoi,
): Promise<NguoiGoi> {
  chiNhanVien(actor);
  const ids = await scope.userIdsInScope(actor, tx);
  return {
    uuid: actor.id,
    id: actor.code,
    la_admin: actor.roleCode === 'AD',
    kpi_xem: can(actor, 'KPI_XEM'),
    kpi_chot: can(actor, 'KPI_CHOT'),
    cai_dat: can(actor, 'CAIDAT'),
    pham_vi: new Set(ids.flatMap((id) => so.ma(id) ?? [])),
  };
}

export const khongCoQuyen = (chi_tiet = 'Bạn không có quyền thực hiện việc này.') =>
  new ProblemError(403, 'forbidden', chi_tiet);

export const khongThay = () =>
  new ProblemError(404, 'not_found', 'Không tìm thấy nhân viên hoặc bạn không có quyền.');

/** Người được nhắc tới phải xem được; ngoài phạm vi trả như không tồn tại. */
export function nguoiDuocXem(u: NguoiGoi, so: SoNguoi, uuid: string): NguoiDung {
  const nv = so.theoUuid.get(uuid);
  if (!nv || !duoc_xem_phieu(u, nv.id)) throw khongThay();
  return nv;
}

/**
 * Người được sửa lương, chấm công, chi: có `KPI_CHOT`, trong phạm vi, và không phải chính mình (Admin thì được).
 */
export function duocQuanLyLuong(u: NguoiThaoTacKpi, ma: string): boolean {
  if (u.la_admin) return true;
  return u.kpi_chot && ma !== u.id && u.pham_vi.has(ma);
}

export function kiemQuanLyLuong(u: NguoiGoi, so: SoNguoi, uuid: string): NguoiDung {
  if (!u.la_admin && !u.kpi_chot) throw khongCoQuyen();
  const nv = nguoiDuocXem(u, so, uuid);
  if (!duocQuanLyLuong(u, nv.id)) {
    throw khongCoQuyen('Bạn không sửa được lương, chấm công hay chi cho chính mình.');
  }
  return nv;
}

/** Khóa theo người, thứ tự cố định để hai lệnh chốt cả nhóm không khóa chéo. */
export async function khoaNguoi(tx: DbOrTx, uuids: readonly string[]): Promise<void> {
  for (const id of [...uuids].sort()) await khoaGhi(tx, `bang_luong.${id}`);
}

export const theoTen = (a: { ho_ten: string }, b: { ho_ten: string }) =>
  a.ho_ten.localeCompare(b.ho_ten, 'vi');

export const tomTatNguoi = (u: NguoiDung) => ({
  id: u.uuid,
  code: u.id,
  ho_ten: u.ho_ten,
  vai_tro: u.vai_tro,
  mang: u.mang,
});
