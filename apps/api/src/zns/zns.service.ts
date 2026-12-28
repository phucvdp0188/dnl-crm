/**
 * Cài đặt ngân sách và mẫu ZNS (`zns_admin_`, `zns_save_`, `zns_sync_`). Xem: `CAIDAT`, `ZNS_CD` hoặc
 * `ZNS_DUYET`; sửa: `CAIDAT`.
 */
import {
  BANG_KENH_MAC_DINH,
  ENUM_NGHIEP_VU,
  ghep_tham_so_mac_dinh,
  kiem_cau_hinh_zns,
  tag_zns,
  TEN_CAI_DAT_ZNS,
  type CauHinhZns,
  type LoaiTinKhach,
  type TagZns,
} from '@dnl/domain';
import { Inject, Injectable } from '@nestjs/common';
import { and, asc, eq, isNull } from 'drizzle-orm';
import { z } from 'zod';
import { AuditService, type RequestContext } from '../audit/audit.service.js';
import type { UserActor } from '../auth/actor.js';
import { khoaGhi, notFound } from '../common/chung.js';
import { nextCode } from '../common/code-sequence.js';
import { caiDatBat, chiNhanVien } from '../common/du-lieu.js';
import { ProblemError } from '../common/problem.js';
import { versionConflict } from '../common/version.js';
import { ghiCaiDat } from '../cong-no/cau-hinh-cn.js';
import { DB, type Db, type DbOrTx } from '../db/client.js';
import { znsMau } from '../db/schema/index.js';
import { docCauHinhGui } from '../tich-hop/gui-khach/cau-hinh.js';
import { LoiZalo, type HanMucZns } from '../tich-hop/zalo/zalo-client.js';
import { ZALO_CTX, type ZaloCtx } from '../tich-hop/zalo/zalo-ctx.js';
import { docCauHinhZns, docDaDung, docMau, type MauRow } from '../tich-hop/zns/so-zns.js';
import { CAI_DAT_VONG_GUI } from '../tich-hop/zns/vong-chien-dich.js';
import { canMotTrong, XEM_CAI_DAT } from './quyen.js';

const LOAI = Object.keys(BANG_KENH_MAC_DINH) as [LoaiTinKhach, ...LoaiTinKhach[]];
const so = z.number().int().min(0).max(999_999_999_999).optional();
const gio = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/)
  .optional();
const templateId = z
  .string()
  .trim()
  .max(50)
  .regex(/^[A-Za-z0-9_-]*$/);

export const ZnsSettingsBody = z.strictObject({
  ngan_sach: so,
  tu_dong: so,
  chien_dich: so,
  tran_ngay: so,
  canh_bao: z.number().int().min(0).max(100).optional(),
  vuot_gap: z.boolean().optional(),
  toi_da_khach: so,
  khong_trung: z.number().int().min(0).max(3650).optional(),
  gio_tu: gio,
  gio_den: gio,
  vong_gui: z.boolean().optional(),
  /** Thay cả bảng mẫu theo loại tin. */
  loai_mau: z
    .array(
      z.strictObject({
        loai: z.enum(LOAI),
        mau: templateId,
        toi_da: z.number().int().min(0).max(1000),
      }),
    )
    .max(LOAI.length)
    .optional(),
});

export const ZnsTemplateBody = z.strictObject({
  template_id: templateId.min(3),
  ten: z.string().trim().max(200).optional(),
  tag: z.enum(ENUM_NGHIEP_VU.TAG_ZNS.ma as [string, ...string[]]).optional(),
  don_gia: so,
});

export const ZnsTemplatePatch = z.strictObject({
  don_gia: so,
  ghep_truong: z.record(z.string().max(60), z.string().max(500)).optional(),
  chi_chien_dich: z.boolean().optional(),
});

export const viewMau = (m: MauRow) => ({
  id: m.id,
  code: m.code,
  version: m.version,
  template_id: m.templateId,
  ten: m.ten,
  tag: m.tag,
  don_gia: Number(m.donGia),
  gia_tay: m.giaTay,
  tham_so: (Array.isArray(m.thamSo) ? m.thamSo : []) as string[],
  ghep_truong: (m.ghepTruong ?? {}) as Record<string, string>,
  da_duyet: m.daDuyet,
  chi_chien_dich: m.chiChienDich,
  dong_bo_luc: m.dongBoLuc?.toISOString() ?? null,
});

/** Hạn mức Zalo được nhớ tạm, như hệ cũ. */
const NHO_HAN_MUC_MS = 10 * 60_000;

@Injectable()
export class ZnsService {
  private hanMucNho: { luc: number; giaTri: HanMucZns } | null = null;

  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(ZALO_CTX) private readonly zalo: ZaloCtx | null,
    private readonly audit: AuditService,
  ) {}

  /** Số tin ZNS còn gửi được hôm nay. Chỉ để báo: Zalo tắt, chưa kết nối hay lỗi thì `null`. */
  async hanMuc(actor: UserActor): Promise<{ han_muc: HanMucZns | null }> {
    canMotTrong(actor, XEM_CAI_DAT);
    const z = this.zalo;
    if (!z) return { han_muc: null };
    const nho = this.hanMucNho;
    if (nho && Date.now() - nho.luc < NHO_HAN_MUC_MS) return { han_muc: nho.giaTri };
    try {
      if (!(await z.tokens.trangThai()).da_ket_noi) return { han_muc: null };
      const giaTri = await z.tokens.goi((access) => z.client.hanMucZns(access));
      this.hanMucNho = { luc: Date.now(), giaTri };
      return { han_muc: giaTri };
    } catch (e) {
      if (!(e instanceof LoiZalo)) throw e;
      return { han_muc: null };
    }
  }

  private async xemCaiDat(tx: DbOrTx) {
    const c = await docCauHinhZns(tx);
    const chung = (await docCauHinhGui(tx)).zns_mau;
    return {
      ngan_sach: c.ngan_sach,
      tu_dong: c.tu_dong,
      chien_dich: c.chien_dich,
      tran_ngay: c.tran_ngay,
      canh_bao: c.canh_bao,
      vuot_gap: c.vuot_gap,
      toi_da_khach: c.toi_da_khach,
      khong_trung: c.khong_trung,
      gio_tu: c.gio_tu,
      gio_den: c.gio_den,
      vong_gui: await caiDatBat(tx, CAI_DAT_VONG_GUI),
      zalo_bat: !!this.zalo,
      mau_chung: chung,
      loai_mau: LOAI.filter((l) => BANG_KENH_MAC_DINH[l].nhom === 'kh').map((l) => ({
        loai: l,
        ten: BANG_KENH_MAC_DINH[l].ten,
        mau: c.loai_mau[l]?.mau ?? '',
        toi_da: c.loai_mau[l]?.toi_da ?? 0,
      })),
      da_dung: await docDaDung(tx, new Date()),
    };
  }

  async settings(actor: UserActor) {
    canMotTrong(actor, XEM_CAI_DAT);
    return this.xemCaiDat(this.db);
  }

  async saveSettings(
    actor: UserActor,
    input: z.infer<typeof ZnsSettingsBody>,
    ctx: RequestContext,
  ) {
    chiNhanVien(actor);
    return this.db.transaction(async (tx) => {
      await khoaGhi(tx, 'zns.ngan_sach');
      const cu = await docCauHinhZns(tx);
      const { vong_gui, loai_mau, ...doi } = input;
      const moi = { ...cu, ...doi } as CauHinhZns;
      kiem_cau_hinh_zns(moi);
      const ghi: [string, string][] = [];
      for (const [k, v] of Object.entries(doi)) {
        if (v === undefined) continue;
        const ten = TEN_CAI_DAT_ZNS[k as keyof typeof TEN_CAI_DAT_ZNS];
        ghi.push([ten, typeof v === 'boolean' ? (v ? 'Có' : 'Không') : String(v)]);
      }
      if (loai_mau) {
        ghi.push([
          TEN_CAI_DAT_ZNS.loai_mau,
          JSON.stringify(
            Object.fromEntries(
              loai_mau
                .filter((x) => x.mau || x.toi_da)
                .map((x) => [x.loai, { mau: x.mau, toiDa: x.toi_da }]),
            ),
          ),
        ]);
      }
      if (vong_gui !== undefined) ghi.push([CAI_DAT_VONG_GUI, String(vong_gui)]);
      const truoc: Record<string, string> = {};
      for (const [ten, giaTri] of ghi) truoc[ten] = await ghiCaiDat(tx, ten, giaTri, actor.id);
      if (ghi.length) {
        await this.audit.record(
          {
            actor,
            action: 'zns.cai_dat',
            entity: 'sys.cai_dat',
            entityId: null,
            before: truoc,
            after: Object.fromEntries(ghi),
            ctx,
          },
          tx,
        );
      }
      return this.xemCaiDat(tx);
    });
  }

  async templates(actor: UserActor) {
    canMotTrong(actor, XEM_CAI_DAT);
    const rows = await this.db
      .select()
      .from(znsMau)
      .where(isNull(znsMau.deletedAt))
      .orderBy(asc(znsMau.code));
    return { data: rows.map(viewMau) };
  }

  private async ghiNhatKy(
    tx: DbOrTx,
    actor: UserActor,
    action: string,
    id: string,
    before: unknown,
    after: unknown,
    ctx: RequestContext,
  ) {
    await this.audit.record(
      { actor, action, entity: 'crm.zns_mau', entityId: id, before, after, ctx },
      tx,
    );
  }

  async createTemplate(
    tx: DbOrTx,
    actor: UserActor,
    input: z.infer<typeof ZnsTemplateBody>,
    ctx: RequestContext,
  ) {
    chiNhanVien(actor);
    await khoaGhi(tx, 'zns.ngan_sach');
    if (await docMau(tx, input.template_id)) {
      throw new ProblemError(409, 'mau_da_co', 'Mẫu ZNS này đã có.');
    }
    const tag = (input.tag ?? 'giao_dich') as TagZns;
    const [r] = await tx
      .insert(znsMau)
      .values({
        code: await nextCode(tx, 'crm.zns_mau'),
        templateId: input.template_id,
        ten: input.ten || `Mẫu ${input.template_id}`,
        tag,
        donGia: String(input.don_gia ?? 0),
        giaTay: input.don_gia !== undefined,
        // Thêm tay là mẫu đã được Zalo duyệt (`zns_save_`); đồng bộ sau sẽ sửa lại nếu khác.
        daDuyet: true,
        chiChienDich: tag === 'quang_ba',
        createdBy: actor.id,
        updatedBy: actor.id,
      })
      .returning();
    await this.ghiNhatKy(tx, actor, 'zns.mau.tao', r!.id, null, viewMau(r!), ctx);
    return viewMau(r!);
  }

  async updateTemplate(
    actor: UserActor,
    id: string,
    version: number,
    input: z.infer<typeof ZnsTemplatePatch>,
    ctx: RequestContext,
  ) {
    chiNhanVien(actor);
    return this.db.transaction(async (tx) => {
      await khoaGhi(tx, 'zns.ngan_sach');
      const [cu] = await tx
        .select()
        .from(znsMau)
        .where(and(eq(znsMau.id, id), isNull(znsMau.deletedAt)))
        .for('update');
      if (!cu) throw notFound();
      if (cu.version !== version) throw versionConflict();
      if (input.chi_chien_dich === false && cu.tag === 'quang_ba') {
        throw new ProblemError(409, 'mau_quang_ba', 'Mẫu quảng bá chỉ dùng cho chiến dịch.');
      }
      const giaDoi = input.don_gia !== undefined && input.don_gia !== Number(cu.donGia);
      const [r] = await tx
        .update(znsMau)
        .set({
          ...(giaDoi ? { donGia: String(input.don_gia), giaTay: true } : {}),
          ...(input.ghep_truong ? { ghepTruong: input.ghep_truong } : {}),
          ...(input.chi_chien_dich !== undefined ? { chiChienDich: input.chi_chien_dich } : {}),
          version: cu.version + 1,
          updatedAt: new Date(),
          updatedBy: actor.id,
        })
        .where(eq(znsMau.id, id))
        .returning();
      await this.ghiNhatKy(tx, actor, 'zns.mau.sua', id, viewMau(cu), viewMau(r!), ctx);
      return viewMau(r!);
    });
  }

  /** Lấy mẫu từ Zalo (ngoài transaction), rồi ghi một lần. Đơn giá sửa tay và ghép đã sửa được giữ. */
  async sync(actor: UserActor, ctx: RequestContext) {
    chiNhanVien(actor);
    const z = this.zalo;
    if (!z) throw new ProblemError(409, 'zalo_chua_bat', 'Kênh Zalo đang tắt.');
    if (!(await z.tokens.trangThai()).da_ket_noi) {
      throw new ProblemError(409, 'zalo_chua_ket_noi', 'Chưa kết nối Zalo OA.');
    }
    let mau;
    try {
      const ds = await z.tokens.goi((a) => z.client.danhSachMauZns(a));
      mau = [];
      for (const m of ds.filter((x) => x.templateId)) {
        const ct = await z.tokens.goi((a) => z.client.chiTietMauZns(a, m.templateId));
        mau.push({ ...ct, templateId: m.templateId, ten: ct.ten || m.ten, goc: m.trangThai });
      }
    } catch (e) {
      const ma = e instanceof Error ? e.message : 'khong_ro';
      throw new ProblemError(
        502,
        'zalo_loi',
        `Không lấy được mẫu từ Zalo (${ma}). Kiểm tra quyền "Quản lý Message Template" của OA.`,
      );
    }
    return this.db.transaction(async (tx) => {
      await khoaGhi(tx, 'zns.ngan_sach');
      for (const m of mau) {
        const cu = await docMau(tx, m.templateId);
        const tag = tag_zns(m.tag, (cu?.tag as TagZns | null) ?? null);
        const chung = {
          ten: m.ten,
          tag,
          thamSo: m.thamSo,
          ghepTruong: ghep_tham_so_mac_dinh(
            m.thamSo,
            (cu?.ghepTruong ?? {}) as Record<string, string>,
          ),
          daDuyet: /ENABLE/i.test(m.trangThai || m.goc),
          dongBoLuc: new Date(),
          updatedAt: new Date(),
          updatedBy: actor.id,
          ...(tag === 'quang_ba' ? { chiChienDich: true } : {}),
        };
        if (cu) {
          await tx
            .update(znsMau)
            .set({
              ...chung,
              ...(m.donGia > 0 && !cu.giaTay ? { donGia: String(Math.round(m.donGia)) } : {}),
              version: cu.version + 1,
            })
            .where(eq(znsMau.id, cu.id));
        } else {
          await tx.insert(znsMau).values({
            ...chung,
            code: await nextCode(tx, 'crm.zns_mau'),
            templateId: m.templateId,
            donGia: String(Math.round(m.donGia)),
            createdBy: actor.id,
          });
        }
      }
      await this.audit.record(
        {
          actor,
          action: 'zns.mau.dong_bo',
          entity: 'crm.zns_mau',
          entityId: null,
          before: null,
          after: { so_mau: mau.length },
          ctx,
        },
        tx,
      );
      return { so_mau: mau.length };
    });
  }
}
