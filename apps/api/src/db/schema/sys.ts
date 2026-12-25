import { sql } from 'drizzle-orm';
import {
  bigserial,
  boolean,
  date,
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
  uniqueIndex,
  bigint,
  customType,
  type AnyPgColumn,
} from 'drizzle-orm/pg-core';
import { khachHang, lienHe } from './crm.js';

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

/** Quyền cấp thêm hoặc thu hồi cho riêng một tài khoản (ADR-004, bổ sung S35). */
export const userPermissions = sys.table(
  'user_permissions',
  {
    userId: uuid('user_id')
      .notNull()
      .references((): AnyPgColumn => users.id, { onDelete: 'cascade' }),
    permissionCode: text('permission_code')
      .notNull()
      .references(() => permissions.code, { onDelete: 'cascade', onUpdate: 'cascade' }),
    hieuLuc: text('hieu_luc').notNull(),
    createdBy: uuid('created_by').references((): AnyPgColumn => users.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.permissionCode] }),
    check('user_permissions_hieu_luc', sql`${t.hieuLuc} in ('cap', 'thu_hoi')`),
  ],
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
    /** Tài khoản khách (MaKH). */
    khachHangId: uuid('khach_hang_id').references((): AnyPgColumn => khachHang.id, {
      onDelete: 'set null',
    }),
    /** Tài khoản nhà cung cấp (MaDT). Khóa ngoại thêm khi có bảng đối tác. */
    doiTacId: uuid('doi_tac_id'),
    status: userStatus('status').notNull().default('hoat_dong'),
    mustChangePassword: boolean('must_change_password').notNull().default(false),
    /** Tăng khi đổi/đặt lại mật khẩu hoặc khóa: access token cũ mất hiệu lực ngay. */
    sessionVersion: integer('session_version').notNull().default(1),
    lastLoginAt: timestamp('last_login_at', { withTimezone: true }),
    /** Khóa lạc quan khi sửa hồ sơ (khác `session_version`). */
    version: integer('version').notNull().default(1),
    /** Xóa mềm: người dùng đã xóa không đăng nhập được. */
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    createdBy: uuid('created_by').references((): AnyPgColumn => users.id, {
      onDelete: 'set null',
    }),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
    updatedBy: uuid('updated_by').references((): AnyPgColumn => users.id, {
      onDelete: 'set null',
    }),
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

/** CH_DanhMuc (trừ nhóm CaiDat) – danh mục chung theo nhóm (`E.NHOM_DM`). */
export const danhMuc = sys.table(
  'danh_muc',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    code: text('code').notNull().unique(),
    nhom: text('nhom').notNull(),
    giaTri: text('gia_tri').notNull(),
    moTa: text('mo_ta'),
    version: integer('version').notNull().default(1),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    createdBy: uuid('created_by').references((): AnyPgColumn => users.id),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
    updatedBy: uuid('updated_by').references((): AnyPgColumn => users.id),
  },
  (t) => [index('danh_muc_nhom_idx').on(t.nhom)],
);

/** CH_DanhMuc nhóm CaiDat: `GiaTri = "Ten=giá trị"` (`Db.js:setting_`). */
export const caiDat = sys.table(
  'cai_dat',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    code: text('code').notNull().unique(),
    ten: text('ten').notNull(),
    giaTri: text('gia_tri').notNull(),
    moTa: text('mo_ta'),
    version: integer('version').notNull().default(1),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    createdBy: uuid('created_by').references((): AnyPgColumn => users.id),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
    updatedBy: uuid('updated_by').references((): AnyPgColumn => users.id),
  },
  (t) => [
    uniqueIndex('cai_dat_ten_uq')
      .on(t.ten)
      .where(sql`${t.deletedAt} is null`),
  ],
);

/**
 * Chống ghi trùng khi client gửi lại POST (`Idempotency-Key`). Ghi cùng transaction với lệnh,
 * nên chỉ lệnh thành công mới có dòng. Giữ 24 giờ.
 */
export const idempotencyKey = sys.table(
  'idempotency_key',
  {
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    key: text('key').notNull(),
    /** SHA-256 của phương thức, đường dẫn và body. */
    requestHash: text('request_hash').notNull(),
    status: integer('status'),
    response: jsonb('response'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.key] }),
    index('idempotency_key_created_idx').on(t.createdAt),
  ],
);

/**
 * Bộ đếm mã nghiệp vụ, tiếp nối `seq_<bảng>` của hệ cũ (`Db.js:db_nextIds_`):
 * mã kế tiếp = tiền tố + `gia_tri_ke` đệm `do_dem` chữ số.
 */
export const codeSequence = sys.table('code_sequence', {
  bang: text('bang').primaryKey(),
  tienTo: text('tien_to').notNull(),
  doDem: integer('do_dem').notNull(),
  giaTriKe: bigint('gia_tri_ke', { mode: 'number' }).notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

/** Thông báo trong app (`Workflow.js:tb_push_`, sheet ThongBao). Không chuyển dữ liệu cũ. */
export const thongBao = sys.table(
  'thong_bao',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    code: text('code').notNull().unique(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    loai: text('loai').notNull(),
    tieuDe: text('tieu_de').notNull(),
    noiDung: text('noi_dung'),
    /** Đường dẫn tương đối của đối tượng, ví dụ `quotes/<id>`. */
    link: text('link'),
    /** Null = hệ thống. */
    nguoiGui: uuid('nguoi_gui').references(() => users.id, { onDelete: 'set null' }),
    daDocLuc: timestamp('da_doc_luc', { withTimezone: true }),
    /** Chống tạo trùng khi job chạy lại, ví dụ `ch-hen:<ngày>`. */
    khoaTrung: text('khoa_trung'),
    /** Hàng đợi push Expo (S6i): `cho` → `da_gui` | `bo_qua` | `loi`. Gửi nền, tách khỏi việc tạo thông báo. */
    pushTrangThai: text('push_trang_thai', { enum: ['cho', 'da_gui', 'bo_qua', 'loi'] })
      .notNull()
      .default('cho'),
    pushSoLan: integer('push_so_lan').notNull().default(0),
    /** Lần thử gần nhất, để lùi theo cấp số nhân khi thử lại. */
    pushLanCuoi: timestamp('push_lan_cuoi', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('thong_bao_user_idx').on(t.userId, t.code),
    index('thong_bao_push_cho_idx')
      .on(t.createdAt)
      .where(sql`${t.pushTrangThai} = 'cho'`),
    uniqueIndex('thong_bao_khoa_trung_uq').on(t.userId, t.khoaTrung),
  ],
);

/** Link công khai (ADR-004 mục 6): chỉ lưu hash của token, gắn một mục đích và hạn dùng. */
export const publicLink = sys.table(
  'public_link',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    mucDich: text('muc_dich').notNull(),
    doiTuongId: uuid('doi_tuong_id').notNull(),
    tokenHash: text('token_hash').notNull().unique(),
    /** Ngày cuối còn dùng được (giờ Việt Nam). */
    hetHan: date('het_han').notNull(),
    thuHoiLuc: timestamp('thu_hoi_luc', { withTimezone: true }),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('public_link_doi_tuong_idx').on(t.mucDich, t.doiTuongId)],
);

export const pushPlatform = sys.enum('push_platform', ['ios', 'android']);

/** Token push Expo của thiết bị mobile (S6b); gửi push ở S6i. Token là duy nhất toàn hệ. */
export const pushToken = sys.table(
  'push_token',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    token: text('token').notNull().unique(),
    platform: pushPlatform('platform').notNull(),
    deviceId: text('device_id'),
    deviceName: text('device_name'),
    appVersion: text('app_version'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
    lastSeenAt: timestamp('last_seen_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('push_token_user_idx').on(t.userId)],
);

export const tinKenh = sys.enum('tin_kenh', ['email', 'zalo_tu_van', 'zns']);
export const tinUuTien = sys.enum('tin_uu_tien', ['khach', 'noi_bo']);
export const tinTrangThai = sys.enum('tin_trang_thai', [
  'cho',
  'dang_gui',
  'da_gui',
  'loi',
  'bo_qua',
  'khong_ro',
  'het_han',
]);

/**
 * Hàng đợi tin đi (ADR-010 mục 2): nghiệp vụ xếp tin trong transaction của nó, `TinDiWorker` gửi. Một bảng cho
 * mọi kênh; hiện chỉ `email` có bộ gửi. Nội dung bị xóa sau 90 ngày, siêu dữ liệu giữ lại.
 */
export const tinDi = sys.table(
  'tin_di',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    code: text('code').notNull().unique(),
    kenh: tinKenh('kenh').notNull(),
    /** Loại tin nghiệp vụ: `nhac_no`, `thong_bao_no`, `thu_he_thong`… */
    loai: text('loai').notNull(),
    /** Một thông báo gốc có thể sinh nhiều dòng (nhiều người nhận, chuỗi dự phòng). */
    nhomId: uuid('nhom_id').notNull().defaultRandom(),
    khoaTrung: text('khoa_trung'),
    den: text('den').notNull(),
    /** Số lượt hạn mức: một ô nhiều địa chỉ tính đủ. */
    soNguoiNhan: integer('so_nguoi_nhan').notNull().default(1),
    khachHangId: uuid('khach_hang_id').references((): AnyPgColumn => khachHang.id, {
      onDelete: 'set null',
    }),
    lienHeId: uuid('lien_he_id').references((): AnyPgColumn => lienHe.id, { onDelete: 'set null' }),
    userId: uuid('user_id').references(() => users.id, { onDelete: 'set null' }),
    /** Email: `{tieu_de, text, html?, reply_to?}`. */
    noiDung: jsonb('noi_dung'),
    uuTien: tinUuTien('uu_tien').notNull().default('khach'),
    trangThai: tinTrangThai('trang_thai').notNull().default('cho'),
    soLan: integer('so_lan').notNull().default(0),
    /** Lần thử gần nhất; dùng để đếm hạn mức ngày và phát hiện `dang_gui` kẹt. */
    lanCuoi: timestamp('lan_cuoi', { withTimezone: true }),
    guiSau: timestamp('gui_sau', { withTimezone: true }).notNull().defaultNow(),
    hetHanLuc: timestamp('het_han_luc', { withTimezone: true }),
    /** Mã ngắn; không lưu thông điệp lỗi nguyên văn. */
    ketQuaMa: text('ket_qua_ma'),
    /** Message-ID của máy chủ SMTP. */
    ketQuaId: text('ket_qua_id'),
    /** Bản ghi nghiệp vụ cần báo lại kết quả (`tich-hop/hang-doi/doi-tuong.ts`). */
    doiTuong: text('doi_tuong'),
    doiTuongId: uuid('doi_tuong_id'),
    xoaNoiDungLuc: timestamp('xoa_noi_dung_luc', { withTimezone: true }),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('tin_di_khoa_trung_uq').on(t.khoaTrung),
    index('tin_di_cho_idx')
      .on(t.guiSau)
      .where(sql`${t.trangThai} = 'cho'`),
    index('tin_di_lan_cuoi_idx').on(t.lanCuoi),
    index('tin_di_khach_hang_idx').on(t.khachHangId),
  ],
);

/**
 * Một thông báo gửi khách theo bảng kênh (ADR-010 mục 4.4): `id` = `tin_di.nhom_id`. Giữ dữ liệu của bước dự phòng
 * (ZNS, email) đến khi nhóm kết thúc, và gộp kết quả để báo một lần về bản ghi nghiệp vụ.
 */
export const nhomTin = sys.table(
  'nhom_tin',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    khachHangId: uuid('khach_hang_id').references((): AnyPgColumn => khachHang.id, {
      onDelete: 'set null',
    }),
    loai: text('loai').notNull(),
    /** Đầu vào của bước sau (`tich-hop/gui-khach/nhom-tin.ts`); xóa khi nhóm kết thúc. */
    duPhong: jsonb('du_phong'),
    doiTuong: text('doi_tuong'),
    doiTuongId: uuid('doi_tuong_id'),
    /** Có tin hỏng mà không chắc là chưa giao: kết quả gộp không được ghi "Chưa gửi". */
    coTheDaGiao: boolean('co_the_da_giao').notNull().default(false),
    xongLuc: timestamp('xong_luc', { withTimezone: true }),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('nhom_tin_khach_hang_idx').on(t.khachHangId)],
);

const bytea = customType<{ data: Buffer; driverData: Buffer }>({
  dataType: () => 'bytea',
});

/**
 * Bí mật tích hợp đổi lúc chạy (token Zalo, khóa sinh mã liên kết), mã hóa AES-256-GCM (ADR-010 mục 4.2).
 * `gia_tri` = iv(12) | tag(16) | bản mã; AAD là `ten`. Không API nào trả giá trị.
 */
export const biMatTichHop = sys.table('bi_mat_tich_hop', {
  ten: text('ten').primaryKey(),
  giaTri: bytea('gia_tri').notNull(),
  phienBanKhoa: text('phien_ban_khoa').notNull(),
  hetHan: timestamp('het_han', { withTimezone: true }),
  capNhatLuc: timestamp('cap_nhat_luc', { withTimezone: true }).notNull().defaultNow(),
  capNhatBoi: text('cap_nhat_boi'),
});

/**
 * `CH_HuongDan` (menu 35): mục hướng dẫn Admin sửa hoặc tự thêm và tin "Có gì mới". Nội dung mặc định nằm
 * trong `@dnl/domain` (`huong-dan.ts`); khôi phục mặc định là xóa mềm dòng sửa.
 */
export const huongDan = sys.table(
  'huong_dan',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    loai: text('loai', { enum: ['muc', 'tin'] }).notNull(),
    /** Khóa mục theo màn web; null với tin. */
    ma: text('ma'),
    tieuDe: text('tieu_de'),
    vaiTro: text('vai_tro'),
    noiDung: text('noi_dung').notNull(),
    phienBan: text('phien_ban'),
    an: boolean('an').notNull().default(false),
    version: integer('version').notNull().default(1),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    createdBy: uuid('created_by').references((): AnyPgColumn => users.id, { onDelete: 'set null' }),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
    updatedBy: uuid('updated_by').references((): AnyPgColumn => users.id, { onDelete: 'set null' }),
  },
  (t) => [
    uniqueIndex('huong_dan_ma_uq')
      .on(t.ma)
      .where(sql`${t.loai} = 'muc' and ${t.deletedAt} is null`),
    check('huong_dan_loai_chk', sql`${t.loai} in ('muc', 'tin')`),
    check(
      'huong_dan_muc_chk',
      sql`${t.loai} = 'tin' or (${t.ma} is not null and ${t.vaiTro} is not null)`,
    ),
  ],
);
