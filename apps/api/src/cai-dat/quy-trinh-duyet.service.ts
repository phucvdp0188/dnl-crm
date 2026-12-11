/**
 * Quy trình kiểm tra, duyệt theo loại báo cáo (`CH_QuyTrinhDuyet`): mọi nhân viên đọc, `CAIDAT` ghi.
 * Phiếu đã gửi duyệt giữ cờ đã chốt lúc gửi; sửa ở đây chỉ tác động lần gửi sau.
 */
import { ENUM_VIEC_DINH_KY, kiem_quy_trinh, QUY_TRINH_MAC_DINH } from '@dnl/domain';
import { Inject, Injectable } from '@nestjs/common';
import { and, asc, eq, isNull, ne } from 'drizzle-orm';
import { z } from 'zod';
import { AuditService, type RequestContext } from '../audit/audit.service.js';
import type { UserActor } from '../auth/actor.js';
import { daGui, khoaGhi, maEnum, notFound, text } from '../common/chung.js';
import { vaoCot } from '../common/cot.js';
import { chiNhanVien } from '../common/du-lieu.js';
import { ProblemError } from '../common/problem.js';
import { versionConflict } from '../common/version.js';
import { DB, type Db, type DbOrTx } from '../db/client.js';
import { danhMuc, mauCongViec, quyTrinhDuyet } from '../db/schema/index.js';
import { maChuaDung } from './ma.js';

const E = ENUM_VIEC_DINH_KY;
const TINH_TRANG = E.TINH_TRANG_PS_CH.ma as [string, ...string[]];

const co = {
  duyet_tn: z.boolean(),
  duyet_gd: z.boolean(),
  duyet_kh: z.boolean(),
  xac_nhan_sau_nop: z.boolean(),
  nop_cq: z.boolean(),
  cho_chap_nhan: z.boolean(),
  bat_buoc_file: z.boolean(),
};
const loaiBc = z.string().trim().min(1).max(200);

export const WorkflowCreateBody = z.strictObject({
  loai_bc: loaiBc,
  ky: maEnum(E.KY_BC.ma),
  tinh_trang_ps: z.enum(TINH_TRANG),
  ...co,
  ghi_chu: text(1000),
});
export const WorkflowPatchBody = WorkflowCreateBody.partial();

type Dong = typeof quyTrinhDuyet.$inferSelect;

const view = (d: Dong) => ({
  id: d.id,
  code: d.code,
  version: d.version,
  loai_bc: d.loaiBc,
  ky: d.ky,
  tinh_trang_ps: d.tinhTrangPs,
  duyet_tn: d.duyetTn,
  duyet_gd: d.duyetGd,
  duyet_kh: d.duyetKh,
  xac_nhan_sau_nop: d.xacNhanSauNop,
  nop_cq: d.nopCq,
  cho_chap_nhan: d.choChapNhan,
  bat_buoc_file: d.batBuocFile,
  ghi_chu: d.ghiChu,
});

@Injectable()
export class QuyTrinhDuyetService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly audit: AuditService,
  ) {}

  async list(actor: UserActor) {
    chiNhanVien(actor);
    const ds = await this.db
      .select()
      .from(quyTrinhDuyet)
      .where(isNull(quyTrinhDuyet.deletedAt))
      .orderBy(asc(quyTrinhDuyet.loaiBc), asc(quyTrinhDuyet.tinhTrangPs));
    const dm = await this.db
      .select({ loai: danhMuc.giaTri })
      .from(danhMuc)
      .where(and(eq(danhMuc.nhom, 'LoaiBaoCao'), isNull(danhMuc.deletedAt)));
    const mau = await this.db
      .select({ loai: mauCongViec.loaiBc })
      .from(mauCongViec)
      .where(isNull(mauCongViec.deletedAt));
    const loai = [...ds.map((d) => d.loaiBc), ...[...dm, ...mau].map((x) => x.loai)];
    return {
      rows: ds.map(view),
      /** Loại không có dòng nào khớp thì dùng bộ này (Q7). */
      mac_dinh: QUY_TRINH_MAC_DINH,
      loai_bc: [...new Set(loai.filter((x): x is string => !!x))].sort((a, b) =>
        a.localeCompare(b, 'vi'),
      ),
    };
  }

  private async khoa(tx: DbOrTx, id: string, version: number): Promise<Dong> {
    const [row] = await tx
      .select()
      .from(quyTrinhDuyet)
      .where(and(eq(quyTrinhDuyet.id, id), isNull(quyTrinhDuyet.deletedAt)))
      .for('update');
    if (!row) throw notFound('Không tìm thấy quy trình duyệt.');
    if (row.version !== version) throw versionConflict();
    return row;
  }

  /** Kiểm bản ghi sau khi gộp: ràng buộc giữa các cờ và trùng (loại báo cáo, tình trạng phát sinh). */
  private async kiem(tx: DbOrTx, sau: ReturnType<typeof view>, tru?: string) {
    kiem_quy_trinh(sau);
    const [trung] = await tx
      .select({ id: quyTrinhDuyet.id })
      .from(quyTrinhDuyet)
      .where(
        and(
          eq(quyTrinhDuyet.loaiBc, sau.loai_bc),
          eq(quyTrinhDuyet.tinhTrangPs, sau.tinh_trang_ps),
          isNull(quyTrinhDuyet.deletedAt),
          tru ? ne(quyTrinhDuyet.id, tru) : undefined,
        ),
      );
    if (trung) {
      throw new ProblemError(
        409,
        'trung_quy_trinh',
        'Loại báo cáo này đã có quy trình cho tình trạng phát sinh đó.',
      );
    }
  }

  private ghiNhatKy(
    tx: DbOrTx,
    actor: UserActor,
    action: string,
    id: string,
    ctx: RequestContext,
    before?: Dong,
    after?: Dong,
  ) {
    return this.audit.record(
      { actor, action, entity: 'sys.quy_trinh_duyet', entityId: id, before, after, ctx },
      tx,
    );
  }

  async create(
    tx: DbOrTx,
    actor: UserActor,
    input: z.infer<typeof WorkflowCreateBody>,
    ctx: RequestContext,
  ) {
    chiNhanVien(actor);
    await khoaGhi(tx, 'quy_trinh_duyet');
    await this.kiem(tx, { ky: null, ghi_chu: null, ...daGui(input) } as ReturnType<typeof view>);
    const [row] = await tx
      .insert(quyTrinhDuyet)
      .values({
        ...(vaoCot<Dong>(input) as typeof quyTrinhDuyet.$inferInsert),
        code: await maChuaDung(tx, 'sys.quy_trinh_duyet'),
        createdBy: actor.id,
        updatedBy: actor.id,
      })
      .returning();
    await this.ghiNhatKy(tx, actor, 'quy_trinh_duyet.tao', row!.id, ctx, undefined, row);
    return view(row!);
  }

  async update(
    actor: UserActor,
    id: string,
    version: number,
    input: z.infer<typeof WorkflowPatchBody>,
    ctx: RequestContext,
  ) {
    chiNhanVien(actor);
    return this.db.transaction(async (tx) => {
      await khoaGhi(tx, 'quy_trinh_duyet');
      const cu = await this.khoa(tx, id, version);
      await this.kiem(tx, { ...view(cu), ...daGui(input) } as ReturnType<typeof view>, id);
      const [row] = await tx
        .update(quyTrinhDuyet)
        .set({
          ...vaoCot<Dong>(input),
          version: cu.version + 1,
          updatedAt: new Date(),
          updatedBy: actor.id,
        })
        .where(eq(quyTrinhDuyet.id, id))
        .returning();
      await this.ghiNhatKy(tx, actor, 'quy_trinh_duyet.sua', id, ctx, cu, row);
      return view(row!);
    });
  }

  async remove(actor: UserActor, id: string, version: number, ctx: RequestContext) {
    chiNhanVien(actor);
    await this.db.transaction(async (tx) => {
      const cu = await this.khoa(tx, id, version);
      await tx
        .update(quyTrinhDuyet)
        .set({
          deletedAt: new Date(),
          version: cu.version + 1,
          updatedAt: new Date(),
          updatedBy: actor.id,
        })
        .where(eq(quyTrinhDuyet.id, id));
      await this.ghiNhatKy(tx, actor, 'quy_trinh_duyet.xoa', id, ctx, cu);
    });
  }
}
