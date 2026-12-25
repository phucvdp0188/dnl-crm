/** Báo cáo công việc định kỳ (`StaffOps.js:bcnv_*`): Nháp → Đã gửi → Đã xem. */
import { khoang_ky_nv, ky_goi_y_nv, ngay_viet_nam, nhan_ky_nv, type LoaiKyNv } from '@dnl/domain';
import { Inject, Injectable } from '@nestjs/common';
import { and, eq, isNull } from 'drizzle-orm';
import { z } from 'zod';
import { AuditService, type RequestContext } from '../audit/audit.service.js';
import { can, type UserActor } from '../auth/actor.js';
import {
  khoaGhi,
  notFound,
  outOfScope,
  tenNguoiDung,
  text,
  timNhanVien,
  uuidRef,
} from '../common/chung.js';
import { nextCode } from '../common/code-sequence.js';
import { pageQuery, paginate } from '../common/cursor.js';
import { chiNhanVien } from '../common/du-lieu.js';
import { ProblemError } from '../common/problem.js';
import { guiThongBao } from '../common/thong-bao.js';
import { versionConflict } from '../common/version.js';
import { DB, type Db, type DbOrTx } from '../db/client.js';
import { baoCaoNv, users } from '../db/schema/index.js';
import { ScopeService } from '../scope/scope.service.js';
import { canCoQuyen, dieuKienNv, nhanVienDangLam, sauCursor, thuTuMoi } from './chung.js';
import { soLieuNhanVien } from './du-lieu.js';

const LOAI = ['tuan', 'thang', 'quy', 'nam'] as const;

const noiDung = {
  ket_qua: text(4000),
  kho_khan: text(4000),
  ke_hoach: text(4000),
  de_xuat: text(4000),
  nguoi_nhan: uuidRef,
};

export const StaffReportBody = z.strictObject({
  nhan_vien_id: z.uuid().optional(),
  loai_ky: z.enum(LOAI),
  ky: z.string().trim().min(1).max(10),
  ...noiDung,
});
export const StaffReportPatch = z.strictObject(noiDung);
export const ReviewBody = z.strictObject({ nhan_xet: text(4000) });
export const StaffReportQuery = z.object({
  nhan_vien_id: z.uuid().optional(),
  loai_ky: z.enum(LOAI).optional(),
  trang_thai: z.enum(['nhap', 'da_gui', 'da_xem']).optional(),
  ky: z.string().trim().max(10).optional(),
  ...pageQuery,
});

type Row = typeof baoCaoNv.$inferSelect;

const COT = {
  ket_qua: 'ketQua',
  kho_khan: 'khoKhan',
  ke_hoach: 'keHoach',
  de_xuat: 'deXuat',
  nguoi_nhan: 'nguoiNhan',
} as const;

function cotGui(input: z.infer<typeof StaffReportPatch>): Partial<Row> {
  const ra: Record<string, unknown> = {};
  for (const [k, cot] of Object.entries(COT)) {
    const v = input[k as keyof typeof COT];
    if (v !== undefined) ra[cot] = v;
  }
  return ra;
}

@Injectable()
export class BaoCaoNvService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly scope: ScopeService,
    private readonly audit: AuditService,
  ) {}

  private dieuKien(actor: UserActor) {
    return dieuKienNv(this.scope, actor, [baoCaoNv.nhanVienId], [baoCaoNv.nguoiNhan]);
  }

  private doc(actor: UserActor): void {
    chiNhanVien(actor);
    canCoQuyen(actor, 'BCNV_LAP', 'BCNV_XEM');
  }

  async tim(tx: DbOrTx, actor: UserActor, id: string, khoa = false): Promise<Row> {
    this.doc(actor);
    const q = tx
      .select()
      .from(baoCaoNv)
      .where(and(eq(baoCaoNv.id, id), isNull(baoCaoNv.deletedAt), this.dieuKien(actor)));
    const [row] = khoa ? await q.for('update') : await q;
    if (!row) throw notFound();
    return row;
  }

  private quyen(actor: UserActor, r: Row) {
    const cua = r.nhanVienId === actor.id;
    const nhap = r.trangThai === 'nhap';
    const sua = nhap && can(actor, 'BCNV_LAP') && (cua || can(actor, 'BCNV_XEM'));
    return {
      sua,
      gui: sua,
      nhan_xet: !nhap && !cua && can(actor, 'BCNV_XEM'),
      xoa: nhap && can(actor, 'BCNV_LAP') && (cua || actor.roleCode === 'AD'),
    };
  }

  private async views(tx: DbOrTx, actor: UserActor, ds: readonly Row[]) {
    const ten = await tenNguoiDung(
      tx,
      ds.flatMap((r) => [r.nhanVienId, r.nguoiNhan, r.nguoiXem]),
    );
    return ds.map((r) => ({
      id: r.id,
      code: r.code,
      version: r.version,
      nhan_vien_id: r.nhanVienId,
      ten_nhan_vien: ten(r.nhanVienId),
      loai_ky: r.loaiKy as LoaiKyNv,
      ky: r.ky,
      ky_text: nhan_ky_nv(r.loaiKy as LoaiKyNv, r.ky),
      tu_ngay: r.tuNgay,
      den_ngay: r.denNgay,
      so_lieu: r.soLieu,
      ket_qua: r.ketQua,
      kho_khan: r.khoKhan,
      ke_hoach: r.keHoach,
      de_xuat: r.deXuat,
      trang_thai: r.trangThai!,
      nguoi_nhan: r.nguoiNhan,
      ten_nguoi_nhan: ten(r.nguoiNhan),
      ngay_gui: r.ngayGui?.toISOString() ?? null,
      nhan_xet: r.nhanXet,
      nguoi_xem: r.nguoiXem,
      ten_nguoi_xem: ten(r.nguoiXem),
      ngay_xem: r.ngayXem?.toISOString() ?? null,
      quyen: this.quyen(actor, r),
    }));
  }

  private async view(tx: DbOrTx, actor: UserActor, r: Row) {
    return (await this.views(tx, actor, [r]))[0]!;
  }

  async get(actor: UserActor, id: string) {
    return this.view(this.db, actor, await this.tim(this.db, actor, id));
  }

  async list(actor: UserActor, query: z.infer<typeof StaffReportQuery>) {
    this.doc(actor);
    const rows = await this.db
      .select()
      .from(baoCaoNv)
      .where(
        and(
          isNull(baoCaoNv.deletedAt),
          this.dieuKien(actor),
          query.nhan_vien_id ? eq(baoCaoNv.nhanVienId, query.nhan_vien_id) : undefined,
          query.loai_ky ? eq(baoCaoNv.loaiKy, query.loai_ky) : undefined,
          query.trang_thai ? eq(baoCaoNv.trangThai, query.trang_thai) : undefined,
          query.ky ? eq(baoCaoNv.ky, query.ky.toUpperCase()) : undefined,
          sauCursor(baoCaoNv.code, query.cursor),
        ),
      )
      .orderBy(...thuTuMoi(baoCaoNv.code))
      .limit(query.limit + 1);
    const page = paginate(rows, query.limit);
    return { rows: await this.views(this.db, actor, page.rows), next_cursor: page.next_cursor };
  }

  /** Kỳ gợi ý (kỳ hiện tại rồi kỳ trước) của từng loại. */
  periods(actor: UserActor) {
    this.doc(actor);
    const goiY = ky_goi_y_nv(ngay_viet_nam());
    return {
      rows: LOAI.flatMap((loai) =>
        goiY[loai].map((ky) => ({
          loai_ky: loai,
          ky_text: nhan_ky_nv(loai, ky),
          ...khoang_ky_nv(loai, ky),
        })),
      ),
    };
  }

  /** Người nhận: nhân viên đang hoạt động, khác người được báo cáo (Q7). */
  private async kiemNguoiNhan(tx: DbOrTx, nhan: string, nv: string): Promise<void> {
    if (nhan === nv) throw new ProblemError(400, 'validation', 'Không gửi báo cáo cho chính mình.');
    await nhanVienDangLam(tx, nhan, 'Người nhận báo cáo');
  }

  async create(
    tx: DbOrTx,
    actor: UserActor,
    input: z.infer<typeof StaffReportBody>,
    ctx: RequestContext,
  ) {
    chiNhanVien(actor);
    canCoQuyen(actor, 'BCNV_LAP');
    const nv = input.nhan_vien_id ?? actor.id;
    if (nv !== actor.id) {
      canCoQuyen(actor, 'BCNV_XEM');
      if (!(await this.scope.userIdsInScope(actor, tx)).includes(nv)) {
        throw outOfScope('Chỉ lập báo cáo cho nhân viên trong nhóm của bạn.');
      }
    }
    const nhanVien = await timNhanVien(tx, nv);
    if (!nhanVien) throw new ProblemError(400, 'validation', 'Nhân viên không hợp lệ.');
    const khoang = khoang_ky_nv(input.loai_ky, input.ky);
    await khoaGhi(tx, `bao_cao_nv.${nv}`);
    const [co] = await tx
      .select({ code: baoCaoNv.code })
      .from(baoCaoNv)
      .where(
        and(
          eq(baoCaoNv.nhanVienId, nv),
          eq(baoCaoNv.loaiKy, input.loai_ky),
          eq(baoCaoNv.ky, khoang.ky),
          isNull(baoCaoNv.deletedAt),
        ),
      );
    if (co) {
      throw new ProblemError(
        409,
        'da_co_bao_cao',
        `Đã có báo cáo ${nhan_ky_nv(input.loai_ky, khoang.ky)} của ${nhanVien.ho_ten} (${co.code}). Mở báo cáo cũ để sửa.`,
      );
    }
    let nhan = input.nguoi_nhan ?? null;
    if (nhan) await this.kiemNguoiNhan(tx, nhan, nv);
    else if (nhanVien.quan_ly && nhanVien.quan_ly !== nv) {
      const [ql] = await tx
        .select({ s: users.status })
        .from(users)
        .where(and(eq(users.id, nhanVien.quan_ly), isNull(users.deletedAt)));
      if (ql?.s === 'hoat_dong' && (await timNhanVien(tx, nhanVien.quan_ly)))
        nhan = nhanVien.quan_ly;
    }
    const [row] = await tx
      .insert(baoCaoNv)
      .values({
        ...cotGui(input),
        code: await nextCode(tx, 'ops.bao_cao_nv'),
        nhanVienId: nv,
        loaiKy: input.loai_ky,
        ky: khoang.ky,
        tuNgay: khoang.tu,
        denNgay: khoang.den,
        soLieu: await soLieuNhanVien(tx, nv, khoang.tu, khoang.den),
        trangThai: 'nhap',
        nguoiNhan: nhan,
        createdBy: actor.id,
        updatedBy: actor.id,
      })
      .returning();
    await this.ghiNhatKy(tx, actor, 'bao_cao_nv.tao', null, row!, ctx);
    return this.view(tx, actor, row!);
  }

  private ghiNhatKy(
    tx: DbOrTx,
    actor: UserActor,
    action: string,
    before: Row | null,
    after: Row,
    ctx: RequestContext,
  ) {
    return this.audit.record(
      { actor, action, entity: 'ops.bao_cao_nv', entityId: after.id, before, after, ctx },
      tx,
    );
  }

  private async sua(
    tx: DbOrTx,
    actor: UserActor,
    cur: Row,
    patch: Partial<Row>,
    action: string,
    ctx: RequestContext,
  ): Promise<Row> {
    const [row] = await tx
      .update(baoCaoNv)
      .set({ ...patch, version: cur.version + 1, updatedAt: new Date(), updatedBy: actor.id })
      .where(eq(baoCaoNv.id, cur.id))
      .returning();
    await this.ghiNhatKy(tx, actor, action, cur, row!, ctx);
    return row!;
  }

  /** Bản nháp của người được sửa, đúng phiên bản. */
  private async nhap(tx: DbOrTx, actor: UserActor, id: string, version: number): Promise<Row> {
    const cur = await this.tim(tx, actor, id, true);
    if (cur.version !== version) throw versionConflict();
    if (cur.trangThai !== 'nhap') {
      throw new ProblemError(409, 'da_gui', 'Báo cáo đã gửi, không sửa được nội dung.');
    }
    if (!this.quyen(actor, cur).sua) {
      throw new ProblemError(403, 'forbidden', 'Bạn không có quyền sửa báo cáo này.');
    }
    return cur;
  }

  async update(
    tx: DbOrTx,
    actor: UserActor,
    id: string,
    version: number,
    input: z.infer<typeof StaffReportPatch>,
    ctx: RequestContext,
  ) {
    const cur = await this.nhap(tx, actor, id, version);
    if (input.nguoi_nhan) await this.kiemNguoiNhan(tx, input.nguoi_nhan, cur.nhanVienId!);
    const row = await this.sua(tx, actor, cur, cotGui(input), 'bao_cao_nv.sua', ctx);
    return this.view(tx, actor, row);
  }

  async refresh(tx: DbOrTx, actor: UserActor, id: string, version: number, ctx: RequestContext) {
    const cur = await this.nhap(tx, actor, id, version);
    const soLieu = await soLieuNhanVien(tx, cur.nhanVienId!, cur.tuNgay, cur.denNgay);
    const row = await this.sua(tx, actor, cur, { soLieu }, 'bao_cao_nv.lam_moi', ctx);
    return this.view(tx, actor, row);
  }

  /** Gửi: chụp số lần cuối; từ đây không tính lại. */
  async send(
    tx: DbOrTx,
    actor: UserActor,
    id: string,
    version: number,
    input: z.infer<typeof StaffReportPatch>,
    ctx: RequestContext,
  ) {
    const cur = await this.nhap(tx, actor, id, version);
    const moi = { ...cur, ...cotGui(input) };
    if (!moi.ketQua?.trim()) {
      throw new ProblemError(
        400,
        'thieu_ket_qua',
        'Nhập "Kết quả công việc nổi bật" trước khi gửi.',
      );
    }
    if (!moi.nguoiNhan) {
      throw new ProblemError(400, 'thieu_nguoi_nhan', 'Chọn quản lý nhận báo cáo.');
    }
    await this.kiemNguoiNhan(tx, moi.nguoiNhan, cur.nhanVienId!);
    const row = await this.sua(
      tx,
      actor,
      cur,
      {
        ...cotGui(input),
        trangThai: 'da_gui',
        ngayGui: new Date(),
        soLieu: await soLieuNhanVien(tx, cur.nhanVienId!, cur.tuNgay, cur.denNgay),
      },
      'bao_cao_nv.gui',
      ctx,
    );
    const out = await this.view(tx, actor, row);
    await guiThongBao(tx, {
      den: [row.nguoiNhan],
      nguoiGui: actor.id,
      loai: 'bc',
      tieuDe: `Báo cáo công việc ${out.ky_text} – ${out.ten_nhan_vien ?? ''}`,
      link: `/staff-reports/${row.id}`,
    });
    return out;
  }

  async review(
    tx: DbOrTx,
    actor: UserActor,
    id: string,
    version: number,
    input: z.infer<typeof ReviewBody>,
    ctx: RequestContext,
  ) {
    canCoQuyen(actor, 'BCNV_XEM');
    const cur = await this.tim(tx, actor, id, true);
    if (cur.version !== version) throw versionConflict();
    if (cur.nhanVienId === actor.id) {
      throw new ProblemError(403, 'forbidden', 'Không tự nhận xét báo cáo của mình.');
    }
    if (cur.trangThai === 'nhap') {
      throw new ProblemError(409, 'chua_gui', 'Báo cáo chưa gửi.');
    }
    const row = await this.sua(
      tx,
      actor,
      cur,
      {
        trangThai: 'da_xem',
        nhanXet: input.nhan_xet ?? null,
        nguoiXem: actor.id,
        ngayXem: new Date(),
      },
      'bao_cao_nv.nhan_xet',
      ctx,
    );
    const out = await this.view(tx, actor, row);
    if (row.nhanXet) {
      await guiThongBao(tx, {
        den: [row.nhanVienId],
        nguoiGui: actor.id,
        loai: 'bc',
        tieuDe: `Nhận xét báo cáo ${out.ky_text}`,
        noiDung: row.nhanXet,
        link: `/staff-reports/${row.id}`,
      });
    }
    return out;
  }

  /** Xóa mềm bản nháp; kỳ đó lập lại được (Q8). */
  remove(actor: UserActor, id: string, version: number, ctx: RequestContext) {
    return this.db.transaction(async (tx) => {
      const cur = await this.tim(tx, actor, id, true);
      if (cur.version !== version) throw versionConflict();
      if (cur.trangThai !== 'nhap') {
        throw new ProblemError(409, 'da_gui', 'Chỉ xóa được báo cáo nháp.');
      }
      if (!this.quyen(actor, cur).xoa) {
        throw new ProblemError(403, 'forbidden', 'Chỉ người lập được xóa.');
      }
      await this.sua(tx, actor, cur, { deletedAt: new Date() }, 'bao_cao_nv.xoa', ctx);
    });
  }
}
