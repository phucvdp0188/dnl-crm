/**
 * Khảo sát hài lòng cho nhân viên (`Manage.js:ks_list_`, `ks_sendApi_`, `ks_resolve_`, `ks_cfgSave_`): xem, gửi,
 * xử lý cần `KH_XEM` và khách trong phạm vi; cài đặt cần `CAIDAT`. Danh sách **không trả link**: nhân viên lấy
 * link bằng `:link` và mỗi lần lấy đều ghi nhật ký, vì điểm khảo sát cộng vào điểm Bảng việc của người phụ trách.
 */
import {
  ENUM_NGHIEP_VU,
  ghi_cau_hinh_khao_sat,
  ngay_viet_nam,
  thong_ke_khao_sat,
  type CauHinhKhaoSat,
} from '@dnl/domain';
import { Inject, Injectable } from '@nestjs/common';
import { and, desc, eq, gte, isNull, lt, or, sql, type SQL } from 'drizzle-orm';
import type { Redis } from 'ioredis';
import { z } from 'zod';
import { AuditService, type RequestContext } from '../audit/audit.service.js';
import type { UserActor } from '../auth/actor.js';
import { khachTrongPhamVi, khoaGhi, notFound, invalid, tenNguoiDung } from '../common/chung.js';
import { decodeCursor, pageQuery, paginate } from '../common/cursor.js';
import { chiNhanVien } from '../common/du-lieu.js';
import { ProblemError } from '../common/problem.js';
import { versionConflict } from '../common/version.js';
import { ENV, type Env } from '../config/env.js';
import { ghiCaiDat } from '../cong-no/cau-hinh-cn.js';
import { DB, type Db, type DbOrTx } from '../db/client.js';
import { duAn, khachHang, khaoSat } from '../db/schema/index.js';
import { REDIS } from '../infra/infra.module.js';
import { ScopeService } from '../scope/scope.service.js';
import type { EmailSender } from '../tich-hop/email/email-sender.js';
import { taoCongGui } from '../tich-hop/email/smtp-email-sender.js';
import {
  CAI_DAT_KHAO_SAT,
  docCauHinhKhaoSat,
  guiKhaoSatTuDong,
  linkPhieu,
  taoPhieu,
  thuMoi,
  xepThuKhaoSat,
  type PhieuRow,
} from './gui.js';

export const SurveyQuery = z.strictObject({
  trang_thai: z.enum(ENUM_NGHIEP_VU.TT_KS.ma as [string, ...string[]]).optional(),
  khach_hang_id: z.uuid().optional(),
  tu_ngay: z.iso.date().optional(),
  ...pageQuery,
});

export const SurveySummaryQuery = SurveyQuery.pick({ khach_hang_id: true, tu_ngay: true });

export const SurveyBody = z.strictObject({
  khach_hang_id: z.uuid(),
  loai: z.enum(['sau_ho_so', 'dinh_ky']),
  du_an_id: z.uuid().optional(),
  kenh: z.enum(['email', 'link']),
});

export const SurveyResolveBody = z.strictObject({ xu_ly: z.string().trim().min(1).max(1000) });

export const SurveySettingsBody = z.strictObject({
  bat: z.boolean().optional(),
  sau_ho_so: z.boolean().optional(),
  tre_ngay: z.number().int().min(1).max(30).optional(),
  dinh_ky_thang: z.number().int().min(1).max(60).optional(),
  nguong: z.number().int().min(1).max(5).optional(),
  nguong_nps: z.number().int().min(1).max(10).optional(),
  han_ngay: z.number().int().min(1).max(365).optional(),
  tieu_de: z.string().trim().min(1).max(200).optional(),
  loi_moi: z.string().trim().min(1).max(2000).optional(),
});

/** Số phiếu gửi tay, lần lấy link tối đa mỗi người mỗi giờ. */
const TOI_DA_MOI_GIO = 60;

@Injectable()
export class KhaoSatService {
  private readonly cong: EmailSender | undefined;

  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(REDIS) private readonly redis: Redis,
    @Inject(ENV) private readonly env: Env,
    private readonly scope: ScopeService,
    private readonly audit: AuditService,
  ) {
    this.cong = taoCongGui(env);
  }

  /** Redis lỗi thì không chặn (đã đăng nhập, có quyền). */
  private async gioiHan(actor: UserActor): Promise<void> {
    try {
      const k = `khao_sat:gui:${actor.id}`;
      const n = await this.redis.incr(k);
      if (n === 1) await this.redis.expire(k, 3600);
      if (n > TOI_DA_MOI_GIO) {
        throw new ProblemError(429, 'rate_limited', 'Gửi quá nhiều phiếu, thử lại sau.');
      }
    } catch (e) {
      if (e instanceof ProblemError) throw e;
    }
  }

  private dieuKien(actor: UserActor, q: z.infer<typeof SurveySummaryQuery>): SQL[] {
    const ds = [isNull(khaoSat.deletedAt), khachTrongPhamVi(this.scope, actor)];
    if (q.khach_hang_id) ds.push(eq(khaoSat.khachHangId, q.khach_hang_id));
    if (q.tu_ngay) {
      const tu = new Date(`${q.tu_ngay}T00:00:00+07:00`);
      ds.push(or(gte(khaoSat.ngayGui, tu), gte(khaoSat.lucTraLoi, tu))!);
    }
    return ds;
  }

  private async raDong(tx: DbOrTx, rows: { p: PhieuRow; kh: string | null; ma: string }[]) {
    const ten = await tenNguoiDung(
      tx,
      rows.flatMap((r) => [r.p.nvId, r.p.nguoiXuLy, r.p.nguoiGui]),
    );
    const homNay = ngay_viet_nam();
    return rows.map(({ p, kh, ma }) => ({
      id: p.id,
      code: p.code,
      version: p.version,
      khach_hang_id: p.khachHangId,
      khach_hang_code: ma,
      ten_khach: kh,
      loai: p.loai,
      nguon: p.nguon,
      tu_dong: p.tuDong,
      kenh: p.kenh,
      ngay_gui: p.ngayGui?.toISOString() ?? null,
      het_han: p.hetHan,
      // Phiếu chờ đã quá hạn hiện ngay là hết hạn, không đợi job.
      trang_thai:
        p.trangThai === 'cho_tra_loi' && p.hetHan && p.hetHan < homNay ? 'het_han' : p.trangThai,
      diem: p.diem,
      nps: p.nps,
      tieu_chi: (p.tieuChi ?? {}) as Record<string, number>,
      y_kien: p.yKien,
      luc_tra_loi: p.lucTraLoi?.toISOString() ?? null,
      nguoi_tra_loi: p.nguoiTraLoi,
      nv_id: p.nvId,
      ten_nv: ten(p.nvId),
      xu_ly: p.xuLy,
      nguoi_xu_ly: p.nguoiXuLy,
      ten_nguoi_xu_ly: ten(p.nguoiXuLy),
      ngay_xu_ly: p.ngayXuLy?.toISOString() ?? null,
      nguoi_gui: p.nguoiGui,
      ten_nguoi_gui: ten(p.nguoiGui),
    }));
  }

  private truyVan(tx: DbOrTx, ds: SQL[]) {
    return tx
      .select({ p: khaoSat, kh: khachHang.tenDn, ma: khachHang.code })
      .from(khaoSat)
      .innerJoin(khachHang, eq(khachHang.id, khaoSat.khachHangId))
      .where(and(...ds));
  }

  async list(actor: UserActor, q: z.infer<typeof SurveyQuery>) {
    chiNhanVien(actor);
    const ds = this.dieuKien(actor, q);
    if (q.trang_thai) {
      const homNay = ngay_viet_nam();
      const quaHan = sql`(${khaoSat.trangThai} = 'cho_tra_loi' and ${khaoSat.hetHan} < ${homNay}::date)`;
      if (q.trang_thai === 'het_han') ds.push(or(eq(khaoSat.trangThai, 'het_han'), quaHan)!);
      else ds.push(eq(khaoSat.trangThai, q.trang_thai), sql`not coalesce(${quaHan}, false)`);
    }
    const sau = decodeCursor(q.cursor);
    if (sau) ds.push(lt(khaoSat.code, sau));
    const rows = await this.truyVan(this.db, ds)
      .orderBy(desc(khaoSat.code))
      .limit(q.limit + 1);
    const trang = paginate(
      rows.map((r) => ({ ...r, code: r.p.code })),
      q.limit,
    );
    return { data: await this.raDong(this.db, trang.rows), next_cursor: trang.next_cursor };
  }

  async summary(actor: UserActor, q: z.infer<typeof SurveySummaryQuery>) {
    chiNhanVien(actor);
    const rows = await this.truyVan(this.db, this.dieuKien(actor, q));
    return thong_ke_khao_sat(
      rows.map(({ p }) => ({
        diem: p.diem,
        nps: p.nps,
        tieu_chi: p.tieuChi as Record<string, number> | null,
        trang_thai: p.trangThai,
      })),
    );
  }

  private async mot(tx: DbOrTx, actor: UserActor, id: string, khoa = false) {
    // `FOR UPDATE OF` không nhận tên có schema, nên khóa riêng dòng phiếu trước.
    if (khoa)
      await tx.select({ id: khaoSat.id }).from(khaoSat).where(eq(khaoSat.id, id)).for('update');
    const [r] = await this.truyVan(tx, [
      eq(khaoSat.id, id),
      isNull(khaoSat.deletedAt),
      khachTrongPhamVi(this.scope, actor),
    ]);
    if (!r) throw notFound();
    return r;
  }

  private async raMot(tx: DbOrTx, actor: UserActor, id: string) {
    return (await this.raDong(tx, [await this.mot(tx, actor, id)]))[0]!;
  }

  async get(actor: UserActor, id: string) {
    chiNhanVien(actor);
    return this.raMot(this.db, actor, id);
  }

  private async linkCua(tx: DbOrTx, actor: UserActor, row: PhieuRow) {
    const link = await linkPhieu(tx, {
      secret: this.env.JWT_ACCESS_SECRET,
      webUrl: this.env.WEB_BASE_URL,
      row,
      nguoiTao: actor.id,
    });
    const thu = await thuMoi(tx, await docCauHinhKhaoSat(tx), row);
    return { link, tin_nhan: `${thu.loi_moi.replace(/\n/g, ' ')} Đánh giá tại: ${link}` };
  }

  /** Gửi tay. `kenh = link`: trả link và tin soạn sẵn để gửi Zalo tay. */
  async send(tx: DbOrTx, actor: UserActor, input: z.infer<typeof SurveyBody>, ctx: RequestContext) {
    chiNhanVien(actor);
    await this.gioiHan(actor);
    const [kh] = await tx
      .select({ id: khachHang.id, nv: khachHang.nvPhuTrach })
      .from(khachHang)
      .where(and(eq(khachHang.id, input.khach_hang_id), khachTrongPhamVi(this.scope, actor)));
    if (!kh) throw notFound();
    const homNay = ngay_viet_nam();
    let nguon = input.loai === 'dinh_ky' ? homNay.slice(0, 7) : '';
    if (input.du_an_id) {
      if (input.loai !== 'sau_ho_so') throw invalid('Chỉ khảo sát sau hồ sơ mới gắn dự án.');
      const [da] = await tx
        .select({ code: duAn.code })
        .from(duAn)
        .where(
          and(eq(duAn.id, input.du_an_id), eq(duAn.khachHangId, kh.id), isNull(duAn.deletedAt)),
        );
      if (!da) throw invalid('Dự án không thuộc khách hàng này.');
      nguon = da.code;
    }
    const cfg = await docCauHinhKhaoSat(tx);
    const row = (await taoPhieu(
      tx,
      cfg,
      {
        khachHangId: kh.id,
        loai: input.loai,
        nguon,
        kenh: input.kenh,
        tuDong: false,
        nvId: kh.nv,
        nguoiGui: actor.id,
      },
      homNay,
    ))!;
    const link = await this.linkCua(tx, actor, row);
    if (input.kenh === 'email') {
      const ok =
        !!this.cong &&
        (await xepThuKhaoSat(tx, {
          cfg,
          row,
          link: link.link,
          email: this.cong,
          createdBy: actor.id,
        }));
      if (!ok) {
        throw new ProblemError(
          409,
          'khong_gui_duoc_email',
          this.cong
            ? 'Khách chưa có email nhận tin. Chọn lấy link để gửi qua Zalo.'
            : 'Gửi email đang tắt. Chọn lấy link để gửi qua Zalo.',
        );
      }
    }
    await this.audit.record(
      {
        actor,
        action: 'khao_sat.gui',
        entity: 'crm.khao_sat',
        entityId: row.id,
        before: null,
        after: { code: row.code, kenh: row.kenh, loai: row.loai, nguon: row.nguon },
        ctx,
      },
      tx,
    );
    return {
      survey: await this.raMot(tx, actor, row.id),
      ...(input.kenh === 'link' ? link : { link: null, tin_nhan: null }),
    };
  }

  async layLink(actor: UserActor, id: string, ctx: RequestContext) {
    chiNhanVien(actor);
    await this.gioiHan(actor);
    return this.db.transaction(async (tx) => {
      const { p } = await this.mot(tx, actor, id, true);
      if (p.trangThai !== 'cho_tra_loi' || !p.hetHan || p.hetHan < ngay_viet_nam()) {
        throw new ProblemError(409, 'khao_sat_khong_cho', 'Phiếu đã trả lời hoặc đã hết hạn.');
      }
      const link = await this.linkCua(tx, actor, p);
      await this.audit.record(
        {
          actor,
          action: 'khao_sat.lay_link',
          entity: 'crm.khao_sat',
          entityId: p.id,
          before: null,
          after: { code: p.code },
          ctx,
        },
        tx,
      );
      return link;
    });
  }

  async resolve(
    actor: UserActor,
    id: string,
    version: number,
    input: z.infer<typeof SurveyResolveBody>,
    ctx: RequestContext,
  ) {
    chiNhanVien(actor);
    return this.db.transaction(async (tx) => {
      const { p } = await this.mot(tx, actor, id, true);
      if (p.version !== version) throw versionConflict();
      if (p.trangThai !== 'can_xu_ly' && p.trangThai !== 'da_xu_ly') {
        throw new ProblemError(409, 'khao_sat_khong_can_xu_ly', 'Phiếu này không cần xử lý.');
      }
      await tx
        .update(khaoSat)
        .set({
          trangThai: 'da_xu_ly',
          xuLy: input.xu_ly,
          nguoiXuLy: actor.id,
          ngayXuLy: new Date(),
          version: p.version + 1,
          updatedAt: new Date(),
          updatedBy: actor.id,
        })
        .where(eq(khaoSat.id, p.id));
      await this.audit.record(
        {
          actor,
          action: 'khao_sat.xu_ly',
          entity: 'crm.khao_sat',
          entityId: p.id,
          before: { trang_thai: p.trangThai, xu_ly: p.xuLy },
          after: { trang_thai: 'da_xu_ly', xu_ly: input.xu_ly },
          ctx,
        },
        tx,
      );
      return this.raMot(tx, actor, p.id);
    });
  }

  private raCaiDat(c: CauHinhKhaoSat) {
    return { ...c, co_cong_email: !!this.cong };
  }

  async settings(actor: UserActor) {
    chiNhanVien(actor);
    return this.raCaiDat(await docCauHinhKhaoSat(this.db));
  }

  async saveSettings(
    actor: UserActor,
    input: z.infer<typeof SurveySettingsBody>,
    ctx: RequestContext,
  ) {
    chiNhanVien(actor);
    return this.db.transaction(async (tx) => {
      await khoaGhi(tx, 'cai_dat.khao_sat');
      const truoc = await docCauHinhKhaoSat(tx);
      const sau = { ...truoc, ...(input as Partial<CauHinhKhaoSat>) };
      if (ghi_cau_hinh_khao_sat(sau) !== ghi_cau_hinh_khao_sat(truoc)) {
        await ghiCaiDat(tx, CAI_DAT_KHAO_SAT, ghi_cau_hinh_khao_sat(sau), actor.id);
        await this.audit.record(
          {
            actor,
            action: 'cai_dat.khao_sat',
            entity: 'sys.cai_dat',
            entityId: null,
            before: truoc,
            after: sau,
            ctx,
          },
          tx,
        );
      }
      return this.raCaiDat(await docCauHinhKhaoSat(tx));
    });
  }

  /** "Chạy gửi tự động ngay": cùng bước và cùng hàng rào như `jobs:daily`. */
  async runAuto(actor: UserActor, ctx: RequestContext) {
    chiNhanVien(actor);
    const kq = await guiKhaoSatTuDong(this.db, {
      email: this.cong ?? null,
      homNay: ngay_viet_nam(),
      webUrl: this.env.WEB_BASE_URL,
      secret: this.env.JWT_ACCESS_SECRET,
    });
    await this.audit.record({
      actor,
      action: 'khao_sat.chay_tu_dong',
      entity: 'crm.khao_sat',
      entityId: null,
      before: null,
      after: kq,
      ctx,
    });
    return kq;
  }
}
