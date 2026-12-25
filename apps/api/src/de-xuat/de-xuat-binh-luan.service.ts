/** Trao đổi trên đề xuất (`Workflow.js:cmt_*` nhánh `DX`). Ai xem được thì xem và viết. */
import { nguoi_lien_quan, THAM_CHIEU_TEP } from '@dnl/domain';
import { Inject, Injectable } from '@nestjs/common';
import { and, asc, desc, eq, inArray, isNull } from 'drizzle-orm';
import { z } from 'zod';
import { AuditService, type RequestContext } from '../audit/audit.service.js';
import type { UserActor } from '../auth/actor.js';
import { invalid, tenNguoiDung } from '../common/chung.js';
import { nextCode } from '../common/code-sequence.js';
import { chiNhanVien } from '../common/du-lieu.js';
import { guiThongBao } from '../common/thong-bao.js';
import { DB, type Db, type DbOrTx } from '../db/client.js';
import { deXuatBinhLuan, khachHang, roles, users } from '../db/schema/index.js';
import { ScopeService } from '../scope/scope.service.js';
import { kiemThamChieuTep } from '../tep/tham-chieu.js';
import { linkDeXuat, timDeXuat, type DeXuat } from './de-xuat-chung.js';

const link = z.union([z.url({ protocol: /^https?$/ }).max(1000), z.string().regex(THAM_CHIEU_TEP)]);
export const RequestCommentBody = z.strictObject({
  noi_dung: z.string().trim().max(4000).default(''),
  file_dinh_kem: link.optional(),
  nhac_ten: z.array(z.uuid()).max(30).default([]),
});

const TOI_DA = 300;

@Injectable()
export class DeXuatBinhLuanService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly scope: ScopeService,
    private readonly audit: AuditService,
  ) {}

  /** `cmt_mentionable_`: người liên quan, nhóm của mình, người phụ trách khách, quản lý trực tiếp. */
  private async nhacDuoc(tx: DbOrTx, actor: UserActor, d: DeXuat) {
    const [kh] = d.khachHangId
      ? await tx.select().from(khachHang).where(eq(khachHang.id, d.khachHangId))
      : [];
    const [toi] = await tx
      .select({ ql: users.quanLyTrucTiep })
      .from(users)
      .where(eq(users.id, actor.id));
    const ids = [
      ...nguoi_lien_quan(d.nguoiTao ?? '', d.buoc),
      ...(await this.scope.userIdsInScope(actor, tx)),
      kh?.nvPhuTrach,
      kh?.truongNhom,
      kh?.nvPhapLy,
      toi?.ql,
    ].filter((x): x is string => !!x && x !== actor.id);
    if (!ids.length) return [];
    return tx
      .select({ id: users.id, ho_ten: users.hoTen, vai_tro: roles.code })
      .from(users)
      .innerJoin(roles, eq(roles.id, users.roleId))
      .where(
        and(
          inArray(users.id, [...new Set(ids)]),
          isNull(users.deletedAt),
          eq(users.status, 'hoat_dong'),
          eq(roles.actorType, 'staff'),
        ),
      )
      .orderBy(asc(users.hoTen), asc(users.id));
  }

  private async views(tx: DbOrTx, ds: readonly (typeof deXuatBinhLuan.$inferSelect)[]) {
    const ten = await tenNguoiDung(
      tx,
      ds.flatMap((r) => [r.nguoi, ...(r.nhacTen ?? [])]),
    );
    return ds.map((r) => ({
      id: r.id,
      code: r.code,
      luc: r.luc?.toISOString() ?? null,
      nguoi: r.nguoi,
      ten_nguoi: ten(r.nguoi),
      noi_dung: r.noiDung,
      file_dinh_kem: r.fileDinhKem,
      nhac_ten: r.nhacTen ?? [],
      ten_nhac_ten: (r.nhacTen ?? []).map((u) => ten(u) ?? ''),
    }));
  }

  async list(actor: UserActor, id: string) {
    chiNhanVien(actor);
    const d = await timDeXuat(this.db, this.scope, actor, id);
    const ds = await this.db
      .select()
      .from(deXuatBinhLuan)
      .where(and(eq(deXuatBinhLuan.deXuatId, id), isNull(deXuatBinhLuan.deletedAt)))
      .orderBy(desc(deXuatBinhLuan.luc), desc(deXuatBinhLuan.code))
      .limit(TOI_DA);
    return {
      rows: await this.views(this.db, ds.reverse()),
      nhac_duoc: await this.nhacDuoc(this.db, actor, d),
    };
  }

  async create(
    tx: DbOrTx,
    actor: UserActor,
    id: string,
    input: z.infer<typeof RequestCommentBody>,
    ctx: RequestContext,
  ) {
    chiNhanVien(actor);
    const d = await timDeXuat(tx, this.scope, actor, id);
    if (!input.noi_dung && !input.file_dinh_kem) throw invalid('Nhập nội dung trao đổi.');
    await kiemThamChieuTep(tx, 'de_xuat', id, [input.file_dinh_kem]);
    const duoc = new Set((await this.nhacDuoc(tx, actor, d)).map((u) => u.id));
    const nhac = [...new Set(input.nhac_ten)].filter((u) => duoc.has(u));
    const [row] = await tx
      .insert(deXuatBinhLuan)
      .values({
        code: await nextCode(tx, 'ops.de_xuat_binh_luan'),
        deXuatId: id,
        luc: new Date(),
        nguoi: actor.id,
        noiDung: input.noi_dung || null,
        fileDinhKem: input.file_dinh_kem ?? null,
        nhacTen: nhac,
        createdBy: actor.id,
        updatedBy: actor.id,
      })
      .returning();
    await this.audit.record(
      {
        actor,
        action: 'de_xuat.binh_luan',
        entity: 'ops.de_xuat_binh_luan',
        entityId: row!.id,
        after: row,
        ctx,
      },
      tx,
    );
    const noi = `đề xuất ${d.code}: ${d.tieuDe}`;
    const tom = [input.noi_dung.slice(0, 160), input.file_dinh_kem ? '📎 file đính kèm' : '']
      .filter(Boolean)
      .join(' · ');
    await guiThongBao(tx, {
      den: nhac,
      nguoiGui: actor.id,
      loai: 'nhac',
      tieuDe: `${actor.hoTen} nhắc bạn trong ${noi}`,
      noiDung: tom,
      link: linkDeXuat(id),
    });
    await guiThongBao(tx, {
      den: nguoi_lien_quan(d.nguoiTao ?? '', d.buoc).filter((u) => !nhac.includes(u)),
      nguoiGui: actor.id,
      loai: 'dx',
      tieuDe: `${actor.hoTen} trao đổi trong ${noi}`,
      noiDung: tom,
      link: linkDeXuat(id),
    });
    return (await this.views(tx, [row!]))[0]!;
  }
}
