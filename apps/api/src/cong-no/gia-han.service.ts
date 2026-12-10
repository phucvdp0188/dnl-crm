/**
 * Gia hạn thanh toán (`Finance.js:gh_request_`, `gh_canDecide_`, `gh_decide_`, `gh_cancel_`).
 * Duyệt theo mã quyền `CN_DUYET` (Q13): cấp Giám đốc cần `CN_DUYET`; cấp Trưởng nhóm cần `CN_DUYET`
 * hoặc là người duyệt dự kiến, trưởng nhóm của khách, hay người đề nghị nằm trong cây của mình
 * (ADR-007 mục 6). Một khoản chỉ nằm trong một đề nghị đang chờ duyệt: kiểm **sau khi khóa dòng công nợ**.
 */
import {
  co_the_quyet_dinh_gia_han,
  de_nghi_gia_han,
  ENUM_NGHIEP_VU,
  ngay_viet_nam,
} from '@dnl/domain';
import { Inject, Injectable } from '@nestjs/common';
import { and, eq, inArray, isNull, sql } from 'drizzle-orm';
import { z } from 'zod';
import { AuditService, type RequestContext } from '../audit/audit.service.js';
import { can, type UserActor } from '../auth/actor.js';
import { khachTrongPhamVi, notFound, outOfScope, so, iso, text } from '../common/chung.js';
import { nextCode } from '../common/code-sequence.js';
import { moiNhatTruoc, truocCursor } from '../common/cursor-ma.js';
import { pageQuery, paginate } from '../common/cursor.js';
import { chiNhanVien } from '../common/du-lieu.js';
import { ProblemError } from '../common/problem.js';
import { guiThongBao } from '../common/thong-bao.js';
import { versionConflict } from '../common/version.js';
import { DB, type Db, type DbOrTx } from '../db/client.js';
import { congNo, giaHanTt, giaHanTtCongNo, khachHang, nhacNo, users } from '../db/schema/index.js';
import { mangCongNo } from '../scope/mang-sql.js';
import { ScopeService } from '../scope/scope.service.js';
import { sanitize } from '../serialize/sanitize.js';
import { mangCuaActor } from '../common/chung.js';
import { docCauHinhRuiRo, nguoiCoQuyen } from './cau-hinh-cn.js';
import { ReceivablesService } from './receivables.service.js';
import { ghiNhatKyRR, hoSoDangMo } from './rui-ro-ho-so.js';

const E = ENUM_NGHIEP_VU;

export const ExtensionCreateBody = z.strictObject({
  khach_hang_id: z.uuid(),
  cong_no_ids: z
    .array(z.uuid())
    .min(1)
    .max(100)
    .refine((a) => new Set(a).size === a.length, 'Dòng công nợ bị trùng'),
  han_moi: z.iso.date(),
  thoa_thuan: z.string().trim().max(2000),
  file_dinh_kem: text(500),
});

export const ExtensionListQuery = z.object({
  khach_hang_id: z.uuid().optional(),
  trang_thai: z.enum(E.TT_GH.ma as [string, ...string[]]).optional(),
  ...pageQuery,
});

export const ExtensionApproveBody = z.strictObject({ y_kien: text(1000) });
export const ExtensionRejectBody = z.strictObject({
  y_kien: z.string().trim().min(1, 'Ghi lý do không duyệt').max(1000),
});

type GiaHanRow = typeof giaHanTt.$inferSelect;
const dmy = (n: string | null) => (n ? n.split('-').reverse().join('/') : '');
const dong = (n: number) => `${n.toLocaleString('vi-VN')} đ`;

@Injectable()
export class GiaHanService {
  constructor(
    @Inject(DB) readonly db: Db,
    private readonly scope: ScopeService,
    private readonly audit: AuditService,
    private readonly receivables: ReceivablesService,
  ) {}

  /** Đề nghị trong phạm vi khách và mọi dòng công nợ của nó thuộc mảng của người gọi. */
  private phamVi(actor: UserActor) {
    const mang = mangCongNo(mangCuaActor(actor));
    return and(
      isNull(giaHanTt.deletedAt),
      this.scope.khachCondition(actor, sql`fin.gia_han_tt.khach_hang_id`),
      mang
        ? sql`not exists (select 1 from fin.gia_han_tt_cong_no g
            join fin.cong_no on fin.cong_no.id = g.cong_no_id
            where g.gia_han_tt_id = fin.gia_han_tt.id and not ${mang})`
        : undefined,
    )!;
  }

  private async find(actor: UserActor, id: string, tx: DbOrTx = this.db, lock = false) {
    chiNhanVien(actor);
    const q = tx
      .select()
      .from(giaHanTt)
      .where(and(eq(giaHanTt.id, id), this.phamVi(actor)));
    const [row] = await (lock ? q.for('update') : q);
    if (!row) throw notFound('Không tìm thấy đề nghị hoặc bạn không có quyền.');
    return row;
  }

  /** Người quyết định được không (domain `co_the_quyet_dinh_gia_han`), cần khách và cây quản lý. */
  private async duocQuyetDinh(tx: DbOrTx, actor: UserActor, g: GiaHanRow): Promise<boolean> {
    const [kh] = await tx
      .select({ tn: khachHang.truongNhom })
      .from(khachHang)
      .where(eq(khachHang.id, g.khachHangId));
    const cay = g.nguoiDeNghi ? await this.scope.userIdsInScope(actor, tx) : [];
    return co_the_quyet_dinh_gia_han({
      nguoi_id: actor.id,
      co_cn_duyet: can(actor, 'CN_DUYET'),
      de_nghi: {
        trang_thai: g.trangThai,
        cap_duyet: (g.capDuyet ?? 'giam_doc') as 'truong_nhom' | 'giam_doc',
        nguoi_de_nghi_id: g.nguoiDeNghi,
        nguoi_duyet_du_kien_id: g.nguoiDuyetDuKien,
      },
      truong_nhom_khach_id: kh?.tn ?? null,
      nguoi_de_nghi_trong_cay: !!g.nguoiDeNghi && cay.includes(g.nguoiDeNghi),
    });
  }

  async view(actor: UserActor, tx: DbOrTx, g: GiaHanRow) {
    const [kh] = await tx
      .select({ code: khachHang.code, ten: khachHang.tenDn })
      .from(khachHang)
      .where(eq(khachHang.id, g.khachHangId));
    const khoan = await tx
      .select({
        id: congNo.id,
        code: congNo.code,
        ky: congNo.ky,
        con_lai: congNo.conLai,
        stt: giaHanTtCongNo.stt,
      })
      .from(giaHanTtCongNo)
      .innerJoin(congNo, eq(congNo.id, giaHanTtCongNo.congNoId))
      .where(eq(giaHanTtCongNo.giaHanTtId, g.id))
      .orderBy(giaHanTtCongNo.stt);
    return sanitize(actor, 'gia_han_tt', {
      id: g.id,
      code: g.code,
      version: g.version,
      khach_hang_id: g.khachHangId,
      ma_khach_hang: kh?.code ?? null,
      ten_khach_hang: kh?.ten ?? null,
      cong_no: khoan.map((k) => ({ id: k.id, code: k.code, ky: k.ky, con_lai: so(k.con_lai) })),
      so_tien: so(g.soTien),
      han_cu: g.hanCu,
      han_moi: g.hanMoi,
      thoa_thuan: g.thoaThuan,
      file_dinh_kem: g.fileDinhKem,
      lan: g.lan,
      cap_duyet: g.capDuyet,
      nguoi_de_nghi: g.nguoiDeNghi,
      ngay_de_nghi: iso(g.ngayDeNghi),
      nguoi_duyet_du_kien: g.nguoiDuyetDuKien,
      trang_thai: g.trangThai,
      nguoi_quyet_dinh: g.nguoiQuyetDinh,
      ngay_quyet_dinh: iso(g.ngayQuyetDinh),
      y_kien: g.yKien,
      /** Người gọi có quyết định được đề nghị này không (cho nút Duyệt trên giao diện). */
      duoc_quyet_dinh: await this.duocQuyetDinh(tx, actor, g),
    });
  }

  async get(actor: UserActor, id: string) {
    return this.view(actor, this.db, await this.find(actor, id));
  }

  async list(actor: UserActor, q: z.infer<typeof ExtensionListQuery>) {
    chiNhanVien(actor);
    const rows = await this.db
      .select()
      .from(giaHanTt)
      .where(
        and(
          this.phamVi(actor),
          q.khach_hang_id ? eq(giaHanTt.khachHangId, q.khach_hang_id) : undefined,
          q.trang_thai ? eq(giaHanTt.trangThai, q.trang_thai) : undefined,
          truocCursor(giaHanTt.code, q.cursor),
        ),
      )
      .orderBy(...moiNhatTruoc(giaHanTt.code))
      .limit(q.limit + 1);
    const page = paginate(rows, q.limit);
    return {
      rows: await Promise.all(page.rows.map((r) => this.view(actor, this.db, r))),
      next_cursor: page.next_cursor,
    };
  }

  /** `gh_request_`. */
  async create(
    tx: DbOrTx,
    actor: UserActor,
    input: z.infer<typeof ExtensionCreateBody>,
    ctx: RequestContext,
  ) {
    chiNhanVien(actor);
    const [kh] = await tx
      .select({
        id: khachHang.id,
        ten: khachHang.tenDn,
        tn: khachHang.truongNhom,
        nv: khachHang.nvPhuTrach,
      })
      .from(khachHang)
      .where(and(eq(khachHang.id, input.khach_hang_id), khachTrongPhamVi(this.scope, actor)));
    if (!kh) throw outOfScope('Bạn không có quyền với khách hàng này.');

    // Khóa các dòng theo id (không deadlock) rồi mới kiểm "đang chờ duyệt": hai đề nghị đồng thời
    // cho cùng một khoản chỉ một cái qua được.
    const ids = [...input.cong_no_ids].sort();
    const rows = await tx
      .select()
      .from(congNo)
      .where(and(inArray(congNo.id, ids), this.receivables.trongPhamVi(actor)))
      .orderBy(congNo.id)
      .for('update');
    if (rows.length !== ids.length) {
      throw notFound('Không tìm thấy dòng công nợ hoặc bạn không có quyền.');
    }
    const cho = await tx
      .select({ id: giaHanTtCongNo.congNoId })
      .from(giaHanTtCongNo)
      .innerJoin(giaHanTt, eq(giaHanTt.id, giaHanTtCongNo.giaHanTtId))
      .where(
        and(
          inArray(giaHanTtCongNo.congNoId, ids),
          eq(giaHanTt.trangThai, 'cho_duyet'),
          isNull(giaHanTt.deletedAt),
        ),
      );
    const homNay = ngay_viet_nam();
    const cayIds = [kh.nv, actor.id].filter((x): x is string => !!x);
    const cay = await tx
      .select({ id: users.id, quan_ly_id: users.quanLyTrucTiep })
      .from(users)
      .where(inArray(users.id, cayIds));
    const kq = de_nghi_gia_han({
      khach: { id: kh.id, truong_nhom_id: kh.tn, nv_phu_trach_id: kh.nv },
      khoan: rows.map((r) => ({
        id: r.id,
        ma: r.code,
        khach_hang_id: r.khachHangId,
        con_lai: Number(r.conLai),
        han_tt: r.hanTt,
        han_gia_han: r.hanGiaHan,
        gia_han_lan: r.giaHanLan,
      })),
      han_moi: input.han_moi,
      thoa_thuan: input.thoa_thuan,
      nguoi_de_nghi_id: actor.id,
      hom_nay: homNay,
      dang_cho_duyet: new Set(cho.map((c) => c.id)),
      nguoi_dung: cay,
      cau_hinh: await docCauHinhRuiRo(tx),
    });
    const [g] = await tx
      .insert(giaHanTt)
      .values({
        code: await nextCode(tx, 'fin.gia_han_tt'),
        khachHangId: kh.id,
        soTien: String(kq.so_tien),
        hanCu: kq.han_cu || null,
        hanMoi: kq.han_moi,
        thoaThuan: input.thoa_thuan.trim().slice(0, 2000),
        fileDinhKem: input.file_dinh_kem ?? null,
        lan: kq.lan,
        capDuyet: kq.cap_duyet,
        nguoiDeNghi: actor.id,
        ngayDeNghi: new Date(),
        nguoiDuyetDuKien: kq.nguoi_duyet_du_kien,
        trangThai: 'cho_duyet',
        createdBy: actor.id,
        updatedBy: actor.id,
      })
      .returning();
    await tx
      .insert(giaHanTtCongNo)
      .values(kq.cong_no_id.map((congNoId, i) => ({ giaHanTtId: g!.id, stt: i + 1, congNoId })));
    await this.audit.record(
      {
        actor,
        action: 'gia_han.de_nghi',
        entity: 'fin.gia_han_tt',
        entityId: g!.id,
        after: { ...g, cong_no_ids: kq.cong_no_id },
        ctx,
      },
      tx,
    );
    const den =
      kq.cap_duyet === 'giam_doc' ? await nguoiCoQuyen(tx, 'CN_DUYET') : [kq.nguoi_duyet_du_kien];
    await guiThongBao(tx, {
      den,
      nguoiGui: actor.id,
      loai: 'cn',
      tieuDe: `Đề nghị gia hạn phí: ${kh.ten ?? ''}`,
      noiDung: `${dong(kq.so_tien)} · đến ${dmy(kq.han_moi)} · ${input.thoa_thuan.trim().slice(0, 80)}`,
      link: `payment-extensions/${g!.id}`,
    });
    return this.view(actor, tx, g!);
  }

  /** `gh_decide_`. `duyet = false` bắt buộc có lý do (kiểm ở schema). */
  async quyetDinh(
    tx: DbOrTx,
    actor: UserActor,
    id: string,
    version: number,
    duyet: boolean,
    yKien: string | null | undefined,
    ctx: RequestContext,
  ) {
    // Thứ tự khóa chung với thu, giảm trừ và job: công nợ → hồ sơ rủi ro → đề nghị. Ngược lại là deadlock.
    const { khachHangId } = await this.find(actor, id, tx);
    const ds = await tx
      .select({ id: giaHanTtCongNo.congNoId })
      .from(giaHanTtCongNo)
      .where(eq(giaHanTtCongNo.giaHanTtId, id));
    const dongCn = await tx
      .select()
      .from(congNo)
      .where(
        inArray(
          congNo.id,
          ds.map((d) => d.id),
        ),
      )
      .orderBy(congNo.id)
      .for('update');
    const cs = await hoSoDangMo(tx, khachHangId, true);
    const cur = await this.find(actor, id, tx, true);
    if (cur.version !== version) throw versionConflict();
    if (cur.trangThai !== 'cho_duyet') {
      throw new ProblemError(409, 'de_nghi_da_quyet_dinh', 'Đề nghị không còn chờ duyệt.');
    }
    if (cur.nguoiDeNghi === actor.id) {
      throw new ProblemError(403, 'khong_tu_duyet', 'Không tự duyệt đề nghị của mình.');
    }
    if (!(await this.duocQuyetDinh(tx, actor, cur))) {
      throw new ProblemError(
        403,
        'khong_co_quyen_duyet',
        cur.capDuyet === 'giam_doc'
          ? 'Đề nghị này cần cấp Giám đốc duyệt.'
          : 'Bạn không có quyền duyệt đề nghị này.',
      );
    }
    const [g] = await tx
      .update(giaHanTt)
      .set({
        trangThai: duyet ? 'da_duyet' : 'tu_choi',
        nguoiQuyetDinh: actor.id,
        ngayQuyetDinh: new Date(),
        yKien: (yKien ?? '').trim().slice(0, 1000) || null,
        version: cur.version + 1,
        updatedAt: new Date(),
        updatedBy: actor.id,
      })
      .where(eq(giaHanTt.id, id))
      .returning();
    if (duyet) {
      for (const c of dongCn) {
        if (Number(c.conLai) <= 0) continue;
        await tx
          .update(congNo)
          .set({
            hanGiaHan: cur.hanMoi,
            giaHanLan: cur.lan,
            version: c.version + 1,
            updatedAt: new Date(),
            updatedBy: actor.id,
          })
          .where(eq(congNo.id, c.id));
      }
      await tx.insert(nhacNo).values({
        code: await nextCode(tx, 'fin.nhac_no'),
        khachHangId: cur.khachHangId,
        luc: new Date(),
        loai: 'gia_han',
        moc: 0,
        soTien: cur.soTien,
        kenh: 'noi_bo',
        nguoiThucHien: actor.id,
        ketQua: `Duyệt gia hạn ${cur.code}`,
        ghiChu: (cur.thoaThuan ?? '').slice(0, 900),
        henTra: cur.hanMoi,
        createdBy: actor.id,
        updatedBy: actor.id,
      });
      if (cs) {
        await ghiNhatKyRR(
          tx,
          cs,
          actor.id,
          `Gia hạn ${cur.code} đến ${dmy(cur.hanMoi)} được duyệt`,
          { buocTiep: 'Theo dõi khách trả theo gia hạn', hanBuoc: cur.hanMoi },
        );
      }
    }
    await this.audit.record(
      {
        actor,
        action: duyet ? 'gia_han.duyet' : 'gia_han.tu_choi',
        entity: 'fin.gia_han_tt',
        entityId: id,
        before: { trang_thai: cur.trangThai },
        after: { trang_thai: g!.trangThai, y_kien: g!.yKien },
        ctx,
      },
      tx,
    );
    const [kh] = await tx
      .select({ ten: khachHang.tenDn })
      .from(khachHang)
      .where(eq(khachHang.id, cur.khachHangId));
    await guiThongBao(tx, {
      den: [cur.nguoiDeNghi],
      nguoiGui: actor.id,
      loai: 'cn',
      tieuDe: `${duyet ? 'Đã duyệt gia hạn' : 'Không duyệt gia hạn'}: ${kh?.ten ?? ''}`,
      noiDung: duyet ? `Hạn mới ${dmy(cur.hanMoi)}` : (yKien ?? ''),
      link: `payment-extensions/${id}`,
    });
    return this.view(actor, tx, g!);
  }

  /** `gh_cancel_`: người đề nghị hoặc người có `CN_DUYET`. */
  async huy(tx: DbOrTx, actor: UserActor, id: string, version: number, ctx: RequestContext) {
    const cur = await this.find(actor, id, tx, true);
    if (cur.version !== version) throw versionConflict();
    if (cur.trangThai !== 'cho_duyet') {
      throw new ProblemError(409, 'de_nghi_da_quyet_dinh', 'Đề nghị không còn chờ duyệt.');
    }
    if (cur.nguoiDeNghi !== actor.id && !can(actor, 'CN_DUYET')) {
      throw new ProblemError(403, 'khong_co_quyen_huy', 'Chỉ người đề nghị được hủy.');
    }
    const [g] = await tx
      .update(giaHanTt)
      .set({
        trangThai: 'huy',
        nguoiQuyetDinh: actor.id,
        ngayQuyetDinh: new Date(),
        version: cur.version + 1,
        updatedAt: new Date(),
        updatedBy: actor.id,
      })
      .where(eq(giaHanTt.id, id))
      .returning();
    await this.audit.record(
      {
        actor,
        action: 'gia_han.huy',
        entity: 'fin.gia_han_tt',
        entityId: id,
        before: { trang_thai: cur.trangThai },
        after: { trang_thai: 'huy' },
        ctx,
      },
      tx,
    );
    return this.view(actor, tx, g!);
  }
}
