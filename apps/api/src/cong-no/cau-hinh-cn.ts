/**
 * Cài đặt của đối chiếu, nhắc nợ, rủi ro nợ (ADR-007 mục 3.9), tên giữ như hệ cũ trong `sys.cai_dat`:
 * `NhacNo_CauHinh`, `RuiRoNo_CauHinh` (JSON), `DC_HanXacNhanNgay`.
 * Hai cấu hình JSON qua `doc_cau_hinh_*` của domain: giá trị sai → mặc định của hệ cũ.
 */
import {
  doc_cau_hinh_nhac_no,
  doc_cau_hinh_rui_ro,
  type CauHinhNhacNo,
  type CauHinhRuiRo,
  type MaQuyen,
} from '@dnl/domain';
import { and, eq, isNull } from 'drizzle-orm';
import { caiDatChu } from '../common/du-lieu.js';
import type { UserActor } from '../auth/actor.js';
import type { DbOrTx } from '../db/client.js';
import { caiDat, rolePermissions, roles, users } from '../db/schema/index.js';
import { ProblemError } from '../common/problem.js';
import { mangCuaActor } from '../common/chung.js';

export const CAI_DAT_NHAC_NO = 'NhacNo_CauHinh';
export const CAI_DAT_RUI_RO = 'RuiRoNo_CauHinh';

export const docCauHinhNhacNo = async (tx: DbOrTx): Promise<CauHinhNhacNo> =>
  doc_cau_hinh_nhac_no(await caiDatChu(tx, CAI_DAT_NHAC_NO));

export const docCauHinhRuiRo = async (tx: DbOrTx): Promise<CauHinhRuiRo> =>
  doc_cau_hinh_rui_ro(await caiDatChu(tx, CAI_DAT_RUI_RO));

/** `DC_HanXacNhanNgay`: số ngày link xác nhận còn dùng được (mặc định 30, Q12). */
export async function hanXacNhanDoiChieuNgay(tx: DbOrTx): Promise<number> {
  const n = Math.trunc(Number(await caiDatChu(tx, 'DC_HanXacNhanNgay', '30')));
  return Number.isFinite(n) && n > 0 && n <= 365 ? n : 30;
}

/** Ghi (thêm hoặc sửa) một cài đặt dạng chuỗi; trả giá trị cũ. */
export async function ghiCaiDat(
  tx: DbOrTx,
  ten: string,
  giaTri: string,
  nguoi: string,
): Promise<string> {
  const [cu] = await tx
    .select()
    .from(caiDat)
    .where(and(eq(caiDat.ten, ten), isNull(caiDat.deletedAt)))
    .for('update');
  if (cu) {
    await tx
      .update(caiDat)
      .set({ giaTri, version: cu.version + 1, updatedAt: new Date(), updatedBy: nguoi })
      .where(eq(caiDat.id, cu.id));
    return cu.giaTri;
  }
  await tx
    .insert(caiDat)
    .values({ code: ten, ten, giaTri, createdBy: nguoi, updatedBy: nguoi })
    .onConflictDoNothing();
  return '';
}

/** Nhân viên đang hoạt động có mã quyền (thay `rr_isMgr_` viết cứng vai trò, Q13). */
export async function nguoiCoQuyen(tx: DbOrTx, ma: MaQuyen): Promise<string[]> {
  const rows = await tx
    .select({ id: users.id })
    .from(users)
    .innerJoin(roles, eq(roles.id, users.roleId))
    .innerJoin(rolePermissions, eq(rolePermissions.roleId, roles.id))
    .where(
      and(
        eq(rolePermissions.permissionCode, ma),
        isNull(users.deletedAt),
        eq(users.status, 'hoat_dong'),
        eq(roles.actorType, 'staff'),
      ),
    )
    .orderBy(users.id);
  return rows.map((r) => r.id);
}

/**
 * Biên bản, nhắc nợ, hồ sơ rủi ro là ảnh chụp toàn bộ công nợ của khách, nên người bị giới hạn
 * mảng nghiệp vụ không dùng được (không để lộ chéo mảng như `mangCongNo` ở lát c).
 */
export function canMangTatCa(actor: UserActor): void {
  if (mangCuaActor(actor) !== null) {
    throw new ProblemError(
      403,
      'can_mang_tat_ca',
      'Chức năng này tổng hợp mọi mảng của khách nên chỉ dành cho tài khoản không giới hạn mảng.',
    );
  }
}
