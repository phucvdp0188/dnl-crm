/**
 * Lần tiếp nhận chứng từ và báo khách đã nhận (menu 05; `AppCore.html:ctNhan`, bản 3.16.26, chưa đối chiếu
 * 3.16.28/29). File tải lên bằng `/v1/files` (`loai=chung_tu`, gắn vào dòng checklist) rồi lần nhận tham chiếu.
 * Quyền và phạm vi như hồ sơ chứng từ. Báo khách chỉ xếp vào `sys.tin_di` (ADR-010), không gọi mạng.
 */
import {
  bang_kenh,
  email_theo_loai_tin,
  gom_nguoi_lien_he,
  ngay_viet_nam,
  NGUON_NHAN_CHUNG_TU,
  noi_dung_da_nhan_chung_tu,
  SO_TEP_MOI_LAN_NHAN,
  tham_chieu_tep,
  type GanLienHe,
  type HoSoLienHe,
} from '@dnl/domain';
import { Inject, Injectable } from '@nestjs/common';
import { and, asc, desc, eq, inArray, isNull, sql } from 'drizzle-orm';
import { z } from 'zod';
import { AuditService, type RequestContext } from '../audit/audit.service.js';
import { can, type UserActor } from '../auth/actor.js';
import {
  invalid,
  iso,
  khachTrongPhamVi,
  khoaGhi,
  mangCuaActor,
  notFound,
  outOfScope,
  tenNguoiDung,
  text,
} from '../common/chung.js';
import { nextCode } from '../common/code-sequence.js';
import { moiNhatTruoc, truocCursor } from '../common/cursor-ma.js';
import { pageQuery, paginate } from '../common/cursor.js';
import { caiDatChu, chiNhanVien } from '../common/du-lieu.js';
import { ProblemError } from '../common/problem.js';
import { ENV, type Env } from '../config/env.js';
import { DB, type Db, type DbOrTx } from '../db/client.js';
import {
  hoSoChungTu,
  khachHang,
  khLienHe,
  lanNhanChungTu,
  lanNhanChungTuMuc,
  lienHe,
  tepTin,
  tinDi,
} from '../db/schema/index.js';
import { ScopeService } from '../scope/scope.service.js';
import { kiemThamChieuTep } from '../tep/tham-chieu.js';
import { taoCongGui } from '../tich-hop/email/smtp-email-sender.js';
import { dung_thu } from '../tich-hop/email/mau-thu.js';
import { xepTin } from '../tich-hop/hang-doi/xep-tin.js';

/** Thư quá giờ này chưa gửi được thì bỏ, nhân viên bấm báo lại. */
const HAN_GUI_MS = 48 * 3600_000;
const LOAI_TIN_DI = 'nhan_chung_tu';

const ky = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);

export const ReceiptCreateBody = z.strictObject({
  ma_lan: z.uuid(),
  khach_hang_id: z.uuid(),
  ky,
  nguon: z.enum(NGUON_NHAN_CHUNG_TU),
  muc: z
    .array(
      z.strictObject({
        ho_so_id: z.uuid(),
        trang_thai: z.enum(['da_nhan', 'thieu']).default('da_nhan'),
        tep_ids: z.array(z.uuid()).max(SO_TEP_MOI_LAN_NHAN).default([]),
      }),
    )
    .min(1)
    .max(100),
  ghi_chu: text(4000),
  bao_khach: z.boolean().default(false),
});
export const ReceiptQuery = z.object({
  khach_hang_id: z.uuid().optional(),
  ky: ky.optional(),
  ...pageQuery,
});

type Lan = typeof lanNhanChungTu.$inferSelect;
type CreateInput = z.infer<typeof ReceiptCreateBody>;

const khongTrung = <T>(ds: readonly T[]) => new Set(ds).size === ds.length;

@Injectable()
export class DocumentReceiptsService {
  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(ENV) private readonly env: Env,
    private readonly scope: ScopeService,
    private readonly audit: AuditService,
  ) {}

  private trongPhamVi(actor: UserActor) {
    chiNhanVien(actor);
    return and(
      isNull(lanNhanChungTu.deletedAt),
      this.scope.khachCondition(actor, sql`ops.lan_nhan_chung_tu.khach_hang_id`),
      mangCuaActor(actor) === 'phap_ly' ? sql`false` : undefined,
    )!;
  }

  private canTraoDoi(actor: UserActor) {
    if (!can(actor, 'TD_GUI')) {
      throw new ProblemError(403, 'forbidden', 'Bạn không có quyền nhắn khách.');
    }
  }

  private async views(tx: DbOrTx, ds: readonly Lan[]) {
    if (!ds.length) return [];
    const ids = ds.map((l) => l.id);
    const muc = await tx
      .select()
      .from(lanNhanChungTuMuc)
      .where(inArray(lanNhanChungTuMuc.lanNhanId, ids))
      .orderBy(asc(lanNhanChungTuMuc.stt));
    const tepIds = muc.flatMap((m) => m.tepIds);
    const tep = tepIds.length
      ? await tx.select().from(tepTin).where(inArray(tepTin.id, tepIds))
      : [];
    const tin = await tx
      .select()
      .from(tinDi)
      .where(and(eq(tinDi.loai, LOAI_TIN_DI), inArray(tinDi.nhomId, ids)))
      .orderBy(desc(sql`length(${tinDi.code})`), desc(tinDi.code));
    const kh = await tx
      .select({ id: khachHang.id, code: khachHang.code, ten: khachHang.tenDn })
      .from(khachHang)
      .where(inArray(khachHang.id, [...new Set(ds.map((l) => l.khachHangId))]));
    const ten = await tenNguoiDung(
      tx,
      ds.map((l) => l.nguoiNhan),
    );
    return ds.map((l) => {
      const k = kh.find((x) => x.id === l.khachHangId);
      const thu = tin.find((t) => t.nhomId === l.id);
      // `baoLyDo` là của lần báo gần nhất: có thì thư cũ (nếu có) không còn là kết quả hiện tại.
      const trang_thai = !l.baoKhach
        ? 'khong_yeu_cau'
        : l.baoLyDo || !thu
          ? 'chua_gui'
          : thu.trangThai;
      return {
        id: l.id,
        code: l.code,
        version: l.version,
        khach_hang_id: l.khachHangId,
        ma_khach_hang: k?.code ?? null,
        ten_khach_hang: k?.ten ?? null,
        ky: l.ky,
        nguon: l.nguon,
        nguoi_nhan: l.nguoiNhan,
        ten_nguoi_nhan: ten(l.nguoiNhan),
        nhan_luc: l.nhanLuc.toISOString(),
        ghi_chu: l.ghiChu,
        muc: muc
          .filter((m) => m.lanNhanId === l.id)
          .map((m) => ({
            ho_so_id: m.hoSoId,
            loai_chung_tu: m.loaiChungTu,
            trang_thai: m.trangThai,
            tep: m.tepIds.flatMap((id) => {
              const t = tep.find((x) => x.id === id);
              return t
                ? [
                    {
                      id: t.id,
                      ten_file: t.tenGoc,
                      content_type: t.contentType,
                      kich_thuoc: t.kichThuoc,
                    },
                  ]
                : [];
            }),
          })),
        bao: {
          trang_thai,
          ly_do: trang_thai === 'khong_yeu_cau' ? null : (l.baoLyDo ?? thu?.ketQuaMa ?? null),
          luc: trang_thai === 'chua_gui' ? null : iso(thu?.lanCuoi ?? null),
        },
      };
    });
  }

  private async view(tx: DbOrTx, row: Lan) {
    return (await this.views(tx, [row]))[0]!;
  }

  private async find(actor: UserActor, tx: DbOrTx, id: string): Promise<Lan> {
    const [row] = await tx
      .select()
      .from(lanNhanChungTu)
      .where(and(eq(lanNhanChungTu.id, id), this.trongPhamVi(actor)));
    if (!row) throw notFound('Không tìm thấy lần nhận chứng từ hoặc bạn không có quyền.');
    return row;
  }

  async get(actor: UserActor, id: string) {
    return this.view(this.db, await this.find(actor, this.db, id));
  }

  async list(actor: UserActor, q: z.infer<typeof ReceiptQuery>) {
    const ds = await this.db
      .select()
      .from(lanNhanChungTu)
      .where(
        and(
          this.trongPhamVi(actor),
          q.khach_hang_id ? eq(lanNhanChungTu.khachHangId, q.khach_hang_id) : undefined,
          q.ky ? eq(lanNhanChungTu.ky, q.ky) : undefined,
          truocCursor(lanNhanChungTu.code, q.cursor),
        ),
      )
      .orderBy(...moiNhatTruoc(lanNhanChungTu.code))
      .limit(q.limit + 1);
    const page = paginate(ds, q.limit);
    return { rows: await this.views(this.db, page.rows), next_cursor: page.next_cursor };
  }

  /** Người nhận và thư; trả lý do khi không xếp được. */
  private async xepThu(tx: DbOrTx, actor: UserActor, lan: Lan): Promise<string | null> {
    const cong = taoCongGui(this.env);
    if (!cong) return 'email_tat';
    const muc = await tx
      .select({ loai: lanNhanChungTuMuc.loaiChungTu })
      .from(lanNhanChungTuMuc)
      .where(
        and(eq(lanNhanChungTuMuc.lanNhanId, lan.id), eq(lanNhanChungTuMuc.trangThai, 'da_nhan')),
      )
      .orderBy(asc(lanNhanChungTuMuc.stt));
    const [kh] = await tx.select().from(khachHang).where(eq(khachHang.id, lan.khachHangId));
    const gan = await tx
      .select({ r: khLienHe, lh: lienHe })
      .from(khLienHe)
      .innerJoin(lienHe, eq(lienHe.id, khLienHe.lienHeId))
      .where(
        and(
          eq(khLienHe.khachHangId, lan.khachHangId),
          isNull(khLienHe.deletedAt),
          isNull(lienHe.deletedAt),
        ),
      )
      .orderBy(asc(khLienHe.code));
    const [chinh] = kh?.lienHeId
      ? await tx
          .select()
          .from(lienHe)
          .where(and(eq(lienHe.id, kh.lienHeId), isNull(lienHe.deletedAt)))
      : [];
    const hoSo = (l: typeof lienHe.$inferSelect): HoSoLienHe => ({
      id: l.id,
      ho_ten: l.hoTen ?? '',
      chuc_danh: l.chucDanh,
      email: l.email,
      sdt: l.sdt,
      zalo_uid: l.zaloUid,
      zalo_tuong_tac_cuoi: l.zaloTuongTacCuoi,
      zalo_uu_tien_email: l.zaloUuTienEmail ?? false,
    });
    const nguoi = gom_nguoi_lien_he(
      gan.map(({ r, lh }): GanLienHe => ({
        nguoi: hoSo(lh),
        vai_tro: r.vaiTro,
        kenh_tin: r.kenhTin,
        loai_tin: r.loaiTin,
        nhan_thong_bao: r.nhanTb,
      })),
      chinh ? hoSo(chinh) : null,
    );
    const nhan = email_theo_loai_tin(
      nguoi,
      'chungTu',
      bang_kenh(await caiDatChu(tx, 'ZaloKenhKH')),
      kh?.email ?? null,
    );
    if (nhan.chi_zalo) return 'chi_zalo';
    if (!nhan.den.length) return 'khong_co_email';
    const den = nhan.den.join(',');
    const kiem = cong.kiemNguoiNhan(den);
    if (!kiem.ok) return kiem.loi;
    const thu = noi_dung_da_nhan_chung_tu(
      lan.ky,
      muc.map((m) => m.loai),
    );
    const daXep = await tx
      .select({ id: tinDi.id })
      .from(tinDi)
      .where(and(eq(tinDi.loai, LOAI_TIN_DI), eq(tinDi.nhomId, lan.id)));
    await xepTin(tx, {
      loai: LOAI_TIN_DI,
      den,
      soNguoiNhan: kiem.so,
      noiDung: {
        tieu_de: thu.tieu_de,
        ...dung_thu({
          ten_cong_ty: await caiDatChu(tx, 'TenCongTy'),
          noi_dung: thu.noi_dung,
        }),
      },
      khoaTrung: `nhan-ct:${lan.id}:${daXep.length + 1}`,
      nhomId: lan.id,
      khachHangId: lan.khachHangId,
      hetHanLuc: new Date(Date.now() + HAN_GUI_MS),
      createdBy: actor.id,
    });
    return null;
  }

  private async daNhan(tx: DbOrTx, lanId: string): Promise<boolean> {
    const rows = await tx
      .select({ id: lanNhanChungTuMuc.id })
      .from(lanNhanChungTuMuc)
      .where(
        and(eq(lanNhanChungTuMuc.lanNhanId, lanId), eq(lanNhanChungTuMuc.trangThai, 'da_nhan')),
      )
      .limit(1);
    return rows.length > 0;
  }

  async create(tx: DbOrTx, actor: UserActor, input: CreateInput, ctx: RequestContext) {
    chiNhanVien(actor);
    if (mangCuaActor(actor) === 'phap_ly') {
      throw new ProblemError(403, 'forbidden', 'Hồ sơ chứng từ thuộc mảng Kế toán.');
    }
    if (input.bao_khach) this.canTraoDoi(actor);
    const hoSoIds = input.muc.map((m) => m.ho_so_id);
    const tepIds = input.muc.flatMap((m) => m.tep_ids);
    if (!khongTrung(hoSoIds) || !khongTrung(tepIds)) {
      throw invalid('Một loại chứng từ hoặc một tệp chỉ được ghi một lần.');
    }
    if (tepIds.length > SO_TEP_MOI_LAN_NHAN) {
      throw invalid(`Mỗi lần nhận tối đa ${SO_TEP_MOI_LAN_NHAN} tệp.`);
    }
    if (input.bao_khach && !input.muc.some((m) => m.trang_thai === 'da_nhan')) {
      throw invalid('Không có chứng từ đã nhận để báo khách.');
    }
    // Tuần tự theo khách: kiểm gửi lại và tệp đã dùng rồi mới ghi.
    await khoaGhi(tx, `nhan_ct.${input.khach_hang_id}`);
    const [kh] = await tx
      .select({ id: khachHang.id })
      .from(khachHang)
      .where(and(eq(khachHang.id, input.khach_hang_id), khachTrongPhamVi(this.scope, actor)));
    if (!kh) throw outOfScope('Bạn không có quyền với khách hàng này.');
    const [cu] = await tx
      .select()
      .from(lanNhanChungTu)
      .where(eq(lanNhanChungTu.maLan, input.ma_lan));
    if (cu) {
      if (cu.khachHangId !== input.khach_hang_id || cu.ky !== input.ky) {
        throw new ProblemError(409, 'duplicate', 'Mã lần nhận đã dùng cho khách hoặc kỳ khác.');
      }
      return this.view(tx, cu);
    }
    const hoSo = await tx
      .select()
      .from(hoSoChungTu)
      .where(
        and(
          inArray(hoSoChungTu.id, hoSoIds),
          eq(hoSoChungTu.khachHangId, input.khach_hang_id),
          eq(hoSoChungTu.ky, input.ky),
          isNull(hoSoChungTu.deletedAt),
        ),
      )
      .orderBy(asc(hoSoChungTu.id))
      .for('update');
    if (hoSo.length !== hoSoIds.length) {
      throw invalid('Có mục chứng từ không thuộc khách và kỳ này.');
    }
    if (hoSo.some((h) => h.luuTru)) throw invalid('Mục chứng từ đã lưu trữ, không nhận thêm.');
    for (const m of input.muc) {
      await kiemThamChieuTep(tx, 'chung_tu', m.ho_so_id, m.tep_ids.map(tham_chieu_tep));
    }
    if (tepIds.length) {
      const [dung] = await tx
        .select({ id: lanNhanChungTuMuc.id })
        .from(lanNhanChungTuMuc)
        .where(sql`${lanNhanChungTuMuc.tepIds} && ${`{${tepIds.join(',')}}`}::uuid[]`)
        .limit(1);
      if (dung) {
        throw new ProblemError(409, 'tep_da_nhan', 'Có tệp đã ghi ở một lần nhận trước.');
      }
    }
    const now = new Date();
    for (const m of input.muc) {
      const cur = hoSo.find((h) => h.id === m.ho_so_id)!;
      const dong = (cur.linkFile ?? '').split('\n').filter(Boolean);
      for (const t of m.tep_ids.map(tham_chieu_tep)) if (!dong.includes(t)) dong.push(t);
      const [sau] = await tx
        .update(hoSoChungTu)
        .set({
          trangThai: m.trang_thai,
          ngayNhan: m.trang_thai === 'da_nhan' ? (cur.ngayNhan ?? ngay_viet_nam()) : cur.ngayNhan,
          linkFile: dong.join('\n') || null,
          nguoiCapNhat: actor.id,
          version: cur.version + 1,
          updatedAt: now,
          updatedBy: actor.id,
        })
        .where(eq(hoSoChungTu.id, cur.id))
        .returning();
      await this.audit.record(
        {
          actor,
          action: 'ho_so_chung_tu.nhan',
          entity: 'ops.ho_so_chung_tu',
          entityId: cur.id,
          before: cur,
          after: sau,
          ctx,
        },
        tx,
      );
    }
    const [lan] = await tx
      .insert(lanNhanChungTu)
      .values({
        code: await nextCode(tx, 'ops.lan_nhan_chung_tu'),
        khachHangId: input.khach_hang_id,
        ky: input.ky,
        maLan: input.ma_lan,
        nguon: input.nguon,
        nguoiNhan: actor.id,
        nhanLuc: now,
        ghiChu: input.ghi_chu ?? null,
        baoKhach: input.bao_khach,
        createdBy: actor.id,
        updatedBy: actor.id,
      })
      .returning();
    await tx.insert(lanNhanChungTuMuc).values(
      input.muc.map((m, i) => ({
        lanNhanId: lan!.id,
        stt: i + 1,
        hoSoId: m.ho_so_id,
        loaiChungTu: hoSo.find((h) => h.id === m.ho_so_id)!.loaiChungTu,
        trangThai: m.trang_thai,
        tepIds: m.tep_ids,
      })),
    );
    let row = lan!;
    if (input.bao_khach) {
      const lyDo = await this.xepThu(tx, actor, row);
      if (lyDo) {
        [row] = (await tx
          .update(lanNhanChungTu)
          .set({ baoLyDo: lyDo })
          .where(eq(lanNhanChungTu.id, row.id))
          .returning()) as [Lan];
      }
    }
    await this.audit.record(
      {
        actor,
        action: 'lan_nhan_chung_tu.tao',
        entity: 'ops.lan_nhan_chung_tu',
        entityId: row.id,
        after: { ...row, muc: input.muc },
        ctx,
      },
      tx,
    );
    return this.view(tx, row);
  }

  /** Báo (lại) khách: chỉ khi chưa có thư đang chờ, đang gửi hoặc đã gửi. */
  async notify(tx: DbOrTx, actor: UserActor, id: string, ctx: RequestContext) {
    const goc = await this.find(actor, tx, id);
    this.canTraoDoi(actor);
    await khoaGhi(tx, `nhan_ct.${goc.khachHangId}`);
    const cur = await this.find(actor, tx, id);
    const [con] = await tx
      .select({ id: tinDi.id })
      .from(tinDi)
      .where(
        and(
          eq(tinDi.loai, LOAI_TIN_DI),
          eq(tinDi.nhomId, id),
          inArray(tinDi.trangThai, ['cho', 'dang_gui', 'da_gui']),
        ),
      )
      .limit(1);
    if (con) throw new ProblemError(409, 'da_bao', 'Khách đã được báo hoặc thư đang chờ gửi.');
    if (!(await this.daNhan(tx, id))) throw invalid('Không có chứng từ đã nhận để báo khách.');
    const lyDo = await this.xepThu(tx, actor, cur);
    const [row] = await tx
      .update(lanNhanChungTu)
      .set({
        baoKhach: true,
        baoLyDo: lyDo,
        version: cur.version + 1,
        updatedAt: new Date(),
        updatedBy: actor.id,
      })
      .where(eq(lanNhanChungTu.id, id))
      .returning();
    await this.audit.record(
      {
        actor,
        action: 'lan_nhan_chung_tu.bao_khach',
        entity: 'ops.lan_nhan_chung_tu',
        entityId: id,
        before: cur,
        after: row,
        ctx,
      },
      tx,
    );
    return this.view(tx, row!);
  }
}
