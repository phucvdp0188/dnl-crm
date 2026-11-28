import {
  MA_QUYEN,
  MA_TRAN_MAC_DINH,
  MA_VAI_TRO,
  MO_TA_QUYEN,
  THUOC_TINH_VAI_TRO,
  VAI_TRO,
  type MaQuyen,
  type MaVaiTro,
} from '@dnl/domain';
import { eq, inArray, sql } from 'drizzle-orm';
import type { Db } from './client.js';
import { permissions, rolePermissions, roles } from './schema/index.js';

export interface SeedResult {
  newRoles: MaVaiTro[];
  newPermissions: MaQuyen[];
  grantsAdded: number;
}

/**
 * Seed vai trò, mã quyền và ma trận mặc định. Chạy lại an toàn.
 * Như `Setup.js:nangCapDuLieu_`: chỉ thêm quyền mặc định cho vai trò hoặc mã quyền **mới**,
 * nên không ghi đè thay đổi mà Admin đã làm trên ma trận.
 */
export async function seedRbac(db: Db): Promise<SeedResult> {
  return db.transaction(async (tx) => {
    // Khóa để hai tiến trình seed không chạy chồng nhau.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext('dnl:seed-rbac'))`);

    const existingRoles = new Set(
      (await tx.select({ code: roles.code }).from(roles)).map((r) => r.code),
    );
    const newRoles = MA_VAI_TRO.filter((c) => !existingRoles.has(c));
    for (const code of MA_VAI_TRO) {
      const values = {
        code,
        ten: VAI_TRO[code],
        actorType: THUOC_TINH_VAI_TRO[code].loai,
        phamVi: THUOC_TINH_VAI_TRO[code].pham_vi,
      };
      await tx
        .insert(roles)
        .values(values)
        .onConflictDoUpdate({
          target: roles.code,
          set: { ten: values.ten, actorType: values.actorType, phamVi: values.phamVi },
        });
    }

    const existingPerms = new Set(
      (await tx.select({ code: permissions.code }).from(permissions)).map((p) => p.code),
    );
    const newPermissions = MA_QUYEN.filter((c) => !existingPerms.has(c));
    for (const code of MA_QUYEN) {
      await tx
        .insert(permissions)
        .values({ code, moTa: MO_TA_QUYEN[code] })
        .onConflictDoUpdate({ target: permissions.code, set: { moTa: MO_TA_QUYEN[code] } });
    }

    const roleIds = new Map(
      (await tx.select({ id: roles.id, code: roles.code }).from(roles)).map((r) => [r.code, r.id]),
    );
    const grants: { roleId: number; permissionCode: string }[] = [];
    for (const role of MA_VAI_TRO) {
      const roleId = roleIds.get(role)!;
      const isNewRole = newRoles.includes(role);
      for (const perm of MA_TRAN_MAC_DINH[role]) {
        if (isNewRole || newPermissions.includes(perm))
          grants.push({ roleId, permissionCode: perm });
      }
    }
    if (grants.length > 0) {
      await tx.insert(rolePermissions).values(grants).onConflictDoNothing();
    }

    return { newRoles, newPermissions, grantsAdded: grants.length };
  });
}

export async function roleIdByCode(db: Db, code: MaVaiTro): Promise<number> {
  const [row] = await db.select({ id: roles.id }).from(roles).where(eq(roles.code, code));
  if (!row) throw new Error(`Chưa seed vai trò ${code}`);
  return row.id;
}

export async function permissionsOfRoles(db: Db, roleIdList: number[]) {
  return db
    .select({ roleId: rolePermissions.roleId, code: rolePermissions.permissionCode })
    .from(rolePermissions)
    .where(inArray(rolePermissions.roleId, roleIdList));
}
