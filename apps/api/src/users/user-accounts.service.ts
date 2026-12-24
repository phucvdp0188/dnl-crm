/**
 * Quản lý tài khoản (ND_QL), viết lại `Api.js:user_save_` và `Api.js:api_resetPassword_`.
 * Quy tắc thuần ở `@dnl/domain` (`nguoi-dung.ts`). Mọi lệnh ghi giữ khóa `nguoi_dung` đến hết
 * transaction, nên kiểm "còn Admin" và kiểm trùng tên đăng nhập không bị hai request chen nhau.
 *
 * Phân quyền trên tài khoản đích (403): người làm được đọc lại dưới khóa (quyền có thể vừa bị đổi
 * sau khi guard nạp actor); chỉ Admin đụng tới Admin; không vượt tập quyền của mình, xét cả vai trò
 * hiện tại và vai trò mới của tài khoản đích (chống leo thang, ADR-004 bổ sung S5e); người chỉ có
 * một mảng riêng chỉ thao tác trên tài khoản cùng mảng và không đưa ai sang mảng khác hay tat_ca.
 */
import {
  chuan_email,
  chuan_sdt,
  cot_phu_trach_bi_cam,
  kiem_con_admin,
  kiem_doi_mang,
  kiem_khong_tu_thao_tac,
  kiem_khong_vuot_quyen,
  kiem_tai_khoan_admin,
  kiem_ten_dang_nhap,
  kiem_trong_mang,
  kiem_tu_doi_vai_tro,
  kiem_vong_quan_ly,
  LOI_PHAN_QUYEN_NGUOI_DUNG,
  LoiNghiepVu,
  MA_QUYEN_CAP_RIENG,
  MO_TA_QUYEN,
  mang_theo_vai_tro,
  VAI_TRO,
  VAI_TRO_NHAN_VIEN,
  type MaQuyen,
  type MaVaiTro,
  type MangNguoiDung,
} from '@dnl/domain';
import { Inject, Injectable } from '@nestjs/common';
import { and, eq, ilike, isNull, ne, or, sql } from 'drizzle-orm';
import { z } from 'zod';
import { AuditService, type RequestContext } from '../audit/audit.service.js';
import type { UserActor } from '../auth/actor.js';
import { ActorLoader } from '../auth/actor-loader.service.js';
import { PasswordService } from '../auth/password/password.service.js';
import { randomPassword } from '../auth/password/random-password.js';
import { TokenService } from '../auth/token.service.js';
import { daGui, iso, khoaGhi, like, notFound, tenNguoiDung } from '../common/chung.js';
import { nextCode } from '../common/code-sequence.js';
import { truocCursor, moiNhatTruoc } from '../common/cursor-ma.js';
import { pageQuery, paginate } from '../common/cursor.js';
import { ProblemError } from '../common/problem.js';
import { versionConflict } from '../common/version.js';
import { DB, type Db, type DbOrTx } from '../db/client.js';
import { doiTac, khachHang, roles, userPermissions, users } from '../db/schema/index.js';

const MANG = ['tat_ca', 'ke_toan', 'phap_ly'] as const;
const MOI_VAI_TRO = ['NV', 'TN', 'QL', 'AD', 'KH', 'NCC'] as const;
/** Vai trò tạo được qua API: nhân viên, và tài khoản khách (gắn một DN) hoặc nhà cung cấp (gắn một đối tác). */
const VAI_TRO_TAO = [...VAI_TRO_NHAN_VIEN, 'KH', 'NCC'] as const;

const lienLac = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullable()
    .transform((v) => v || null)
    .optional();

const editable = {
  ho_ten: z.string().trim().min(1).max(200).optional(),
  sdt: lienLac(100),
  email: lienLac(300),
  vai_tro: z.enum(VAI_TRO_NHAN_VIEN).optional(),
  mang: z.enum(MANG).optional(),
  quan_ly_truc_tiep: z.uuid().nullable().optional(),
};

export const CreateBody = z
  .strictObject({
    ...editable,
    username: z.string().max(200),
    ho_ten: z.string().trim().min(1).max(200),
    vai_tro: z.enum(VAI_TRO_TAO),
    khach_hang_id: z.uuid().nullable().optional(),
    doi_tac_id: z.uuid().nullable().optional(),
  })
  .superRefine((b, ctx) => {
    const loi = (path: string, message: string) =>
      ctx.addIssue({ code: 'custom', path: [path], message });
    if (b.vai_tro === 'KH') {
      if (!b.khach_hang_id) loi('khach_hang_id', 'Tài khoản khách phải gắn một doanh nghiệp.');
      if (b.doi_tac_id) loi('doi_tac_id', 'Tài khoản khách không gắn đối tác.');
    } else if (b.vai_tro === 'NCC') {
      if (!b.doi_tac_id) loi('doi_tac_id', 'Tài khoản nhà cung cấp phải gắn một đối tác.');
      if (b.khach_hang_id) loi('khach_hang_id', 'Tài khoản nhà cung cấp không gắn doanh nghiệp.');
    } else {
      if (b.khach_hang_id) loi('khach_hang_id', 'Chỉ tài khoản khách mới gắn doanh nghiệp.');
      if (b.doi_tac_id) loi('doi_tac_id', 'Chỉ tài khoản nhà cung cấp mới gắn đối tác.');
    }
  });
export const UpdateBody = z.strictObject({
  ...editable,
  khach_hang_id: z.uuid().optional(),
  doi_tac_id: z.uuid().optional(),
});
export const PermissionBody = z.strictObject({
  /** `null`: bỏ ghi đè, trở về quyền theo vai trò. */
  hieu_luc: z.enum(['cap', 'thu_hoi']).nullable(),
});

export const AccountQuery = z.object({
  q: z.string().trim().max(100).optional(),
  status: z.enum(['hoat_dong', 'khoa']).optional(),
  vai_tro: z.enum(MOI_VAI_TRO).optional(),
  mang: z.enum(MANG).optional(),
  khach_hang_id: z.uuid().optional(),
  ...pageQuery,
});

const cot = {
  id: users.id,
  code: users.code,
  version: users.version,
  username: users.username,
  hoTen: users.hoTen,
  sdt: users.sdt,
  email: users.email,
  vaiTro: roles.code,
  roleId: users.roleId,
  actorType: roles.actorType,
  mang: users.mang,
  khachHangId: users.khachHangId,
  doiTacId: users.doiTacId,
  quanLy: users.quanLyTrucTiep,
  status: users.status,
  mustChange: users.mustChangePassword,
  lastLogin: users.lastLoginAt,
  createdAt: users.createdAt,
  updatedAt: users.updatedAt,
};

const chon = (tx: DbOrTx) =>
  tx.select(cot).from(users).innerJoin(roles, eq(roles.id, users.roleId));
type Dong = Awaited<ReturnType<typeof chon>>[number];

export type UserAccount = ReturnType<typeof toAccount>;

function toAccount(r: Dong, ten: (id: string | null) => string | null) {
  return {
    id: r.id,
    code: r.code,
    version: r.version,
    username: r.username,
    ho_ten: r.hoTen,
    sdt: r.sdt,
    email: r.email,
    vai_tro: r.vaiTro as MaVaiTro,
    mang: r.mang,
    khach_hang_id: r.khachHangId,
    doi_tac_id: r.doiTacId,
    quan_ly_truc_tiep: r.quanLy,
    ten_quan_ly: ten(r.quanLy),
    status: r.status,
    must_change_password: r.mustChange,
    last_login_at: iso(r.lastLogin),
    created_at: iso(r.createdAt),
    updated_at: iso(r.updatedAt),
  };
}

/** Response tạo tài khoản, đặt lại mật khẩu: mật khẩu tạm chỉ có ở lần trả đầu tiên. */
export interface AccountSecret {
  user: UserAccount;
  mat_khau_tam: string | null;
}

export const anMatKhau = (b: AccountSecret): AccountSecret => ({ ...b, mat_khau_tam: null });

const conflict = (code: string, detail: string) => new ProblemError(409, code, detail);
const invalid = (code: string, detail: string) => new ProblemError(400, code, detail);

/** Quy tắc domain là quyết định phân quyền thì trả 403 thay vì 400. */
function phanQuyen(fn: () => void): void {
  try {
    fn();
  } catch (e) {
    if (e instanceof LoiNghiepVu && LOI_PHAN_QUYEN_NGUOI_DUNG.has(e.ma)) {
      throw new ProblemError(403, e.ma, e.message);
    }
    throw e;
  }
}

/** Người làm, đọc lại trong transaction sau khi giữ khóa `nguoi_dung`. */
interface NguoiLam {
  id: string;
  vaiTro: MaVaiTro;
  mang: MangNguoiDung;
  quyen: ReadonlySet<MaQuyen>;
}

interface VaiTroDich {
  code: MaVaiTro;
  roleId: number;
}

@Injectable()
export class UserAccountsService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly passwords: PasswordService,
    private readonly tokens: TokenService,
    private readonly audit: AuditService,
    private readonly loader: ActorLoader,
  ) {}

  /**
   * Gọi ngay sau `khoaGhi`. Bị khóa, đổi phiên hoặc mất ND_QL kể từ lúc guard nạp actor
   * (ví dụ hai Admin thao tác chéo nhau) thì dừng.
   */
  private async nguoiLam(tx: DbOrTx, actor: UserActor): Promise<NguoiLam> {
    const u = await this.loader.findById(actor.id, tx);
    if (!u || u.status !== 'hoat_dong' || u.sessionVersion !== actor.sessionVersion) {
      throw new ProblemError(401, 'unauthenticated', 'Chưa đăng nhập hoặc phiên đã hết hạn.');
    }
    const quyen = await this.loader.permissionsOfRole(u.roleId, tx);
    if (!quyen.has('ND_QL')) {
      throw new ProblemError(403, 'forbidden', 'Bạn không có quyền: ND_QL.');
    }
    return { id: u.id, vaiTro: u.roleCode as MaVaiTro, mang: u.mang, quyen };
  }

  /** Người làm có được thao tác trên tài khoản vai trò `hienTai` (và chuyển sang `moi`) không. */
  private async kiemVaiTroDich(
    tx: DbOrTx,
    nl: NguoiLam,
    hienTai: VaiTroDich | null,
    moi: VaiTroDich | null = null,
  ): Promise<void> {
    phanQuyen(() => kiem_tai_khoan_admin(nl.vaiTro, hienTai?.code ?? null, moi?.code ?? null));
    const ds = [hienTai, moi].filter((v): v is VaiTroDich => v !== null);
    for (const v of new Map(ds.map((x) => [x.roleId, x])).values()) {
      const quyen = await this.loader.permissionsOfRole(v.roleId, tx);
      phanQuyen(() => kiem_khong_vuot_quyen(nl.quyen, quyen, VAI_TRO[v.code] ?? v.code));
    }
  }

  /** Mảng của tài khoản đích (null khi tạo mới) trước và sau thao tác. */
  private kiemMang(
    nl: NguoiLam,
    hienTai: MangNguoiDung | null,
    moi: MangNguoiDung | null = null,
  ): void {
    phanQuyen(() => kiem_trong_mang(nl.vaiTro, nl.mang, hienTai, moi));
  }

  private dich(cur: Dong): VaiTroDich {
    return { code: cur.vaiTro as MaVaiTro, roleId: cur.roleId };
  }

  async list(query: z.infer<typeof AccountQuery>) {
    const q = query.q;
    const rows = await chon(this.db)
      .where(
        and(
          isNull(users.deletedAt),
          query.status ? eq(users.status, query.status) : undefined,
          query.vai_tro ? eq(roles.code, query.vai_tro) : undefined,
          query.mang ? eq(users.mang, query.mang) : undefined,
          query.khach_hang_id ? eq(users.khachHangId, query.khach_hang_id) : undefined,
          q
            ? or(
                ...[users.code, users.username, users.hoTen, users.email, users.sdt].map((c) =>
                  ilike(c, like(q)),
                ),
              )
            : undefined,
          truocCursor(users.code, query.cursor),
        ),
      )
      .orderBy(...moiNhatTruoc(users.code))
      .limit(query.limit + 1);
    const page = paginate(rows, query.limit);
    const ten = await tenNguoiDung(
      this.db,
      page.rows.map((r) => r.quanLy),
    );
    return { next_cursor: page.next_cursor, rows: page.rows.map((r) => toAccount(r, ten)) };
  }

  async get(id: string, tx: DbOrTx = this.db): Promise<UserAccount> {
    const r = await this.find(tx, id);
    return toAccount(r, await tenNguoiDung(tx, [r.quanLy]));
  }

  private async find(tx: DbOrTx, id: string, lock = false): Promise<Dong> {
    // Khóa dòng bằng câu riêng: Drizzle sinh `for update of "sys"."users"` cho câu có join,
    // mà Postgres không nhận tên có schema ở đó. `no key update`: bảng idempotency_key giữ khóa
    // ngoại tới người gọi, `for update` sẽ deadlock khi hai Admin thao tác lẫn nhau.
    if (lock) {
      await tx.select({ id: users.id }).from(users).where(eq(users.id, id)).for('no key update');
    }
    const [row] = await chon(tx).where(and(eq(users.id, id), isNull(users.deletedAt)));
    if (!row) throw notFound('Không tìm thấy tài khoản.');
    return row;
  }

  private async roleId(tx: DbOrTx, code: MaVaiTro): Promise<number> {
    const [r] = await tx.select({ id: roles.id }).from(roles).where(eq(roles.code, code));
    if (!r) throw new Error(`Chưa seed vai trò ${code}`);
    return r.id;
  }

  /** Số Admin đang hoạt động khác người này. */
  private async adminKhac(tx: DbOrTx, id: string): Promise<number> {
    const [r] = await tx
      .select({ n: sql<number>`count(*)::int` })
      .from(users)
      .innerJoin(roles, eq(roles.id, users.roleId))
      .where(
        and(
          eq(roles.code, 'AD'),
          eq(users.status, 'hoat_dong'),
          isNull(users.deletedAt),
          ne(users.id, id),
        ),
      );
    return r?.n ?? 0;
  }

  /**
   * Gắn tài khoản với doanh nghiệp (khách) hay đối tác (nhà cung cấp) quyết định tài khoản đó thấy dữ liệu của ai,
   * nên chỉ Admin làm được (phạm vi tất cả), dù ma trận có cấp `ND_QL` cho vai trò khác. Doanh nghiệp phải còn tồn tại.
   */
  private kiemQuyenLienKet(nl: NguoiLam): void {
    if (nl.vaiTro !== 'AD') {
      throw new ProblemError(403, 'chi_admin', 'Chỉ Admin gắn tài khoản khách hay nhà cung cấp.');
    }
  }

  private async kiemDoiTac(tx: DbOrTx, id: string) {
    const [d] = await tx
      .select({ id: doiTac.id })
      .from(doiTac)
      .where(and(eq(doiTac.id, id), isNull(doiTac.deletedAt)));
    if (!d) throw invalid('doi_tac_khong_ton_tai', 'Không tìm thấy đối tác để gắn tài khoản.');
  }

  private async kiemKhach(tx: DbOrTx, id: string): Promise<void> {
    const [k] = await tx
      .select({ id: khachHang.id })
      .from(khachHang)
      .where(and(eq(khachHang.id, id), isNull(khachHang.deletedAt)));
    if (!k) throw invalid('khach_khong_ton_tai', 'Không tìm thấy doanh nghiệp để gắn tài khoản.');
  }

  /** Quản lý trực tiếp phải là nhân viên đang hoạt động, và không tạo vòng. */
  private async kiemQuanLy(tx: DbOrTx, quanLy: string, nguoi: string | null): Promise<void> {
    const [ql] = await tx
      .select({ loai: roles.actorType, status: users.status })
      .from(users)
      .innerJoin(roles, eq(roles.id, users.roleId))
      .where(and(eq(users.id, quanLy), isNull(users.deletedAt)));
    if (!ql || ql.loai !== 'staff' || ql.status !== 'hoat_dong') {
      throw invalid('quan_ly_khong_hop_le', 'Quản lý trực tiếp phải là nhân viên đang hoạt động.');
    }
    if (!nguoi) return;
    // Chuỗi quản lý đi lên từ người được chọn; UNION nên dừng cả khi dữ liệu cũ đã có vòng.
    const res = await tx.execute<{ id: string }>(sql`with recursive chuoi(id) as (
        select ${quanLy}::uuid
        union
        select u.quan_ly_truc_tiep from sys.users u join chuoi c on u.id = c.id
        where u.quan_ly_truc_tiep is not null
      ) select id from chuoi`);
    kiem_vong_quan_ly(
      nguoi,
      res.rows.map((r) => r.id),
    );
  }

  private async kiemDoiMang(
    tx: DbOrTx,
    cur: Dong,
    mangCu: MangNguoiDung,
    mangMoi: MangNguoiDung,
  ): Promise<void> {
    const cam = cot_phu_trach_bi_cam(mangCu, mangMoi);
    if (!cam) return;
    const col = cam === 'nv_phu_trach' ? khachHang.nvPhuTrach : khachHang.nvPhapLy;
    const [r] = await tx
      .select({
        n: sql<number>`count(*)::int`,
        ma: sql<string | null>`min(${khachHang.code})`,
      })
      .from(khachHang)
      .where(
        and(
          eq(col, cur.id),
          isNull(khachHang.deletedAt),
          sql`${khachHang.trangThai} is distinct from 'ngung'`,
          sql`${khachHang.trangThai} is distinct from 'da_thanh_ly'`,
        ),
      );
    kiem_doi_mang(cur.hoTen, cam, r?.n ?? 0, r?.ma ?? null);
  }

  private lienLac<T extends { sdt?: string | null; email?: string | null }>(v: T): T {
    return {
      ...v,
      ...(v.sdt ? { sdt: chuan_sdt(v.sdt) } : {}),
      ...(v.email ? { email: chuan_email(v.email) } : {}),
    };
  }

  private async capMa(tx: DbOrTx): Promise<string> {
    // Mã do ETL nạp sau khi bộ đếm đã cấp thì bỏ qua (an toàn, hiếm khi xảy ra).
    for (let i = 0; i < 100; i++) {
      const code = await nextCode(tx, 'sys.users');
      const [dung] = await tx.select({ id: users.id }).from(users).where(eq(users.code, code));
      if (!dung) return code;
    }
    throw new Error('Không cấp được mã người dùng mới');
  }

  async create(
    tx: DbOrTx,
    actor: UserActor,
    raw: z.infer<typeof CreateBody>,
    ctx: RequestContext,
  ): Promise<AccountSecret> {
    const input = this.lienLac(raw);
    const username = kiem_ten_dang_nhap(input.username);
    await khoaGhi(tx, 'nguoi_dung');
    const nl = await this.nguoiLam(tx, actor);
    const roleId = await this.roleId(tx, input.vai_tro);
    await this.kiemVaiTroDich(tx, nl, null, { code: input.vai_tro, roleId });
    const laNhanVien = (VAI_TRO_NHAN_VIEN as readonly string[]).includes(input.vai_tro);
    if (!laNhanVien && (input.mang || input.quan_ly_truc_tiep)) {
      throw invalid(
        'chi_sua_lien_lac',
        'Tài khoản khách và nhà cung cấp không có mảng hay quản lý trực tiếp.',
      );
    }
    const mangMoi = laNhanVien
      ? mang_theo_vai_tro(input.vai_tro, input.mang ?? 'tat_ca')
      : 'tat_ca';
    this.kiemMang(nl, null, mangMoi);
    if (!laNhanVien) this.kiemQuyenLienKet(nl);
    if (input.khach_hang_id) await this.kiemKhach(tx, input.khach_hang_id);
    if (input.doi_tac_id) await this.kiemDoiTac(tx, input.doi_tac_id);
    const [trung] = await tx
      .select({ id: users.id })
      .from(users)
      .where(eq(users.username, username));
    if (trung) throw conflict('trung_ten_dang_nhap', 'Tên đăng nhập đã tồn tại.');
    if (input.quan_ly_truc_tiep) await this.kiemQuanLy(tx, input.quan_ly_truc_tiep, null);

    const matKhau = randomPassword();
    const [row] = await tx
      .insert(users)
      .values({
        code: await this.capMa(tx),
        username,
        hoTen: input.ho_ten,
        sdt: input.sdt ?? null,
        email: input.email ?? null,
        roleId,
        mang: mangMoi,
        quanLyTrucTiep: input.quan_ly_truc_tiep ?? null,
        khachHangId: input.khach_hang_id ?? null,
        doiTacId: input.doi_tac_id ?? null,
        passwordHash: await this.passwords.hashNew(matKhau),
        passwordAlgo: 'argon2id',
        mustChangePassword: true,
        createdBy: actor.id,
        updatedBy: actor.id,
      })
      .returning({ id: users.id });
    const user = await this.get(row!.id, tx);
    await this.audit.record(
      { actor, action: 'user.create', entity: 'sys.users', entityId: user.id, after: user, ctx },
      tx,
    );
    return { user, mat_khau_tam: matKhau };
  }

  async update(
    actor: UserActor,
    id: string,
    version: number,
    raw: z.infer<typeof UpdateBody>,
    ctx: RequestContext,
  ): Promise<UserAccount> {
    const input = daGui(this.lienLac(raw));
    return this.db.transaction(async (tx) => {
      await khoaGhi(tx, 'nguoi_dung');
      const nl = await this.nguoiLam(tx, actor);
      const cur = await this.find(tx, id, true);
      if (cur.version !== version) throw versionConflict();
      const before = await this.get(id, tx);
      const vaiTroCu = cur.vaiTro as MaVaiTro;
      const laMinh = cur.id === actor.id;

      if (cur.actorType !== 'staff') {
        const khong = (['vai_tro', 'mang', 'quan_ly_truc_tiep'] as const).filter((k) => k in input);
        if (khong.length) {
          throw invalid(
            'chi_sua_lien_lac',
            'Tài khoản khách hàng và nhà cung cấp chỉ sửa được họ tên, SĐT, email và liên kết.',
          );
        }
      }
      if (input.khach_hang_id !== undefined && vaiTroCu !== 'KH') {
        throw invalid('chi_sua_lien_lac', 'Chỉ tài khoản khách mới gắn doanh nghiệp.');
      }
      if (input.doi_tac_id !== undefined && vaiTroCu !== 'NCC') {
        throw invalid('chi_sua_lien_lac', 'Chỉ tài khoản nhà cung cấp mới gắn đối tác.');
      }
      const doiLienKet =
        (input.khach_hang_id !== undefined && input.khach_hang_id !== cur.khachHangId) ||
        (input.doi_tac_id !== undefined && input.doi_tac_id !== cur.doiTacId);
      if (input.khach_hang_id !== undefined || input.doi_tac_id !== undefined) {
        this.kiemQuyenLienKet(nl);
      }
      if (input.khach_hang_id) await this.kiemKhach(tx, input.khach_hang_id);
      // Chỉ kiểm khi đổi, để tài khoản cũ đang gắn đối tác đã mất vẫn sửa được thông tin khác.
      if (input.doi_tac_id && input.doi_tac_id !== cur.doiTacId) {
        await this.kiemDoiTac(tx, input.doi_tac_id);
      }

      const vaiTroMoi = input.vai_tro ?? vaiTroCu;
      const roleIdMoi = vaiTroMoi === vaiTroCu ? cur.roleId : await this.roleId(tx, vaiTroMoi);
      await this.kiemVaiTroDich(tx, nl, this.dich(cur), { code: vaiTroMoi, roleId: roleIdMoi });
      phanQuyen(() => kiem_tu_doi_vai_tro(nl.vaiTro, laMinh, vaiTroCu, vaiTroMoi));
      if (vaiTroCu === 'AD' && vaiTroMoi !== 'AD' && cur.status === 'hoat_dong') {
        kiem_con_admin(await this.adminKhac(tx, id));
      }

      const mangCu = mang_theo_vai_tro(vaiTroCu, cur.mang);
      const mangMoi =
        cur.actorType === 'staff' ? mang_theo_vai_tro(vaiTroMoi, input.mang ?? cur.mang) : cur.mang;
      this.kiemMang(nl, mangCu, mangMoi);
      if (cur.actorType === 'staff') await this.kiemDoiMang(tx, cur, mangCu, mangMoi);
      if (input.quan_ly_truc_tiep && input.quan_ly_truc_tiep !== cur.quanLy) {
        await this.kiemQuanLy(tx, input.quan_ly_truc_tiep, id);
      }

      await tx
        .update(users)
        .set({
          ...(input.ho_ten !== undefined ? { hoTen: input.ho_ten } : {}),
          ...(input.sdt !== undefined ? { sdt: input.sdt } : {}),
          ...(input.email !== undefined ? { email: input.email } : {}),
          roleId: roleIdMoi,
          ...(input.quan_ly_truc_tiep !== undefined
            ? { quanLyTrucTiep: input.quan_ly_truc_tiep }
            : {}),
          mang: mangMoi,
          ...(input.khach_hang_id ? { khachHangId: input.khach_hang_id } : {}),
          ...(input.doi_tac_id ? { doiTacId: input.doi_tac_id } : {}),
          // Đổi liên kết là đổi dữ liệu tài khoản được thấy: mọi phiên cũ mất hiệu lực.
          ...(doiLienKet ? { sessionVersion: sql`${users.sessionVersion} + 1` } : {}),
          version: cur.version + 1,
          updatedAt: new Date(),
          updatedBy: actor.id,
        })
        .where(eq(users.id, id));
      if (doiLienKet) await this.tokens.revokeAllForUser(tx, id, 'doi_lien_ket');
      const after = await this.get(id, tx);
      await this.audit.record(
        { actor, action: 'user.update', entity: 'sys.users', entityId: id, before, after, ctx },
        tx,
      );
      return after;
    });
  }

  /** Khóa: tăng `session_version` và thu hồi refresh token, nên mọi phiên mất hiệu lực ngay. */
  /** Quyền cấp riêng của một tài khoản nhân viên. Chỉ vai trò Admin (ADR-004, bổ sung S35). */
  async permissions(actor: UserActor, id: string, tx: DbOrTx = this.db) {
    if (actor.roleCode !== 'AD') {
      throw new ProblemError(403, 'forbidden', 'Chỉ Admin cấp hoặc thu hồi quyền riêng.');
    }
    const cur = await this.find(tx, id);
    if (cur.actorType !== 'staff') {
      throw invalid('khong_phai_nhan_vien', 'Chỉ cấp quyền riêng cho tài khoản nhân viên.');
    }
    const theoVaiTro = await this.loader.permissionsOfRole(cur.roleId, tx);
    const ghiDe = new Map(
      (await this.loader.overridesOfUser(id, tx)).map((g) => [g.ma, g.hieu_luc]),
    );
    return {
      rows: MA_QUYEN_CAP_RIENG.map((ma) => {
        const g = (ghiDe.get(ma) ?? null) as 'cap' | 'thu_hoi' | null;
        return {
          ma,
          mo_ta: MO_TA_QUYEN[ma],
          theo_vai_tro: theoVaiTro.has(ma),
          ghi_de: g,
          hieu_luc: g ? g === 'cap' : theoVaiTro.has(ma),
        };
      }),
    };
  }

  async setPermission(
    actor: UserActor,
    id: string,
    ma: string,
    hieuLuc: 'cap' | 'thu_hoi' | null,
    ctx: RequestContext,
  ) {
    const code = MA_QUYEN_CAP_RIENG.find((m) => m === ma);
    return this.db.transaction(async (tx) => {
      await khoaGhi(tx, 'nguoi_dung');
      const nl = await this.nguoiLam(tx, actor);
      if (nl.vaiTro !== 'AD') {
        throw new ProblemError(403, 'forbidden', 'Chỉ Admin cấp hoặc thu hồi quyền riêng.');
      }
      if (!code) {
        throw invalid('quyen_khong_cap_rieng', `Quyền ${ma} không cấp riêng theo tài khoản.`);
      }
      const truoc = (await this.permissions(actor, id, tx)).rows.find((r) => r.ma === code)!;
      const khoa = and(eq(userPermissions.userId, id), eq(userPermissions.permissionCode, code));
      if (hieuLuc === null) {
        await tx.delete(userPermissions).where(khoa);
      } else {
        await tx
          .insert(userPermissions)
          .values({ userId: id, permissionCode: code, hieuLuc, createdBy: actor.id })
          .onConflictDoUpdate({
            target: [userPermissions.userId, userPermissions.permissionCode],
            set: { hieuLuc, createdBy: actor.id, createdAt: new Date() },
          });
      }
      if (truoc.ghi_de !== hieuLuc) {
        await this.audit.record(
          {
            actor,
            action: 'user.quyen_rieng',
            entity: 'sys.users',
            entityId: id,
            before: { ma: code, ghi_de: truoc.ghi_de },
            after: { ma: code, ghi_de: hieuLuc },
            ctx,
          },
          tx,
        );
      }
      return this.permissions(actor, id, tx);
    });
  }

  async lock(tx: DbOrTx, actor: UserActor, id: string, ctx: RequestContext) {
    await khoaGhi(tx, 'nguoi_dung');
    const nl = await this.nguoiLam(tx, actor);
    const cur = await this.find(tx, id, true);
    kiem_khong_tu_thao_tac(cur.id === actor.id, 'khoa');
    await this.kiemVaiTroDich(tx, nl, this.dich(cur));
    this.kiemMang(nl, cur.mang);
    if (cur.status === 'khoa') return this.get(id, tx);
    if (cur.vaiTro === 'AD') kiem_con_admin(await this.adminKhac(tx, id));
    await tx
      .update(users)
      .set({
        status: 'khoa',
        sessionVersion: sql`${users.sessionVersion} + 1`,
        version: cur.version + 1,
        updatedAt: new Date(),
        updatedBy: actor.id,
      })
      .where(eq(users.id, id));
    await this.tokens.revokeAllForUser(tx, id, 'locked');
    return this.ghiTrangThai(tx, actor, id, 'user.lock', cur, ctx);
  }

  async unlock(tx: DbOrTx, actor: UserActor, id: string, ctx: RequestContext) {
    await khoaGhi(tx, 'nguoi_dung');
    const nl = await this.nguoiLam(tx, actor);
    const cur = await this.find(tx, id, true);
    await this.kiemVaiTroDich(tx, nl, this.dich(cur));
    this.kiemMang(nl, cur.mang);
    if (cur.status === 'hoat_dong') return this.get(id, tx);
    await tx
      .update(users)
      .set({
        status: 'hoat_dong',
        version: cur.version + 1,
        updatedAt: new Date(),
        updatedBy: actor.id,
      })
      .where(eq(users.id, id));
    return this.ghiTrangThai(tx, actor, id, 'user.unlock', cur, ctx);
  }

  /** `api_resetPassword_`: mật khẩu tạm do máy chủ sinh, bắt đổi khi đăng nhập, mọi phiên mất hiệu lực. */
  async resetPassword(
    tx: DbOrTx,
    actor: UserActor,
    id: string,
    ctx: RequestContext,
  ): Promise<AccountSecret> {
    await khoaGhi(tx, 'nguoi_dung');
    const nl = await this.nguoiLam(tx, actor);
    const cur = await this.find(tx, id, true);
    kiem_khong_tu_thao_tac(cur.id === actor.id, 'dat_lai');
    await this.kiemVaiTroDich(tx, nl, this.dich(cur));
    this.kiemMang(nl, cur.mang);
    const matKhau = randomPassword();
    await tx
      .update(users)
      .set({
        passwordHash: await this.passwords.hashNew(matKhau),
        passwordSalt: null,
        passwordAlgo: 'argon2id',
        mustChangePassword: true,
        sessionVersion: sql`${users.sessionVersion} + 1`,
        version: cur.version + 1,
        updatedAt: new Date(),
        updatedBy: actor.id,
      })
      .where(eq(users.id, id));
    await this.tokens.revokeAllForUser(tx, id, 'password_reset');
    const user = await this.ghiTrangThai(tx, actor, id, 'user.reset_password', cur, ctx);
    return { user, mat_khau_tam: matKhau };
  }

  private async ghiTrangThai(
    tx: DbOrTx,
    actor: UserActor,
    id: string,
    action: string,
    cur: Dong,
    ctx: RequestContext,
  ): Promise<UserAccount> {
    const user = await this.get(id, tx);
    await this.audit.record(
      {
        actor,
        action,
        entity: 'sys.users',
        entityId: id,
        before: { status: cur.status, must_change_password: cur.mustChange },
        after: { status: user.status, must_change_password: user.must_change_password },
        ctx,
      },
      tx,
    );
    return user;
  }
}
