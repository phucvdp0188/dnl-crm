/**
 * Liên kết khách ↔ Zalo cho nhân viên: xem và đổi mã (Z60), gỡ liên kết, hộp "chưa liên kết" (Z74), gán tay (Z63),
 * trao đổi của khách. Mọi route cần `TD_GUI` và là nhân viên; phạm vi kiểm bằng `ScopeService` (ngoài phạm vi → 404).
 */
import { randomBytes } from 'node:crypto';
import { chuan_cau_hinh_cua_so, cua_so_zalo, tien_to_zalo } from '@dnl/domain';
import { Inject, Injectable } from '@nestjs/common';
import { and, desc, eq, inArray, isNull, lt, or, sql } from 'drizzle-orm';
import { z } from 'zod';
import { AuditService, type RequestContext } from '../../audit/audit.service.js';
import type { UserActor } from '../../auth/actor.js';
import { KH_COLS } from '../../common/chung.js';
import { caiDatChu } from '../../common/du-lieu.js';
import { ProblemError } from '../../common/problem.js';
import { DB, type Db, type DbOrTx } from '../../db/client.js';
import { khachHang, lienHe, tinDi, traoDoi, zaloSuKien } from '../../db/schema/index.js';
import { REDIS } from '../../infra/infra.module.js';
import type { Redis } from 'ioredis';
import { ScopeService } from '../../scope/scope.service.js';
import { khoaSinhMa, tinhMaLienHe } from './ma-lien-ket.js';
import { dsSapMat } from './sap-mat.js';
import { ghiTraoDoiVaoKhach, khachCuaUid } from './su-kien.js';
import { ZALO_CTX, type ZaloCtx } from './zalo-ctx.js';

const iso = (d: Date | null) => d?.toISOString() ?? null;
const khongTimThay = () => new ProblemError(404, 'not_found', 'Không tìm thấy.');
const UID = /^\d{6,25}$/;

const ConTro = z.object({ luc: z.iso.datetime(), id: z.uuid() });

function docConTro(cursor: string): { luc: Date; id: string } {
  const [luc, id] = Buffer.from(cursor, 'base64url').toString('utf8').split('|');
  const p = ConTro.safeParse({ luc, id });
  if (!p.success) throw new ProblemError(400, 'validation', 'Con trỏ không hợp lệ.');
  return { luc: new Date(p.data.luc), id: p.data.id };
}

export const GanBody = z.object({
  lien_he_id: z.uuid(),
  /** Uid đã gắn người liên hệ khác: một Zalo có thể nhận tin của nhiều doanh nghiệp, nhưng phải xác nhận (Z63). */
  xac_nhan: z.boolean().optional(),
});

export const ChuaLienKetQuery = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

@Injectable()
export class ZaloLienKetService {
  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(ZALO_CTX) private readonly ctx: ZaloCtx | null,
    @Inject(REDIS) private readonly redis: Redis,
    private readonly scope: ScopeService,
    private readonly audit: AuditService,
  ) {}

  private bat(): ZaloCtx {
    if (!this.ctx) throw new ProblemError(503, 'zalo_tat', 'Tính năng Zalo đang tắt.');
    return this.ctx;
  }

  private static nhanVien(actor: UserActor): void {
    if (actor.actorType !== 'staff') {
      throw new ProblemError(403, 'forbidden', 'Không có quyền.');
    }
  }

  /**
   * Người liên hệ mà người gọi được thao tác Zalo (xem mã, đổi mã, gỡ, gán). S67: thấy người liên hệ chưa đủ,
   * phải thấy **mọi** khách của họ, vì Zalo của họ nhận tin của tất cả các khách đó. Hai đường nối khách giống
   * `khachCuaUid`. Thông điệp không nêu tên để không lộ khách ngoài phạm vi.
   */
  private async lienHeTrongPhamVi(tx: DbOrTx, actor: UserActor, id: string) {
    ZaloLienKetService.nhanVien(actor);
    const [lh] = await tx
      .select()
      .from(lienHe)
      .where(and(eq(lienHe.id, id), isNull(lienHe.deletedAt), this.scope.contactCondition(actor)));
    if (!lh) throw khongTimThay();
    const [ngoai] = await tx
      .select({ id: khachHang.id })
      .from(khachHang)
      .where(
        and(
          isNull(khachHang.deletedAt),
          or(
            eq(khachHang.lienHeId, lh.id),
            sql`exists (select 1 from crm.kh_lien_he r where r.khach_hang_id = crm.khach_hang.id
              and r.lien_he_id = ${lh.id} and r.deleted_at is null)`,
          ),
          // Khách chưa ai phụ trách cho điều kiện NULL: tính là ngoài phạm vi.
          sql`not coalesce(${this.scope.customerCondition(actor, KH_COLS)}, false)`,
        ),
      )
      .limit(1);
    if (ngoai) {
      throw new ProblemError(
        409,
        'lien_he_ngoai_pham_vi',
        'Người liên hệ này còn thuộc khách ngoài phạm vi của bạn. Nhờ quản lý xử lý.',
      );
    }
    return lh;
  }

  private async cuaSo(tx: DbOrTx, lh: { zaloUid: string | null; zaloTuongTacCuoi: Date | null }) {
    const cfg = chuan_cau_hinh_cua_so({
      so_ngay: await caiDatChu(tx, 'ZaloSoNgay'),
      an_toan_gio: await caiDatChu(tx, 'ZaloAnToanGio'),
    });
    const c = cua_so_zalo(
      { zalo_uid: lh.zaloUid, zalo_tuong_tac_cuoi: lh.zaloTuongTacCuoi },
      new Date(),
      cfg,
    );
    return { da_lien_ket: c.da_lien_ket, mo: c.mo, con_gio: c.con_gio, het_luc: iso(c.het_luc) };
  }

  /** Menu 06. Chỉ đọc nên vẫn xem được khi Zalo tắt. */
  async sapMat(actor: UserActor) {
    ZaloLienKetService.nhanVien(actor);
    return dsSapMat(this.db, this.scope, actor, new Date());
  }

  /** Mã và trạng thái liên kết của một người liên hệ. Mã chỉ trả cho người có quyền trong phạm vi. */
  async xemLienHe(actor: UserActor, lienHeId: string) {
    const ctx = this.bat();
    const lh = await this.lienHeTrongPhamVi(this.db, actor, lienHeId);
    const km = await khoaSinhMa(this.db, ctx.khoa);
    const tienTo = tien_to_zalo(await caiDatChu(this.db, 'TenVietTat'));
    return {
      lien_he_id: lh.id,
      ma: `${tienTo}-LH-${tinhMaLienHe(km, lh.code, lh.zaloMaMoi)}`,
      da_lien_ket: !!lh.zaloUid,
      ten_zalo: lh.zaloTen,
      tuong_tac_cuoi: iso(lh.zaloTuongTacCuoi),
      cua_so: await this.cuaSo(this.db, lh),
    };
  }

  /** Đổi muối = cấp mã mới (mã cũ hết dùng). */
  async doiMa(actor: UserActor, lienHeId: string, ctx: RequestContext) {
    this.bat();
    await this.db.transaction(async (tx) => {
      const lh = await this.lienHeTrongPhamVi(tx, actor, lienHeId);
      await tx
        .update(lienHe)
        .set({ zaloMaMoi: randomBytes(6).toString('hex') })
        .where(eq(lienHe.id, lh.id));
      await this.audit.record(
        { actor, action: 'zalo.doi_ma', entity: 'crm.lien_he', entityId: lh.id, ctx },
        tx,
      );
    });
    return this.xemLienHe(actor, lienHeId);
  }

  async goLienKet(actor: UserActor, lienHeId: string, ctx: RequestContext) {
    this.bat();
    await this.db.transaction(async (tx) => {
      const lh = await this.lienHeTrongPhamVi(tx, actor, lienHeId);
      await tx
        .update(lienHe)
        .set({ zaloUid: null, zaloTen: null, zaloTuongTacCuoi: null })
        .where(eq(lienHe.id, lh.id));
      await this.audit.record(
        { actor, action: 'zalo.go_lien_ket', entity: 'crm.lien_he', entityId: lh.id, ctx },
        tx,
      );
    });
    return this.xemLienHe(actor, lienHeId);
  }

  /** Hộp "chưa liên kết": gom theo uid. Chỉ nhân viên có `TD_GUI`. */
  async hopChuaLienKet(actor: UserActor, q: z.infer<typeof ChuaLienKetQuery>) {
    this.bat();
    ZaloLienKetService.nhanVien(actor);
    const rows = await this.db
      .select({
        uid: zaloSuKien.uid,
        ten: sql<string | null>`max(${zaloSuKien.tenZalo})`,
        so_tin: sql<number>`count(*)::int`,
        tin_cuoi: sql<Date>`max(${zaloSuKien.lucGui})`,
        noi_dung: sql<
          string | null
        >`(array_agg(${zaloSuKien.noiDung} order by ${zaloSuKien.lucGui} desc))[1]`,
      })
      .from(zaloSuKien)
      .where(and(eq(zaloSuKien.trangThai, 'chua_lien_ket'), isNull(zaloSuKien.deletedAt)))
      .groupBy(zaloSuKien.uid)
      .orderBy(desc(sql`max(${zaloSuKien.lucGui})`))
      .limit(q.limit);
    return {
      rows: rows.map((r) => ({
        uid: r.uid,
        ten_zalo: r.ten,
        so_tin: r.so_tin,
        tin_cuoi_luc: new Date(r.tin_cuoi).toISOString(),
        tin_cuoi: r.noi_dung?.slice(0, 200) ?? null,
      })),
    };
  }

  /**
   * S43 (đổi Z63): uid đang thuộc khách hay người liên hệ ngoài phạm vi người gán thì từ chối, kể cả khi đã xác
   * nhận. Thông điệp không nêu tên để không lộ khách ngoài phạm vi.
   */
  private async uidTrongPhamVi(tx: DbOrTx, actor: UserActor, uid: string): Promise<void> {
    const tuChoi = () =>
      new ProblemError(
        409,
        'uid_ngoai_pham_vi',
        'Zalo này đang liên kết với khách ngoài phạm vi của bạn. Nhờ quản lý xử lý.',
      );
    const ids = (await khachCuaUid(tx, uid)).map((k) => k.khachId);
    if (ids.length) {
      const thay = await tx
        .select({ id: khachHang.id })
        .from(khachHang)
        .where(and(inArray(khachHang.id, ids), this.scope.customerCondition(actor, KH_COLS)));
      if (thay.length < ids.length) throw tuChoi();
    }
    const [ngoai] = await tx
      .select({ id: lienHe.id })
      .from(lienHe)
      .where(
        and(
          eq(lienHe.zaloUid, uid),
          isNull(lienHe.deletedAt),
          sql`not coalesce(${this.scope.contactCondition(actor)}, false)`,
        ),
      )
      .limit(1);
    if (ngoai) throw tuChoi();
  }

  /** Z63: gán tay một uid đang nằm trong hộp cho một người liên hệ trong phạm vi. */
  async gan(actor: UserActor, uid: string, body: z.infer<typeof GanBody>, ctx: RequestContext) {
    this.bat();
    ZaloLienKetService.nhanVien(actor);
    if (!UID.test(uid)) throw new ProblemError(400, 'validation', 'Mã Zalo không hợp lệ.');
    // Mỗi người gán tối đa 30 lần mỗi giờ; Redis lỗi thì không chặn (đã đăng nhập, có quyền).
    try {
      const k = `zalo:gan:${actor.id}`;
      const n = await this.redis.incr(k);
      if (n === 1) await this.redis.expire(k, 3600);
      if (n > 30) throw new ProblemError(429, 'rate_limited', 'Gán quá nhiều lần, thử lại sau.');
    } catch (e) {
      if (e instanceof ProblemError) throw e;
    }
    return this.db.transaction(async (tx) => {
      const lh = await this.lienHeTrongPhamVi(tx, actor, body.lien_he_id);
      const sk = await tx
        .select({ id: zaloSuKien.id, tenZalo: zaloSuKien.tenZalo })
        .from(zaloSuKien)
        .where(eq(zaloSuKien.uid, uid))
        .limit(1);
      // Chỉ gán được uid đã thật sự nhắn vào OA: không liên kết uid tùy ý.
      if (!sk.length) throw khongTimThay();
      await this.uidTrongPhamVi(tx, actor, uid);
      const khac = await tx
        .select({ id: lienHe.id })
        .from(lienHe)
        .where(
          and(eq(lienHe.zaloUid, uid), isNull(lienHe.deletedAt), sql`${lienHe.id} <> ${lh.id}`),
        )
        .limit(1);
      if (khac.length && !body.xac_nhan) {
        throw new ProblemError(
          409,
          'uid_da_lien_ket',
          'Zalo này đã liên kết với người liên hệ khác. Xác nhận nếu cùng một người đại diện nhiều doanh nghiệp.',
        );
      }
      const cuoi = await tx
        .select({ luc: sql<Date | null>`max(${zaloSuKien.lucGui})` })
        .from(zaloSuKien)
        .where(eq(zaloSuKien.uid, uid));
      const ten = sk[0]!.tenZalo;
      await tx
        .update(lienHe)
        .set({
          zaloUid: uid,
          zaloTen: ten,
          zaloTuongTacCuoi: cuoi[0]?.luc ? new Date(cuoi[0].luc) : null,
          zaloKhongPh: 0,
          zaloUuTienEmail: false,
        })
        .where(eq(lienHe.id, lh.id));
      // Z63: các tin "chưa liên kết" của uid thành trao đổi của khách.
      const tin = await tx
        .select()
        .from(zaloSuKien)
        .where(
          and(
            eq(zaloSuKien.uid, uid),
            eq(zaloSuKien.trangThai, 'chua_lien_ket'),
            isNull(zaloSuKien.deletedAt),
          ),
        )
        .for('update');
      const ds = await khachCuaUid(tx, uid);
      for (const ev of tin) {
        await ghiTraoDoiVaoKhach(tx, ev, ds, new Date());
        await tx
          .update(zaloSuKien)
          .set({ trangThai: 'da_xu_ly', ketQuaMa: 'gan_tay', lienHeId: lh.id })
          .where(eq(zaloSuKien.id, ev.id));
      }
      await this.audit.record(
        {
          actor,
          action: 'zalo.gan_tay',
          entity: 'crm.lien_he',
          entityId: lh.id,
          after: { so_tin: tin.length },
          ctx,
        },
        tx,
      );
      return { lien_he_id: lh.id, so_tin_chuyen: tin.length, so_khach: ds.length };
    });
  }

  /** Trao đổi của một khách (`TD_GUI`, phạm vi khách). */
  async traoDoiCuaKhach(actor: UserActor, khachId: string, limit: number, cursor?: string) {
    ZaloLienKetService.nhanVien(actor);
    const [k] = await this.db
      .select({ id: khachHang.id })
      .from(khachHang)
      .where(
        and(
          eq(khachHang.id, khachId),
          isNull(khachHang.deletedAt),
          this.scope.customerCondition(actor, KH_COLS),
        ),
      );
    if (!k) throw khongTimThay();
    // Mở luồng (trang đầu) là đã xem các tin khách gửi (`chat_get_` hệ cũ); số "tin chưa đọc" của Tổng quan.
    if (!cursor) {
      await this.db
        .update(traoDoi)
        .set({ nvDaXemLuc: new Date() })
        .where(
          and(
            eq(traoDoi.khachHangId, k.id),
            eq(traoDoi.benGui, 'khach'),
            isNull(traoDoi.nvDaXemLuc),
            isNull(traoDoi.deletedAt),
          ),
        );
    }
    // Con trỏ theo (thời điểm, id): tin gán tay hoặc chuyển từ hệ cũ có mã mới nhưng thời điểm cũ.
    const truoc = cursor ? docConTro(cursor) : null;
    const rows = await this.db
      .select()
      .from(traoDoi)
      .where(
        and(
          eq(traoDoi.khachHangId, k.id),
          isNull(traoDoi.deletedAt),
          truoc
            ? or(
                lt(traoDoi.luc, truoc.luc),
                and(eq(traoDoi.luc, truoc.luc), lt(traoDoi.id, truoc.id)),
              )
            : undefined,
        ),
      )
      .orderBy(desc(traoDoi.luc), desc(traoDoi.id))
      .limit(limit + 1);
    const trang = rows.slice(0, limit);
    const nhomIds = trang.flatMap((t) => (t.nhomTinId ? [t.nhomTinId] : []));
    const tin = nhomIds.length
      ? await this.db
          .select({ nhomId: tinDi.nhomId, trangThai: tinDi.trangThai })
          .from(tinDi)
          .where(inArray(tinDi.nhomId, nhomIds))
      : [];
    /** Gộp như nhóm tin: còn chờ → đang gửi; có tin đi → đã gửi; không rõ → không rõ; còn lại là lỗi. */
    const gui = (nhomId: string | null) => {
      const ds = tin.filter((x) => x.nhomId === nhomId).map((x) => x.trangThai);
      if (!nhomId || !ds.length) return null;
      const trang_thai = ds.some((x) => x === 'cho' || x === 'dang_gui')
        ? ('dang_gui' as const)
        : ds.includes('da_gui')
          ? ('da_gui' as const)
          : ds.includes('khong_ro')
            ? ('khong_ro' as const)
            : ('loi' as const);
      return { trang_thai };
    };
    return {
      rows: trang.map((t) => ({
        id: t.id,
        code: t.code,
        ben_gui: t.benGui,
        kenh: t.kenh,
        noi_dung: t.noiDung,
        luc: t.luc.toISOString(),
        gui: gui(t.nhomTinId),
      })),
      next_cursor:
        rows.length > limit && trang.at(-1)
          ? Buffer.from(`${trang.at(-1)!.luc.toISOString()}|${trang.at(-1)!.id}`).toString(
              'base64url',
            )
          : null,
    };
  }
}
