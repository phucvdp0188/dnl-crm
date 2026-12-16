/**
 * Bình luận nội bộ trên công việc và dự án, viết lại `Workflow.js:cmt_list_`, `cmt_post_`,
 * `cmt_mentionable_`, `Projects.js:da_post_`. Ai mở được bản ghi thì xem và viết; không sửa, không xóa.
 */
import { THAM_CHIEU_TEP } from '@dnl/domain';
import { Inject, Injectable } from '@nestjs/common';
import { and, asc, desc, eq, inArray, isNull } from 'drizzle-orm';
import { z } from 'zod';
import { AuditService, type RequestContext } from '../audit/audit.service.js';
import type { UserActor } from '../auth/actor.js';
import { invalid, tenNguoiDung } from '../common/chung.js';
import { nextCode } from '../common/code-sequence.js';
import { guiThongBao } from '../common/thong-bao.js';
import { DB, type Db, type DbOrTx } from '../db/client.js';
import {
  congViecBinhLuan,
  duAn,
  duAnBinhLuan,
  khachHang,
  roles,
  users,
} from '../db/schema/index.js';
import { ScopeService } from '../scope/scope.service.js';
import { kiemThamChieuTep } from '../tep/tham-chieu.js';
import { nguoiDuAn, ProjectsService } from './projects.service.js';
import { TasksService } from './tasks.service.js';

const link = z.union([z.url({ protocol: /^https?$/ }).max(1000), z.string().regex(THAM_CHIEU_TEP)]);
export const CommentCreateBody = z.strictObject({
  noi_dung: z.string().trim().max(4000).default(''),
  file_dinh_kem: link.optional(),
  nhac_ten: z.array(z.uuid()).max(30).default([]),
});

/** Số bình luận gần nhất trả về (`cmt_list_`). */
const TOI_DA = 300;

export type LoaiBinhLuan = 'cong_viec' | 'du_an';

/** Bản ghi đang được trao đổi. */
interface DoiTuong {
  loai: LoaiBinhLuan;
  id: string;
  code: string;
  ten: string;
  link: string;
  khachHangId: string | null;
  /** Người liên quan, được báo khi có trao đổi. */
  lienQuan: (string | null)[];
  thanhVienDuAn: string[];
}

interface Dong {
  id: string;
  code: string;
  luc: Date | null;
  nguoi: string | null;
  noiDung: string | null;
  fileDinhKem: string | null;
  nhacTen: string[] | null;
}

@Injectable()
export class CommentsService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly scope: ScopeService,
    private readonly audit: AuditService,
    private readonly tasks: TasksService,
    private readonly projects: ProjectsService,
  ) {}

  private async doiTuong(
    tx: DbOrTx,
    actor: UserActor,
    loai: LoaiBinhLuan,
    id: string,
  ): Promise<DoiTuong> {
    if (loai === 'du_an') {
      const d = await this.projects.find(actor, id, tx);
      const thanhVien = nguoiDuAn(d);
      return {
        loai,
        id,
        code: d.code,
        ten: d.tenDa ?? d.code,
        link: `projects/${id}`,
        khachHangId: d.khachHangId,
        lienQuan: thanhVien,
        thanhVienDuAn: thanhVien,
      };
    }
    const v = await this.tasks.find(actor, id, tx);
    const [d] = v.duAnId ? await tx.select().from(duAn).where(eq(duAn.id, v.duAnId)) : [];
    return {
      loai,
      id,
      code: v.code,
      ten: v.tieuDe ?? v.code,
      link: `tasks/${id}`,
      khachHangId: v.khachHangId,
      lienQuan: [
        v.nguoiThucHien,
        v.nguoiGiamSat,
        v.nguoiGiao,
        ...(v.nguoiPhoiHop ?? []),
        d?.quanLyDa ?? null,
      ],
      thanhVienDuAn: d ? nguoiDuAn(d) : [],
    };
  }

  /** `cmt_mentionable_`: người liên quan, nhóm của mình, người phụ trách khách, thành viên dự án. */
  private async nhacDuoc(tx: DbOrTx, actor: UserActor, dt: DoiTuong) {
    const [kh] = dt.khachHangId
      ? await tx
          .select({
            a: khachHang.nvPhuTrach,
            b: khachHang.truongNhom,
            c: khachHang.nvPhapLy,
          })
          .from(khachHang)
          .where(eq(khachHang.id, dt.khachHangId))
      : [];
    const [toi] = await tx
      .select({ ql: users.quanLyTrucTiep })
      .from(users)
      .where(eq(users.id, actor.id));
    const ids = [
      ...dt.lienQuan,
      ...(await this.scope.userIdsInScope(actor, tx)),
      kh?.a,
      kh?.b,
      kh?.c,
      ...dt.thanhVienDuAn,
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

  private async views(tx: DbOrTx, ds: readonly Dong[]) {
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

  private doc(tx: DbOrTx, loai: LoaiBinhLuan, id: string): Promise<Dong[]> {
    const bang = loai === 'cong_viec' ? congViecBinhLuan : duAnBinhLuan;
    const cha = loai === 'cong_viec' ? congViecBinhLuan.congViecId : duAnBinhLuan.duAnId;
    return tx
      .select()
      .from(bang)
      .where(and(eq(cha, id), isNull(bang.deletedAt)))
      .orderBy(desc(bang.luc), desc(bang.code))
      .limit(TOI_DA);
  }

  async list(actor: UserActor, loai: LoaiBinhLuan, id: string) {
    const dt = await this.doiTuong(this.db, actor, loai, id);
    const ds = await this.doc(this.db, loai, id);
    return {
      rows: await this.views(this.db, ds.reverse()),
      nhac_duoc: await this.nhacDuoc(this.db, actor, dt),
    };
  }

  async create(
    tx: DbOrTx,
    actor: UserActor,
    loai: LoaiBinhLuan,
    id: string,
    input: z.infer<typeof CommentCreateBody>,
    ctx: RequestContext,
  ) {
    const dt = await this.doiTuong(tx, actor, loai, id);
    if (!input.noi_dung && !input.file_dinh_kem) throw invalid('Nhập nội dung trao đổi.');
    await kiemThamChieuTep(tx, loai, id, [input.file_dinh_kem]);
    const duoc = new Set((await this.nhacDuoc(tx, actor, dt)).map((u) => u.id));
    const nhac = [...new Set(input.nhac_ten)].filter((u) => duoc.has(u));
    const chung = {
      luc: new Date(),
      nguoi: actor.id,
      noiDung: input.noi_dung || null,
      fileDinhKem: input.file_dinh_kem ?? null,
      nhacTen: nhac,
      createdBy: actor.id,
      updatedBy: actor.id,
    };
    const entity =
      loai === 'cong_viec' ? 'ops.cong_viec_binh_luan' : ('ops.du_an_binh_luan' as const);
    const code = await nextCode(tx, entity);
    const [row] =
      loai === 'cong_viec'
        ? await tx
            .insert(congViecBinhLuan)
            .values({ ...chung, code, congViecId: id })
            .returning()
        : await tx
            .insert(duAnBinhLuan)
            .values({ ...chung, code, duAnId: id })
            .returning();
    await this.audit.record(
      { actor, action: `${loai}.binh_luan`, entity, entityId: row!.id, after: row, ctx },
      tx,
    );

    const [toi] = await tx.select({ ten: users.hoTen }).from(users).where(eq(users.id, actor.id));
    const noi = `${loai === 'cong_viec' ? 'việc' : 'dự án'} ${dt.code}: ${dt.ten}`;
    const tom = [input.noi_dung.slice(0, 160), input.file_dinh_kem ? '📎 file đính kèm' : '']
      .filter(Boolean)
      .join(' · ');
    await guiThongBao(tx, {
      den: nhac,
      nguoiGui: actor.id,
      loai: 'nhac',
      tieuDe: `${toi?.ten ?? ''} nhắc bạn trong ${noi}`,
      noiDung: tom,
      link: dt.link,
    });
    await guiThongBao(tx, {
      den: dt.lienQuan.filter((u) => !!u && !nhac.includes(u)),
      nguoiGui: actor.id,
      loai: loai === 'cong_viec' ? 'cv' : 'da',
      tieuDe: `${toi?.ten ?? ''} trao đổi trong ${noi}`,
      noiDung: tom,
      link: dt.link,
    });
    return (await this.views(tx, [row!]))[0]!;
  }
}
