import { sql } from 'drizzle-orm';
import {
  bigserial,
  boolean,
  check,
  foreignKey,
  index,
  inet,
  integer,
  jsonb,
  pgSchema,
  primaryKey,
  smallint,
  text,
  timestamp,
  uuid,
  type AnyPgColumn,
} from 'drizzle-orm/pg-core';

/**
 * Xác thực và phân quyền (ADR-004). Bảng dùng tên tiếng Anh; cột nghiệp vụ giữ tiếng Việt không dấu
 * (`ho_ten`, `quan_ly_truc_tiep`, `mang`) để khớp legacy-map.
 */
export const sys = pgSchema('sys');

export const actorType = sys.enum('actor_type', ['staff', 'customer', 'supplier']);
export const phamVi = sys.enum('pham_vi', [
  'tat_ca',
  'cay_quan_ly',
  'ban_than',
  'khach_hang',
  'khong',
]);
export const passwordAlgo = sys.enum('password_algo', [
  'legacy_sha256',
  'legacy_pbkdf2',
  'argon2id',
]);
export const userStatus = sys.enum('user_status', ['hoat_dong', 'khoa']);
export const mang = sys.enum('mang', ['tat_ca', 'ke_toan', 'phap_ly']);
export const clientKind = sys.enum('client_kind', ['web', 'mobile']);
export const auditActorType = sys.enum('audit_actor_type', ['user', 'system', 'anonymous']);

export const roles = sys.table('roles', {
  id: smallint('id').primaryKey().generatedAlwaysAsIdentity(),
  /** NV, TN, QL, AD, KH, NCC (`Config.js:ROLES`). */
  code: text('code').notNull().unique(),
  ten: text('ten').notNull(),
  actorType: actorType('actor_type').notNull(),
  phamVi: phamVi('pham_vi').notNull(),
});

export const permissions = sys.table('permissions', {
  /** Mã quyền cũ giữ nguyên (`Config.js:PERMISSIONS`). */
  code: text('code').primaryKey(),
  moTa: text('mo_ta').notNull(),
});

export const rolePermissions = sys.table(
  'role_permissions',
  {
    roleId: smallint('role_id')
      .notNull()
      .references(() => roles.id, { onDelete: 'cascade' }),
    permissionCode: text('permission_code')
      .notNull()
      .references(() => permissions.code, { onDelete: 'cascade', onUpdate: 'cascade' }),
  },
  (t) => [primaryKey({ columns: [t.roleId, t.permissionCode] })],
);

export const users = sys.table(
  'users',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    /** Mã cũ MaND (ND001…). */
    code: text('code').notNull().unique(),
    /** Luôn chữ thường (`Auth.js:auth_login_` so sánh không phân biệt hoa thường). */
    username: text('username').notNull().unique(),
    passwordHash: text('password_hash'),
    /** Chỉ dùng cho hash cũ; argon2id tự chứa salt. */
    passwordSalt: text('password_salt'),
    passwordAlgo: passwordAlgo('password_algo'),
    hoTen: text('ho_ten').notNull(),
    sdt: text('sdt'),
    email: text('email'),
    roleId: smallint('role_id')
      .notNull()
      .references(() => roles.id),
    quanLyTrucTiep: uuid('quan_ly_truc_tiep').references((): AnyPgColumn => users.id, {
      onDelete: 'set null',
    }),
    mang: mang('mang').notNull().default('tat_ca'),
    /** Tài khoản khách (MaKH). Khóa ngoại thêm ở S3 khi có crm.khach_hang. */
    khachHangId: uuid('khach_hang_id'),
    /** Tài khoản nhà cung cấp (MaDT). Khóa ngoại thêm khi có bảng đối tác. */
    doiTacId: uuid('doi_tac_id'),
    status: userStatus('status').notNull().default('hoat_dong'),
    mustChangePassword: boolean('must_change_password').notNull().default(false),
    /** Tăng khi đổi/đặt lại mật khẩu hoặc khóa: access token cũ mất hiệu lực ngay. */
    sessionVersion: integer('session_version').notNull().default(1),
    lastLoginAt: timestamp('last_login_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check('users_username_lower', sql`${t.username} = lower(${t.username})`),
    check(
      'users_password_complete',
      sql`(${t.passwordHash} is null) = (${t.passwordAlgo} is null)`,
    ),
    check('users_not_own_manager', sql`${t.quanLyTrucTiep} is distinct from ${t.id}`),
    index('users_quan_ly_truc_tiep_idx').on(t.quanLyTrucTiep),
  ],
);

export const refreshTokens = sys.table(
  'refresh_tokens',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    /** Mọi token sinh ra từ một lần đăng nhập chung một family. */
    familyId: uuid('family_id').notNull(),
    /** SHA-256 hex của token; không lưu token gốc. */
    tokenHash: text('token_hash').notNull().unique(),
    client: clientKind('client').notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    familyExpiresAt: timestamp('family_expires_at', { withTimezone: true }).notNull(),
    usedAt: timestamp('used_at', { withTimezone: true }),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    revokeReason: text('revoke_reason'),
    replacedBy: uuid('replaced_by'),
    ip: inet('ip'),
    userAgent: text('user_agent'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('refresh_tokens_user_idx').on(t.userId),
    index('refresh_tokens_family_idx').on(t.familyId),
    foreignKey({ columns: [t.replacedBy], foreignColumns: [t.id] }).onDelete('set null'),
  ],
);

/** Nhật ký chỉ ghi thêm (trigger chặn UPDATE/DELETE trong migration). Thay sheet NhatKy. */
export const auditLog = sys.table(
  'audit_log',
  {
    id: bigserial('id', { mode: 'number' }).primaryKey(),
    at: timestamp('at', { withTimezone: true }).notNull().defaultNow(),
    actorType: auditActorType('actor_type').notNull(),
    actorId: uuid('actor_id'),
    /** `username` của người dùng hoặc `system:<tên-job>`. */
    actorName: text('actor_name').notNull(),
    action: text('action').notNull(),
    entity: text('entity'),
    entityId: text('entity_id'),
    before: jsonb('before'),
    after: jsonb('after'),
    ip: inet('ip'),
    userAgent: text('user_agent'),
    requestId: text('request_id'),
  },
  (t) => [
    index('audit_log_at_idx').on(t.at),
    index('audit_log_entity_idx').on(t.entity, t.entityId),
    index('audit_log_actor_idx').on(t.actorId),
  ],
);
