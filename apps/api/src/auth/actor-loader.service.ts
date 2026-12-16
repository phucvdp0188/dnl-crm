import { Inject, Injectable } from '@nestjs/common';
import { la_ma_quyen, quyen_hieu_luc, type MaQuyen, type MaVaiTro } from '@dnl/domain';
import { and, eq, isNull } from 'drizzle-orm';
import { DB, type Db, type DbOrTx } from '../db/client.js';
import { rolePermissions, roles, userPermissions, users } from '../db/schema/index.js';
import type { UserActor } from './actor.js';

const userColumns = {
  id: users.id,
  code: users.code,
  username: users.username,
  hoTen: users.hoTen,
  email: users.email,
  status: users.status,
  roleId: users.roleId,
  roleCode: roles.code,
  roleName: roles.ten,
  actorType: roles.actorType,
  phamVi: roles.phamVi,
  mang: users.mang,
  khachHangId: users.khachHangId,
  doiTacId: users.doiTacId,
  mustChangePassword: users.mustChangePassword,
  sessionVersion: users.sessionVersion,
  passwordHash: users.passwordHash,
  passwordSalt: users.passwordSalt,
  passwordAlgo: users.passwordAlgo,
};

export type UserRecord = NonNullable<Awaited<ReturnType<ActorLoader['findById']>>>;

/** Nạp người dùng (bỏ qua người đã xóa mềm), vai trò và quyền từ DB. Quyền lấy từ `role_permissions`, không có ngoại lệ cho Admin; nhân viên có thể được cấp thêm hoặc thu hồi riêng (`user_permissions`). */
@Injectable()
export class ActorLoader {
  constructor(@Inject(DB) private readonly db: Db) {}

  async findByUsername(username: string, tx: DbOrTx = this.db) {
    const [row] = await tx
      .select(userColumns)
      .from(users)
      .innerJoin(roles, eq(roles.id, users.roleId))
      .where(and(eq(users.username, username), isNull(users.deletedAt)));
    return row;
  }

  async findById(id: string, tx: DbOrTx = this.db) {
    const [row] = await tx
      .select(userColumns)
      .from(users)
      .innerJoin(roles, eq(roles.id, users.roleId))
      .where(and(eq(users.id, id), isNull(users.deletedAt)));
    return row;
  }

  async permissionsOfRole(roleId: number, tx: DbOrTx = this.db): Promise<Set<MaQuyen>> {
    const rows = await tx
      .select({ code: rolePermissions.permissionCode })
      .from(rolePermissions)
      .where(eq(rolePermissions.roleId, roleId));
    return new Set(rows.map((r) => r.code).filter(la_ma_quyen));
  }

  /** Ghi đè quyền của riêng một tài khoản. */
  async overridesOfUser(userId: string, tx: DbOrTx = this.db) {
    return tx
      .select({ ma: userPermissions.permissionCode, hieu_luc: userPermissions.hieuLuc })
      .from(userPermissions)
      .where(eq(userPermissions.userId, userId));
  }

  async toActor(row: UserRecord, tx: DbOrTx = this.db): Promise<UserActor> {
    const theoVaiTro = await this.permissionsOfRole(row.roleId, tx);
    // Đổi tài khoản sang khách hay nhà cung cấp thì ghi đè cũ không còn hiệu lực.
    const permissions =
      row.actorType === 'staff'
        ? quyen_hieu_luc(theoVaiTro, await this.overridesOfUser(row.id, tx))
        : theoVaiTro;
    return {
      kind: 'user',
      id: row.id,
      code: row.code,
      username: row.username,
      hoTen: row.hoTen,
      email: row.email,
      roleId: row.roleId,
      roleCode: row.roleCode as MaVaiTro,
      roleName: row.roleName,
      actorType: row.actorType,
      phamVi: row.phamVi,
      mang: row.mang,
      khachHangId: row.khachHangId,
      doiTacId: row.doiTacId,
      mustChangePassword: row.mustChangePassword,
      sessionVersion: row.sessionVersion,
      permissions,
    };
  }

  /** Actor cho một access token: null nếu user không còn, bị khóa, hoặc phiên bản phiên đã đổi. */
  async loadActive(id: string, sessionVersion: number): Promise<UserActor | null> {
    const row = await this.findById(id);
    if (!row || row.status !== 'hoat_dong' || row.sessionVersion !== sessionVersion) return null;
    return this.toActor(row);
  }
}
