/**
 * Hồ sơ chứng từ khách phải nộp theo tháng (`HoSoChungTu`; `TABLE_ACL`: đọc `KH_XEM`, ghi `HS_SUA`,
 * phạm vi theo khách). Chỉ mảng Kế toán và tài khoản không giới hạn mảng thấy (`Auth.js:433`).
 * `link_file` mỗi dòng một link http(s) hoặc `tep:<id>` của file đã tải lên cho chính mục này (ADR-003).
 */
import { ENUM_NGHIEP_VU, ngay_viet_nam, THAM_CHIEU_TEP } from '@dnl/domain';
import { Inject, Injectable } from '@nestjs/common';
import { and, eq, inArray, isNull, sql } from 'drizzle-orm';
import { z } from 'zod';
import { AuditService, type RequestContext } from '../audit/audit.service.js';
import type { UserActor } from '../auth/actor.js';
import {
  invalid,
  khachTrongPhamVi,
  mangCuaActor,
  ngay,
  notFound,
  outOfScope,
  tenNguoiDung,
  text,
} from '../common/chung.js';
import { nextCode } from '../common/code-sequence.js';
import { vaoCot } from '../common/cot.js';
import { moiNhatTruoc, truocCursor } from '../common/cursor-ma.js';
import { pageQuery, paginate } from '../common/cursor.js';
import { chiNhanVien } from '../common/du-lieu.js';
import { ProblemError } from '../common/problem.js';
import { versionConflict } from '../common/version.js';
import { DB, type Db, type DbOrTx } from '../db/client.js';
import { danhMuc, hoSoChungTu, khachHang } from '../db/schema/index.js';
import { ScopeService } from '../scope/scope.service.js';
import { kiemThamChieuTep } from '../tep/tham-chieu.js';

const E = ENUM_NGHIEP_VU;
const TT = E.TT_CT.ma as [string, ...string[]];
const ky = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);
const linkFile = z
  .string()
  .trim()
  // Một lần nhận nối tối đa 10 tệp, nhiều lần nhận dồn vào một dòng.
  .max(20_000)
  .refine(
    (v) =>
      !v ||
      v
        .split('\n')
        .every((l) => /^https?:\/\/\S+$/i.test(l.trim()) || THAM_CHIEU_TEP.test(l.trim())),
  )
  .nullable()
  .transform((v) => v || null)
  .optional();

const chung = {
  trang_thai: z.enum(TT).optional(),
  ngay_nhan: ngay,
  link_file: linkFile,
  ghi_chu: text(4000),
};
export const DocumentCreateBody = z.strictObject({
  ...chung,
  khach_hang_id: z.uuid(),
  ky,
  loai_chung_tu: z.string().trim().min(1).max(200),
});
export const DocumentPatchBody = z.strictObject(chung);
export const DocumentQuery = z.object({
  ky: ky.optional(),
  khach_hang_id: z.uuid().optional(),
  trang_thai: z.enum(TT).optional(),
  ...pageQuery,
});

type HoSo = typeof hoSoChungTu.$inferSelect;

@Injectable()
export class DocumentChecklistsService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly scope: ScopeService,
    private readonly audit: AuditService,
  ) {}

  private trongPhamVi(actor: UserActor) {
    chiNhanVien(actor);
    return and(
      isNull(hoSoChungTu.deletedAt),
      this.scope.khachCondition(actor, sql`ops.ho_so_chung_tu.khach_hang_id`),
      mangCuaActor(actor) === 'phap_ly' ? sql`false` : undefined,
    )!;
  }

  private async views(tx: DbOrTx, ds: readonly HoSo[]) {
    const ten = await tenNguoiDung(
      tx,
      ds.map((r) => r.nguoiCapNhat),
    );
    const ids = [...new Set(ds.map((r) => r.khachHangId))];
    const kh = ids.length
      ? await tx
          .select({ id: khachHang.id, code: khachHang.code, ten: khachHang.tenDn })
          .from(khachHang)
          .where(inArray(khachHang.id, ids))
      : [];
    return ds.map((r) => {
      const k = kh.find((x) => x.id === r.khachHangId);
      return {
        id: r.id,
        code: r.code,
        version: r.version,
        khach_hang_id: r.khachHangId,
        ma_khach_hang: k?.code ?? null,
        ten_khach_hang: k?.ten ?? null,
        ky: r.ky,
        loai_chung_tu: r.loaiChungTu,
        trang_thai: r.trangThai,
        ngay_nhan: r.ngayNhan,
        link_file: r.linkFile,
        nguoi_cap_nhat: r.nguoiCapNhat,
        ten_nguoi_cap_nhat: ten(r.nguoiCapNhat),
        ghi_chu: r.ghiChu,
        luu_tru: r.luuTru,
      };
    });
  }

  private async view(tx: DbOrTx, row: HoSo) {
    return (await this.views(tx, [row]))[0]!;
  }

  async list(actor: UserActor, query: z.infer<typeof DocumentQuery>) {
    const ds = await this.db
      .select()
      .from(hoSoChungTu)
      .where(
        and(
          this.trongPhamVi(actor),
          query.ky ? eq(hoSoChungTu.ky, query.ky) : eq(hoSoChungTu.luuTru, false),
          query.khach_hang_id ? eq(hoSoChungTu.khachHangId, query.khach_hang_id) : undefined,
          query.trang_thai ? eq(hoSoChungTu.trangThai, query.trang_thai) : undefined,
          truocCursor(hoSoChungTu.code, query.cursor),
        ),
      )
      .orderBy(...moiNhatTruoc(hoSoChungTu.code))
      .limit(query.limit + 1);
    const page = paginate(ds, query.limit);
    return { rows: await this.views(this.db, page.rows), next_cursor: page.next_cursor };
  }

  private async find(actor: UserActor, tx: DbOrTx, id: string, lock = false): Promise<HoSo> {
    const query = tx
      .select()
      .from(hoSoChungTu)
      .where(and(eq(hoSoChungTu.id, id), this.trongPhamVi(actor)));
    const [row] = await (lock ? query.for('update') : query);
    if (!row) throw notFound('Không tìm thấy mục chứng từ hoặc bạn không có quyền.');
    return row;
  }

  async get(actor: UserActor, id: string) {
    return this.view(this.db, await this.find(actor, this.db, id));
  }

  /** Cho module file (ADR-003): bản ghi trong phạm vi và khách của nó. */
  async choTep(tx: DbOrTx, actor: UserActor, id: string) {
    const row = await this.find(actor, tx, id);
    return {
      khach_hang_id: row.khachHangId,
      khong_tai: row.luuTru ? 'Mục chứng từ đã lưu trữ, không tải thêm file.' : null,
    };
  }

  /** Đã nhận thì phải có ngày nhận (`Api.js` lưu `HoSoChungTu`). */
  private ngayNhan(patch: Partial<HoSo>, cu?: HoSo) {
    const v = { ...cu, ...patch };
    if (v.trangThai === 'da_nhan' && !v.ngayNhan) patch.ngayNhan = ngay_viet_nam();
  }

  async create(
    tx: DbOrTx,
    actor: UserActor,
    input: z.infer<typeof DocumentCreateBody>,
    ctx: RequestContext,
  ) {
    chiNhanVien(actor);
    if (mangCuaActor(actor) === 'phap_ly') {
      throw new ProblemError(403, 'forbidden', 'Hồ sơ chứng từ thuộc mảng Kế toán.');
    }
    const [kh] = await tx
      .select({ id: khachHang.id })
      .from(khachHang)
      .where(and(eq(khachHang.id, input.khach_hang_id), khachTrongPhamVi(this.scope, actor)));
    if (!kh) throw outOfScope('Bạn không có quyền với khách hàng này.');
    const [loai] = await tx
      .select({ id: danhMuc.id })
      .from(danhMuc)
      .where(
        and(
          eq(danhMuc.nhom, 'LoaiChungTu'),
          eq(danhMuc.giaTri, input.loai_chung_tu),
          isNull(danhMuc.deletedAt),
        ),
      )
      .limit(1);
    if (!loai) throw invalid('Loại chứng từ không có trong danh mục.');
    await kiemThamChieuTep(tx, 'chung_tu', null, [input.link_file]);
    const patch = vaoCot<HoSo>(input);
    patch.trangThai ??= 'chua_nhan';
    this.ngayNhan(patch);
    const [row] = await tx
      .insert(hoSoChungTu)
      .values({
        ...patch,
        khachHangId: input.khach_hang_id,
        ky: input.ky,
        loaiChungTu: input.loai_chung_tu,
        code: await nextCode(tx, 'ops.ho_so_chung_tu'),
        nguoiCapNhat: actor.id,
        createdBy: actor.id,
        updatedBy: actor.id,
      })
      .onConflictDoNothing()
      .returning();
    if (!row) {
      throw new ProblemError(409, 'duplicate', 'Khách đã có mục chứng từ này trong kỳ.');
    }
    await this.audit.record(
      {
        actor,
        action: 'ho_so_chung_tu.tao',
        entity: 'ops.ho_so_chung_tu',
        entityId: row.id,
        after: row,
        ctx,
      },
      tx,
    );
    return this.view(tx, row);
  }

  async update(
    actor: UserActor,
    id: string,
    version: number,
    input: z.infer<typeof DocumentPatchBody>,
    ctx: RequestContext,
  ) {
    return this.db.transaction(async (tx) => {
      const cur = await this.find(actor, tx, id, true);
      if (cur.version !== version) throw versionConflict();
      if (cur.luuTru) throw invalid('Mục chứng từ đã lưu trữ, không sửa được.');
      await kiemThamChieuTep(tx, 'chung_tu', id, [input.link_file]);
      const patch = vaoCot<HoSo>(input);
      this.ngayNhan(patch, cur);
      const [row] = await tx
        .update(hoSoChungTu)
        .set({
          ...patch,
          nguoiCapNhat: actor.id,
          version: cur.version + 1,
          updatedAt: new Date(),
          updatedBy: actor.id,
        })
        .where(eq(hoSoChungTu.id, id))
        .returning();
      await this.audit.record(
        {
          actor,
          action: 'ho_so_chung_tu.sua',
          entity: 'ops.ho_so_chung_tu',
          entityId: id,
          before: cur,
          after: row,
          ctx,
        },
        tx,
      );
      return this.view(tx, row!);
    });
  }
}
