/** Người liên hệ, viết lại `Leads.js:lh_list_`, `lh_get_`, `lh_save_`. */
import { chuan_email, chuan_sdt } from '@dnl/domain';
import { Inject, Injectable } from '@nestjs/common';
import { and, desc, eq, ilike, isNull, or, sql } from 'drizzle-orm';
import { z } from 'zod';
import { AuditService, type RequestContext } from '../audit/audit.service.js';
import type { UserActor } from '../auth/actor.js';
import { nextCode } from '../common/code-sequence.js';
import { decodeCursor, pageQuery, paginate } from '../common/cursor.js';
import { ProblemError } from '../common/problem.js';
import { versionConflict } from '../common/version.js';
import { DB, type Db, type DbOrTx } from '../db/client.js';
import { coHoi, khachHang, khLienHe, lienHe } from '../db/schema/index.js';
import { ScopeService } from '../scope/scope.service.js';
import {
  daGui,
  invalid,
  iso,
  khachTrongPhamVi,
  khoaGhi,
  khoaSdtHopLe,
  khoaSdtSql,
  kiemGiaoViec,
  like,
  notFound,
  tenNguoiDung,
  text,
  uuidRef,
} from '../common/chung.js';
import { leadViews } from './lead-view.js';

export const ContactBody = z.strictObject({
  ho_ten: text(200),
  sdt: text(100),
  email: text(300),
  chuc_danh: text(100),
  dia_chi: text(500),
  nguoi_phu_trach: uuidRef,
  ghi_chu: text(2000),
});
export type ContactInput = z.infer<typeof ContactBody>;

export const ContactQuery = z.object({
  q: z.string().trim().max(100).optional(),
  nguoi_phu_trach: z.uuid().optional(),
  /** `true`: chỉ liên hệ đồng thời là người giới thiệu (`laNGT`). */
  la_ngt: z.enum(['true', 'false']).optional(),
  ngt_code: z.string().trim().max(40).optional(),
  ...pageQuery,
});

type LienHe = typeof lienHe.$inferSelect;

export function toContact(r: LienHe, ten: (id: string | null) => string | null) {
  return {
    id: r.id,
    code: r.code,
    version: r.version,
    ho_ten: r.hoTen,
    sdt: r.sdt,
    email: r.email,
    chuc_danh: r.chucDanh,
    dia_chi: r.diaChi,
    ngt_code: r.ngtCode,
    nguoi_phu_trach: r.nguoiPhuTrach,
    ten_nguoi_phu_trach: ten(r.nguoiPhuTrach),
    ghi_chu: r.ghiChu,
    created_at: iso(r.createdAt),
    updated_at: iso(r.updatedAt),
  };
}

/** Chuẩn hóa và kiểm SĐT, email (`ux_validContact_`). */
export function chuanLienLac<T extends { sdt?: string | null; email?: string | null }>(v: T): T {
  return {
    ...v,
    ...(v.sdt ? { sdt: chuan_sdt(v.sdt) } : {}),
    ...(v.email ? { email: chuan_email(v.email) } : {}),
  };
}

const COT = {
  ho_ten: 'hoTen',
  sdt: 'sdt',
  email: 'email',
  chuc_danh: 'chucDanh',
  dia_chi: 'diaChi',
  nguoi_phu_trach: 'nguoiPhuTrach',
  ghi_chu: 'ghiChu',
} as const;

function toColumns(input: Partial<ContactInput>): Partial<typeof lienHe.$inferInsert> {
  return Object.fromEntries(
    Object.entries(daGui(input)).map(([k, v]) => [COT[k as keyof typeof COT], v]),
  );
}

@Injectable()
export class ContactsService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly scope: ScopeService,
    private readonly audit: AuditService,
  ) {}

  async list(actor: UserActor, query: z.infer<typeof ContactQuery>) {
    const after = decodeCursor(query.cursor);
    const q = query.q;
    const sdt = khoaSdtHopLe(q);
    const rows = await this.db
      .select()
      .from(lienHe)
      .where(
        and(
          isNull(lienHe.deletedAt),
          this.scope.contactCondition(actor),
          query.nguoi_phu_trach ? eq(lienHe.nguoiPhuTrach, query.nguoi_phu_trach) : undefined,
          query.la_ngt === 'true' ? sql`coalesce(${lienHe.ngtCode}, '') <> ''` : undefined,
          query.la_ngt === 'false' ? sql`coalesce(${lienHe.ngtCode}, '') = ''` : undefined,
          query.ngt_code ? eq(lienHe.ngtCode, query.ngt_code) : undefined,
          q
            ? or(
                ...[lienHe.code, lienHe.hoTen, lienHe.sdt, lienHe.email, lienHe.chucDanh].map((c) =>
                  ilike(c, like(q)),
                ),
                sdt ? sql`${khoaSdtSql(lienHe.sdt)} like ${like(sdt)}` : undefined,
              )
            : undefined,
          after
            ? sql`(length(${lienHe.code}), ${lienHe.code}) < (length(${after}), ${after})`
            : undefined,
        ),
      )
      .orderBy(desc(sql`length(${lienHe.code})`), desc(lienHe.code))
      .limit(query.limit + 1);

    const page = paginate(rows, query.limit);
    const ids = page.rows.map((r) => r.id);
    const ten = await tenNguoiDung(
      this.db,
      page.rows.map((r) => r.nguoiPhuTrach),
    );
    const [dn, ch] = await Promise.all([this.doanhNghiepCua(ids), this.demCoHoi(ids)]);
    return {
      next_cursor: page.next_cursor,
      rows: page.rows.map((r) => {
        const d = dn.get(r.id) ?? [];
        return {
          ...toContact(r, ten),
          so_doanh_nghiep: d.length,
          doanh_nghiep: d.length ? d[0]! + (d.length > 1 ? ` +${d.length - 1}` : '') : null,
          so_co_hoi: ch.get(r.id)?.tong ?? 0,
          co_hoi_mo: ch.get(r.id)?.mo ?? 0,
        };
      }),
    };
  }

  /** Tên các doanh nghiệp gắn với từng liên hệ (đầu mối chính hoặc `kh_lien_he`). */
  private async doanhNghiepCua(ids: string[]): Promise<Map<string, string[]>> {
    const out = new Map<string, string[]>();
    if (!ids.length) return out;
    const list = sql.join(
      ids.map((id) => sql`${id}::uuid`),
      sql`, `,
    );
    const res = await this.db.execute<{ lien_he_id: string; ten: string }>(sql`
      select x.lien_he_id, coalesce(k.ten_dn, k.code) as ten
      from (
        select lien_he_id, id as khach_hang_id, 0 as thu_tu from crm.khach_hang
          where lien_he_id in (${list}) and deleted_at is null
        union all
        select lien_he_id, khach_hang_id, 1 from crm.kh_lien_he
          where lien_he_id in (${list}) and deleted_at is null
      ) x join crm.khach_hang k on k.id = x.khach_hang_id and k.deleted_at is null
      group by x.lien_he_id, k.id
      order by min(x.thu_tu), k.code`);
    for (const r of res.rows) out.set(r.lien_he_id, [...(out.get(r.lien_he_id) ?? []), r.ten]);
    return out;
  }

  private async demCoHoi(ids: string[]) {
    const out = new Map<string, { tong: number; mo: number }>();
    if (!ids.length) return out;
    const rows = await this.db
      .select({
        id: coHoi.lienHeId,
        tong: sql<number>`count(*)::int`,
        mo: sql<number>`(count(*) filter (where ${coHoi.giaiDoan} is distinct from 'thang' and ${coHoi.giaiDoan} is distinct from 'thua'))::int`,
      })
      .from(coHoi)
      .where(and(isNull(coHoi.deletedAt), sql`${coHoi.lienHeId} in ${ids}`))
      .groupBy(coHoi.lienHeId);
    for (const r of rows) out.set(r.id!, { tong: r.tong, mo: r.mo });
    return out;
  }

  /** Liên hệ trong phạm vi; `lock` để sửa. */
  async find(actor: UserActor, id: string, tx: DbOrTx = this.db, lock = false): Promise<LienHe> {
    const query = tx
      .select()
      .from(lienHe)
      .where(and(eq(lienHe.id, id), isNull(lienHe.deletedAt), this.scope.contactCondition(actor)));
    const [row] = await (lock ? query.for('update') : query);
    if (!row) throw notFound('Không tìm thấy người liên hệ hoặc bạn không phụ trách người này.');
    return row;
  }

  async get(actor: UserActor, id: string) {
    const r = await this.find(actor, id);
    const ten = await tenNguoiDung(this.db, [r.nguoiPhuTrach]);

    const chinh = await this.db
      .select()
      .from(khachHang)
      .where(and(eq(khachHang.lienHeId, id), isNull(khachHang.deletedAt)));
    const phu = await this.db
      .select({ kh: khachHang, vaiTro: khLienHe.vaiTro })
      .from(khLienHe)
      .innerJoin(khachHang, eq(khachHang.id, khLienHe.khachHangId))
      .where(
        and(eq(khLienHe.lienHeId, id), isNull(khLienHe.deletedAt), isNull(khachHang.deletedAt)),
      );
    // `lk_ofLH_`: đầu mối chính là "Chủ DN"; vai trò ở KH_LienHe ghi đè.
    const dn = new Map(
      chinh.map((k) => [k.id, { kh: k, vai_tro: 'Chủ DN' as string | null, la_chinh: true }]),
    );
    for (const { kh, vaiTro } of phu) {
      const cu = dn.get(kh.id);
      dn.set(kh.id, {
        kh,
        vai_tro: vaiTro || cu?.vai_tro || null,
        la_chinh: cu?.la_chinh ?? false,
      });
    }
    const trongPhamVi = dn.size
      ? await this.db
          .select({ id: khachHang.id })
          .from(khachHang)
          .where(
            and(sql`${khachHang.id} in ${[...dn.keys()]}`, khachTrongPhamVi(this.scope, actor)),
          )
      : [];
    const quyen = new Set(trongPhamVi.map((x) => x.id));

    return {
      lien_he: toContact(r, ten),
      doanh_nghiep: [...dn.values()].map(({ kh, vai_tro, la_chinh }) => ({
        id: kh.id,
        code: kh.code,
        ten_dn: kh.tenDn,
        mst: kh.mst,
        vai_tro,
        la_chinh,
        trang_thai: kh.trangThai,
        tinh_trang: kh.tinhTrang,
        co_quyen: quyen.has(kh.id),
      })),
      co_hoi: await leadViews(
        this.db,
        and(eq(coHoi.lienHeId, id), this.scope.leadCondition(actor))!,
        'moi_nhat',
      ),
    };
  }

  /** Chặn trùng SĐT (`lh_save_`). Chỉ lộ tên khi người gửi xem được liên hệ trùng. */
  async kiemTrungSdt(
    tx: DbOrTx,
    actor: UserActor,
    sdt: string,
    boQua: string | null,
    /** Người trùng này được chấp nhận nếu người làm thấy được (gắn lại vào khách). */
    dungLai: string | null = null,
  ) {
    const dup = await this.timTheoSdt(tx, sdt);
    if (!dup || dup.id === boQua) return;
    const [thay] = await tx
      .select({ id: lienHe.id })
      .from(lienHe)
      .where(and(eq(lienHe.id, dup.id), this.scope.contactCondition(actor)));
    if (thay && dup.id === dungLai) return;
    throw new ProblemError(
      409,
      'trung_sdt',
      thay
        ? `Số ${sdt} đã có trong danh bạ: ${dup.hoTen} (${dup.code}).`
        : `Số ${sdt} đã có trong danh bạ (${dup.code}, do nhân viên khác chăm sóc). ` +
            'Nhờ quản lý chuyển người liên hệ này cho bạn.',
    );
  }

  /** `lh_byPhone_`. Gọi sau `khoaGhi(tx, 'lien_he.sdt')` khi định ghi. */
  async timTheoSdt(tx: DbOrTx, sdt: string): Promise<LienHe | undefined> {
    const key = khoaSdtHopLe(sdt);
    if (!key) return undefined;
    const [row] = await tx
      .select()
      .from(lienHe)
      .where(and(isNull(lienHe.deletedAt), sql`${khoaSdtSql(lienHe.sdt)} = ${key}`))
      .orderBy(sql`length(${lienHe.code})`, lienHe.code)
      .limit(1);
    return row;
  }

  /** Thêm liên hệ mới; người gọi đã kiểm trùng SĐT. */
  async insert(
    tx: DbOrTx,
    actor: UserActor,
    input: Partial<ContactInput> & { ho_ten: string },
    ctx: RequestContext,
  ): Promise<LienHe> {
    const [row] = await tx
      .insert(lienHe)
      .values({
        ...toColumns(input),
        code: await nextCode(tx, 'crm.lien_he'),
        nguoiPhuTrach: input.nguoi_phu_trach ?? actor.id,
        createdBy: actor.id,
        updatedBy: actor.id,
      })
      .returning();
    await this.audit.record(
      { actor, action: 'lien_he.tao', entity: 'crm.lien_he', entityId: row!.id, after: row, ctx },
      tx,
    );
    return row!;
  }

  async create(tx: DbOrTx, actor: UserActor, raw: ContactInput, ctx: RequestContext) {
    const input = chuanLienLac(raw);
    if (!input.ho_ten) throw invalid('Nhập họ tên người liên hệ.');
    if (input.nguoi_phu_trach) {
      await this.kiemPhuTrach(tx, actor, input.nguoi_phu_trach, null);
    }
    if (input.sdt) {
      await khoaGhi(tx, 'lien_he.sdt');
      await this.kiemTrungSdt(tx, actor, input.sdt, null);
    }
    const row = await this.insert(tx, actor, { ...input, ho_ten: input.ho_ten }, ctx);
    return toContact(row, await tenNguoiDung(tx, [row.nguoiPhuTrach]));
  }

  private kiemPhuTrach(tx: DbOrTx, actor: UserActor, moi: string, cu: string | null) {
    return kiemGiaoViec(
      tx,
      this.scope,
      actor,
      moi,
      cu,
      'Chỉ giao người liên hệ cho nhân viên trong nhóm của bạn.',
    );
  }

  async update(
    actor: UserActor,
    id: string,
    version: number,
    raw: ContactInput,
    ctx: RequestContext,
  ) {
    const input = chuanLienLac(raw);
    if (input.ho_ten === null) throw invalid('Nhập họ tên người liên hệ.');
    if (input.nguoi_phu_trach === null) throw invalid('Người liên hệ phải có người chăm sóc.');
    return this.db.transaction(async (tx) => {
      if (input.sdt) await khoaGhi(tx, 'lien_he.sdt');
      const cur = await this.find(actor, id, tx, true);
      if (cur.version !== version) throw versionConflict();
      if (input.nguoi_phu_trach) {
        await this.kiemPhuTrach(tx, actor, input.nguoi_phu_trach, cur.nguoiPhuTrach);
      }
      if (input.sdt && input.sdt !== cur.sdt) {
        await this.kiemTrungSdt(tx, actor, input.sdt, cur.id);
      }
      const [row] = await tx
        .update(lienHe)
        .set({
          ...toColumns(input),
          version: cur.version + 1,
          updatedAt: new Date(),
          updatedBy: actor.id,
        })
        .where(eq(lienHe.id, id))
        .returning();
      await this.audit.record(
        {
          actor,
          action: 'lien_he.sua',
          entity: 'crm.lien_he',
          entityId: id,
          before: cur,
          after: row,
          ctx,
        },
        tx,
      );
      return toContact(row!, await tenNguoiDung(tx, [row!.nguoiPhuTrach]));
    });
  }
}
