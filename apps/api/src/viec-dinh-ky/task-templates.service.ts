/**
 * Mẫu việc định kỳ và sự vụ (`CH_MauCongViec`, ADR-008 mục 3.1): mọi nhân viên đọc, `CAIDAT` ghi.
 * Mẫu là nguồn hạn duy nhất (Q4); dòng lịch đã gắn chỉ để cảnh báo khi lệch. Không xóa, chỉ tắt.
 */
import {
  canh_bao_lech_han,
  ENUM_NGHIEP_VU,
  ky_va_han_cua_mau,
  ngay_viet_nam,
  type MaQuyen,
} from '@dnl/domain';
import { Inject, Injectable } from '@nestjs/common';
import { and, asc, eq, inArray, isNull, ne, sql } from 'drizzle-orm';
import { z } from 'zod';
import { AuditService, type RequestContext } from '../audit/audit.service.js';
import { can, type UserActor } from '../auth/actor.js';
import {
  invalid,
  khachTrongPhamVi,
  khoaGhi,
  maEnum,
  notFound,
  outOfScope,
  text,
  uuidRef,
} from '../common/chung.js';
import { nextCode } from '../common/code-sequence.js';
import { vaoCot } from '../common/cot.js';
import { chiNhanVien, ngayLe } from '../common/du-lieu.js';
import { versionConflict } from '../common/version.js';
import { DB, type Db, type DbOrTx } from '../db/client.js';
import { khachHang, lichNghiaVu, mauCongViec } from '../db/schema/index.js';
import { ScopeService } from '../scope/scope.service.js';
import { CHE_DO_EMAIL, ma_che_do, type CheDoEmail } from '../ops/email-cong-viec.js';
import { raDongLich } from './compliance-calendar.service.js';
import { raMauViec } from './sinh-viec.js';

const E = ENUM_NGHIEP_VU;
const so = (min: number, max: number) => z.number().int().min(min).max(max).nullable().optional();
const chuoiNgan = z.array(z.string().trim().min(1).max(100)).max(50);

const chung = {
  thang_sinh: so(1, 12),
  ngay_sinh: so(1, 31),
  /** Định kỳ: ngày hạn trong tháng; sự vụ: số ngày xử lý. */
  han_ngay: so(0, 365),
  han_cong_thang: so(0, 6),
  ap_dung_dich_vu: chuoiNgan.optional(),
  ap_dung_ky_ke_khai: maEnum(E.KY_KE_KHAI.ma),
  ap_dung_linh_vuc: z
    .array(z.enum(E.LINH_VUC.ma as [string, ...string[]]))
    .max(20)
    .optional(),
  ap_dung_lao_dong: z.boolean().optional(),
  chi_khach: z.array(z.uuid()).max(1000).optional(),
  loai_bc: text(200),
  sinh_ho_so_chung_tu: z.boolean().optional(),
  uu_tien: maEnum(E.UU_TIEN.ma),
  danh_muc: text(100),
  checklist: z.array(z.string().trim().min(1).max(300)).max(100).optional(),
  lich_nghia_vu_id: uuidRef,
  kich_hoat: z.boolean().optional(),
  /* Email gửi khách theo việc của mẫu (`mk_tplSave_`). */
  email_kh_che_do: z.enum(['khong', 'nhan_vien', 'tu_dong']).optional(),
  email_kh_ngay_gui: so(1, 28),
  email_kh_tieu_de: text(250),
  email_kh_noi_dung: text(8000),
};
const tenViec = z.string().trim().min(1).max(300);
const chuKy = z.enum(E.CHU_KY_CV.ma as [string, ...string[]]);
export const TemplateCreateBody = z.strictObject({ ...chung, ten_viec: tenViec, chu_ky: chuKy });
export const TemplatePatchBody = z.strictObject({
  ...chung,
  ten_viec: tenViec.optional(),
  chu_ky: chuKy.optional(),
});

type Mau = typeof mauCongViec.$inferSelect;

/** API dùng mã, cột giữ chữ của hệ cũ. */
const cotEmail = (patch: Partial<Mau>, che_do: CheDoEmail | undefined): Partial<Mau> =>
  che_do ? { ...patch, emailKhCheDo: CHE_DO_EMAIL[che_do] } : patch;

@Injectable()
export class TaskTemplatesService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly scope: ScopeService,
    private readonly audit: AuditService,
  ) {}

  private async views(tx: DbOrTx, actor: UserActor, ds: readonly Mau[]) {
    const lichIds = [...new Set(ds.map((m) => m.lichNghiaVuId).filter((x): x is string => !!x))];
    const lich = new Map(
      (lichIds.length
        ? await tx
            .select()
            .from(lichNghiaVu)
            .where(and(inArray(lichNghiaVu.id, lichIds), isNull(lichNghiaVu.deletedAt)))
        : []
      ).map((l) => [l.id, l]),
    );
    const le = await ngayLe(tx);
    const homNay = ngay_viet_nam();
    const duocSua = can(actor, 'CAIDAT' satisfies MaQuyen);
    return ds.map((m) => {
      const l = m.lichNghiaVuId ? lich.get(m.lichNghiaVuId) : undefined;
      // Kỳ gần nhất của mẫu: chạy "ép" ở tháng sinh việc đang diễn ra (quý) hoặc của năm nay.
      const thang = Number(homNay.slice(5, 7));
      const mocThang =
        m.chuKy === 'quy'
          ? thang - ((thang - 1) % 3)
          : m.chuKy === 'nam'
            ? (m.thangSinh ?? 1)
            : thang;
      const ky = ky_va_han_cua_mau(
        raMauViec(m),
        `${homNay.slice(0, 4)}-${String(mocThang).padStart(2, '0')}-01`,
        le,
        true,
      );
      return {
        id: m.id,
        code: m.code,
        version: m.version,
        ten_viec: m.tenViec,
        chu_ky: m.chuKy,
        thang_sinh: m.thangSinh,
        ngay_sinh: m.ngaySinh,
        han_ngay: m.hanNgay,
        han_cong_thang: m.hanCongThang,
        ap_dung_dich_vu: m.apDungDichVu ?? [],
        ap_dung_ky_ke_khai: m.apDungKyKeKhai,
        ap_dung_linh_vuc: m.apDungLinhVuc ?? [],
        ap_dung_lao_dong: m.apDungLaoDong,
        // Danh sách khách chọn tay chỉ dành cho người sửa cấu hình (không lộ khách ngoài phạm vi).
        chi_khach: duocSua ? (m.chiKhach ?? []) : null,
        so_chi_khach: m.chiKhach?.length ?? 0,
        loai_bc: m.loaiBc,
        sinh_ho_so_chung_tu: m.sinhHoSoChungTu,
        uu_tien: m.uuTien,
        danh_muc: m.danhMuc,
        checklist: m.checklist ?? [],
        lich_nghia_vu_id: m.lichNghiaVuId,
        ten_lich_nghia_vu: l?.tenViec ?? null,
        kich_hoat: m.kichHoat,
        email_kh_che_do: ma_che_do(m.emailKhCheDo),
        email_kh_ngay_gui: m.emailKhNgayGui,
        email_kh_tieu_de: m.emailKhTieuDe,
        email_kh_noi_dung: m.emailKhNoiDung,
        canh_bao_lech_han: l && ky ? canh_bao_lech_han(ky.han, raDongLich(l), le) : null,
      };
    });
  }

  private async view(tx: DbOrTx, actor: UserActor, row: Mau) {
    return (await this.views(tx, actor, [row]))[0]!;
  }

  async list(actor: UserActor) {
    chiNhanVien(actor);
    const ds = await this.db
      .select()
      .from(mauCongViec)
      .where(isNull(mauCongViec.deletedAt))
      .orderBy(sql`length(${mauCongViec.code})`, asc(mauCongViec.code));
    return { rows: await this.views(this.db, actor, ds) };
  }

  private async find(tx: DbOrTx, id: string, lock = false): Promise<Mau> {
    const query = tx
      .select()
      .from(mauCongViec)
      .where(and(eq(mauCongViec.id, id), isNull(mauCongViec.deletedAt)));
    const [row] = await (lock ? query.for('update') : query);
    if (!row) throw notFound('Không tìm thấy mẫu việc.');
    return row;
  }

  async get(actor: UserActor, id: string) {
    chiNhanVien(actor);
    return this.view(this.db, actor, await this.find(this.db, id));
  }

  /** Kiểm các ràng buộc phụ thuộc nhau trên bản ghi sau khi gộp. */
  private async kiem(tx: DbOrTx, actor: UserActor, moi: Partial<Mau>, cu?: Mau) {
    const v = { ...cu, ...moi };
    if (v.chuKy !== 'su_vu' && v.hanNgay != null && (v.hanNgay < 1 || v.hanNgay > 31)) {
      throw invalid('Ngày hạn của việc định kỳ từ 1 đến 31.');
    }
    if (v.sinhHoSoChungTu && v.chuKy !== 'thang') {
      throw invalid('Chỉ mẫu chu kỳ tháng được sinh hồ sơ chứng từ.');
    }
    if (moi.lichNghiaVuId && moi.lichNghiaVuId !== cu?.lichNghiaVuId) {
      const [l] = await tx
        .select({ id: lichNghiaVu.id })
        .from(lichNghiaVu)
        .where(and(eq(lichNghiaVu.id, moi.lichNghiaVuId), isNull(lichNghiaVu.deletedAt)));
      if (!l) throw invalid('Dòng lịch nghĩa vụ không tồn tại.');
    }
    const suaEmail = (['emailKhCheDo', 'emailKhTieuDe', 'emailKhNoiDung'] as const).some(
      (k) => moi[k] !== undefined,
    );
    if (
      suaEmail &&
      ma_che_do(v.emailKhCheDo ?? null) !== 'khong' &&
      (!v.emailKhTieuDe?.trim() || !v.emailKhNoiDung?.trim())
    ) {
      throw invalid('Nhập tiêu đề và nội dung email trước khi bật gửi.');
    }
    const them = [...new Set(moi.chiKhach ?? [])].filter((x) => !cu?.chiKhach?.includes(x));
    if (them.length) {
      const co = await tx
        .select({ id: khachHang.id })
        .from(khachHang)
        .where(and(inArray(khachHang.id, them), khachTrongPhamVi(this.scope, actor)));
      if (co.length !== them.length) throw outOfScope('Bạn không có quyền với khách hàng này.');
    }
  }

  /** `MauSinhChecklist` là một mẫu duy nhất: bật ở mẫu này thì gỡ ở mẫu đang giữ. */
  private async goCoChungTu(tx: DbOrTx, actor: UserActor, tru: string | null, ctx: RequestContext) {
    await khoaGhi(tx, 'mau_cong_viec.ho_so');
    const cu = await tx
      .update(mauCongViec)
      .set({
        sinhHoSoChungTu: false,
        version: sql`${mauCongViec.version} + 1`,
        updatedAt: new Date(),
        updatedBy: actor.id,
      })
      .where(
        and(
          eq(mauCongViec.sinhHoSoChungTu, true),
          isNull(mauCongViec.deletedAt),
          tru ? ne(mauCongViec.id, tru) : undefined,
        ),
      )
      .returning({ id: mauCongViec.id });
    for (const m of cu) {
      await this.audit.record(
        {
          actor,
          action: 'mau_cong_viec.sua',
          entity: 'ops.mau_cong_viec',
          entityId: m.id,
          after: { sinh_ho_so_chung_tu: false },
          ctx,
        },
        tx,
      );
    }
  }

  async create(
    tx: DbOrTx,
    actor: UserActor,
    input: z.infer<typeof TemplateCreateBody>,
    ctx: RequestContext,
  ) {
    chiNhanVien(actor);
    const patch = cotEmail(vaoCot<Mau>(input), input.email_kh_che_do);
    await this.kiem(tx, actor, patch);
    if (patch.sinhHoSoChungTu) await this.goCoChungTu(tx, actor, null, ctx);
    const [row] = await tx
      .insert(mauCongViec)
      .values({
        ...patch,
        tenViec: input.ten_viec,
        code: await nextCode(tx, 'ops.mau_cong_viec'),
        createdBy: actor.id,
        updatedBy: actor.id,
      })
      .returning();
    await this.audit.record(
      {
        actor,
        action: 'mau_cong_viec.tao',
        entity: 'ops.mau_cong_viec',
        entityId: row!.id,
        after: row,
        ctx,
      },
      tx,
    );
    return this.view(tx, actor, row!);
  }

  async update(
    actor: UserActor,
    id: string,
    version: number,
    input: z.infer<typeof TemplatePatchBody>,
    ctx: RequestContext,
  ) {
    chiNhanVien(actor);
    return this.db.transaction(async (tx) => {
      // Khóa cờ chứng từ trước khóa dòng: hai lệnh bật cờ cùng lúc giữ chéo dòng của nhau sẽ deadlock.
      if (input.sinh_ho_so_chung_tu) await khoaGhi(tx, 'mau_cong_viec.ho_so');
      const cur = await this.find(tx, id, true);
      if (cur.version !== version) throw versionConflict();
      const patch = cotEmail(vaoCot<Mau>(input), input.email_kh_che_do);
      await this.kiem(tx, actor, patch, cur);
      if (patch.sinhHoSoChungTu) await this.goCoChungTu(tx, actor, id, ctx);
      const [row] = await tx
        .update(mauCongViec)
        .set({ ...patch, version: cur.version + 1, updatedAt: new Date(), updatedBy: actor.id })
        .where(eq(mauCongViec.id, id))
        .returning();
      await this.audit.record(
        {
          actor,
          action: 'mau_cong_viec.sua',
          entity: 'ops.mau_cong_viec',
          entityId: id,
          before: cur,
          after: row,
          ctx,
        },
        tx,
      );
      return this.view(tx, actor, row!);
    });
  }
}
