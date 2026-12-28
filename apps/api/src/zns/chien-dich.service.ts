/**
 * Chiến dịch ZNS (`zns_cdPreview_`, `zns_cdSave_`, `zns_cdAct_`, `zns_cdList_`). Tạo và điều hành: `ZNS_CD`;
 * duyệt: `ZNS_DUYET`. Người nhận lọc trên mọi khách (như hệ cũ); API chỉ trả số đếm và một khách mẫu.
 */
import {
  BO_LOC_ZNS_MAC_DINH,
  ENUM_NGHIEP_VU,
  du_lieu_chien_dich,
  kiem_chien_dich,
  kiem_ngan_sach_duyet,
  kiem_thao_tac_chien_dich,
  loc_nguoi_nhan_zns,
  noi_dung_oa_zns,
  so_dien_thoai_zns,
  tong_ket_chien_dich,
  ma_theo_doi_zns,
  type BoLocZns,
  type HanhDongChienDich,
  type LichZns,
  type TrangThaiChienDich,
} from '@dnl/domain';
import { Inject, Injectable } from '@nestjs/common';
import { and, eq, inArray, isNotNull, isNull, ne, sql } from 'drizzle-orm';
import { z } from 'zod';
import { AuditService, type RequestContext } from '../audit/audit.service.js';
import { can, type UserActor } from '../auth/actor.js';
import { khoaGhi, notFound, tenNguoiDung } from '../common/chung.js';
import { nextCode } from '../common/code-sequence.js';
import { moiNhatTruoc, truocCursor } from '../common/cursor-ma.js';
import { pageQuery, paginate } from '../common/cursor.js';
import { chiNhanVien } from '../common/du-lieu.js';
import { ProblemError } from '../common/problem.js';
import { guiThongBao } from '../common/thong-bao.js';
import { versionConflict } from '../common/version.js';
import { DB, type Db, type DbOrTx } from '../db/client.js';
import {
  roles,
  tinDi,
  users,
  znsChienDich,
  znsGui,
  znsMau,
  znsNguoiNhan,
} from '../db/schema/index.js';
import { docCauHinhGui } from '../tich-hop/gui-khach/cau-hinh.js';
import { HAN_ZALO_MS } from '../tich-hop/gui-khach/nhom-tin.js';
import { xepTinZns } from '../tich-hop/zalo/xep-tin-zalo.js';
import { ZALO_CTX, type ZaloCtx } from '../tich-hop/zalo/zalo-ctx.js';
import { napKhachZns, type KhachZnsDayDu } from '../tich-hop/zns/khach.js';
import { LOAI_GUI_THU } from '../tich-hop/zns/loai-tin.js';
import {
  dauThang,
  docCauHinhZns,
  docDaDung,
  docMau,
  ghepCuaMau,
  ghiTinZns,
  kiemTinZns,
  tinTuRow,
  type MauRow,
  type ZnsGuiRow,
} from '../tich-hop/zns/so-zns.js';
import { bienKhach } from '../tich-hop/zns/vong-chien-dich.js';
import { canMotTrong, XEM_CAI_DAT, XEM_CHIEN_DICH } from './quyen.js';

const BoLocBody = z.strictObject({
  trang_thai: z.array(z.enum(ENUM_NGHIEP_VU.TT_KH.ma as [string, ...string[]])).optional(),
  ke_toan: z.boolean().optional(),
  loai_kh: z.string().max(100).optional(),
  nv_id: z.uuid().optional(),
  co_mst: z.boolean().optional(),
  khong_nhan_ngay: z.number().int().min(0).max(3650).optional(),
  bo_no_qua_han: z.boolean().optional(),
  oa_mien_phi: z.boolean().optional(),
});

const truong = {
  ten: z.string().trim().max(150),
  template_id: z.string().trim().max(50),
  tham_so: z.record(z.string().max(60), z.string().max(200)),
  bo_loc: BoLocBody,
  noi_dung_oa: z.string().trim().max(1500),
  lich: z.enum(ENUM_NGHIEP_VU.LICH_ZNS.ma as [string, ...string[]]),
  hen_luc: z.iso.datetime({ offset: true }).nullable(),
  moi_ngay: z.number().int().min(0).max(100_000),
};

export const CampaignBody = z.strictObject({
  ten: truong.ten,
  template_id: truong.template_id,
  tham_so: truong.tham_so.default({}),
  bo_loc: truong.bo_loc.default({ ...BO_LOC_ZNS_MAC_DINH } as z.infer<typeof BoLocBody>),
  noi_dung_oa: truong.noi_dung_oa.default(''),
  lich: truong.lich.default('ngay'),
  hen_luc: truong.hen_luc.default(null),
  moi_ngay: truong.moi_ngay.default(0),
});

export const CampaignPatch = z.strictObject({
  ten: truong.ten.optional(),
  template_id: truong.template_id.optional(),
  tham_so: truong.tham_so.optional(),
  bo_loc: truong.bo_loc.optional(),
  noi_dung_oa: truong.noi_dung_oa.optional(),
  lich: truong.lich.optional(),
  hen_luc: truong.hen_luc.optional(),
  moi_ngay: truong.moi_ngay.optional(),
});

export const CampaignPreviewBody = CampaignBody.partial({ ten: true });

export const CampaignQuery = z.strictObject({
  trang_thai: z.enum(ENUM_NGHIEP_VU.TT_ZNS_CD.ma as [string, ...string[]]).optional(),
  ...pageQuery,
});

export const CampaignMessageQuery = z.strictObject({
  trang_thai: z.enum(ENUM_NGHIEP_VU.TT_ZNS_GUI.ma as [string, ...string[]]).optional(),
  ...pageQuery,
});

export const CampaignRejectBody = z.strictObject({ ly_do: z.string().trim().max(300).default('') });
export const CampaignTestBody = z.strictObject({ sdt: z.string().trim().max(30).optional() });

type ChienDich = typeof znsChienDich.$inferSelect;

/** Giá trị giả để biết tham số nào trường CRM không điền được cho chiến dịch, không phụ thuộc khách mẫu. */
const BIEN_GIA = { TenKH: 'x', MaKH: 'x', MST: 'x', Ngay: 'x' };

@Injectable()
export class ChienDichService {
  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(ZALO_CTX) private readonly zalo: ZaloCtx | null,
    private readonly audit: AuditService,
  ) {}

  /** Danh sách người nhận và khách mẫu theo bộ lọc tại thời điểm `now`. */
  private async nguoiNhan(tx: DbOrTx, loc: BoLocZns, now: Date) {
    const khach = await napKhachZns(tx, { now });
    const r = loc_nguoi_nhan_zns(khach, loc, {
      now,
      zalo_bat: !!this.zalo,
      cua_so: (await docCauHinhGui(tx)).cua_so,
    });
    const dau = r.danh_sach.find((x) => x.sdt) ?? r.danh_sach[0];
    return { ...r, mau_khach: dau ? khach.find((k) => k.id === dau.khach_id) : undefined };
  }

  private async xemTruoc(tx: DbOrTx, input: z.infer<typeof CampaignPreviewBody>) {
    const now = new Date();
    const mau = await docMau(tx, input.template_id);
    const nn = await this.nguoiNhan(tx, input.bo_loc, now);
    const ghep = ghepCuaMau(mau);
    const { thieu } = du_lieu_chien_dich(ghep, input.tham_so, BIEN_GIA);
    const k: KhachZnsDayDu | undefined = nn.mau_khach;
    const data = du_lieu_chien_dich(ghep, input.tham_so, k ? bienKhach(k, now) : {}).du_lieu;
    const c = await docCauHinhZns(tx);
    const da = await docDaDung(tx, now);
    const donGia = mau ? Number(mau.donGia) : 0;
    const chiPhi = nn.thong_ke.zns * donGia;
    const con = Math.max(0, Math.min(c.chien_dich - da.chien_dich, c.ngan_sach - da.thang));
    return {
      mau,
      thieu,
      thong_ke: nn.thong_ke,
      don_gia: donGia,
      chi_phi: chiPhi,
      con_ngan_sach: con,
      du_ngan_sach: chiPhi <= con,
      xem_truoc: {
        khach: k?.ten ?? '',
        data,
        oa: noi_dung_oa_zns(input.noi_dung_oa, k?.ten ?? ''),
      },
    };
  }

  async preview(actor: UserActor, input: z.infer<typeof CampaignPreviewBody>) {
    chiNhanVien(actor);
    const { mau, ...r } = await this.xemTruoc(this.db, input);
    return { ...r, ten_mau: mau?.ten ?? null, tag: mau?.tag ?? null };
  }

  private async view(tx: DbOrTx, rows: ChienDich[]) {
    const ten = await tenNguoiDung(
      tx,
      rows.flatMap((r) => [r.createdBy, r.nguoiDuyet]),
    );
    const ids = rows.map((r) => r.id);
    const gui = ids.length
      ? await tx
          .select()
          .from(znsGui)
          .where(and(inArray(znsGui.chienDichId, ids), isNull(znsGui.deletedAt)))
      : [];
    const mau = rows.length ? await tx.select().from(znsMau).where(isNull(znsMau.deletedAt)) : [];
    const tenMau = new Map(mau.map((m) => [m.templateId, m.ten]));
    return rows.map((r) => ({
      id: r.id,
      code: r.code,
      version: r.version,
      ten: r.ten,
      template_id: r.templateId,
      ten_mau: tenMau.get(r.templateId) ?? null,
      tham_so: (r.thamSo ?? {}) as Record<string, string>,
      bo_loc: (r.boLoc ?? {}) as z.infer<typeof BoLocBody>,
      noi_dung_oa: r.noiDungOa ?? '',
      lich: r.lich,
      hen_luc: r.henLuc?.toISOString() ?? null,
      moi_ngay: r.moiNgay,
      trang_thai: r.trangThai,
      ly_do: r.lyDo,
      uoc_tinh: r.uocTinh,
      uoc_oa: r.uocOa,
      uoc_chi_phi: Number(r.uocChiPhi),
      nguoi_tao: r.createdBy,
      ten_nguoi_tao: ten(r.createdBy),
      nguoi_duyet: r.nguoiDuyet,
      ten_nguoi_duyet: ten(r.nguoiDuyet),
      ngay_duyet: r.ngayDuyet?.toISOString() ?? null,
      created_at: r.createdAt.toISOString(),
      tong_ket: tong_ket_chien_dich(gui.filter((g) => g.chienDichId === r.id).map(tinTuRow)),
    }));
  }

  async list(actor: UserActor, q: z.infer<typeof CampaignQuery>) {
    canMotTrong(actor, XEM_CHIEN_DICH);
    const rows = await this.db
      .select()
      .from(znsChienDich)
      .where(
        and(
          isNull(znsChienDich.deletedAt),
          q.trang_thai ? eq(znsChienDich.trangThai, q.trang_thai) : undefined,
          truocCursor(znsChienDich.code, q.cursor),
        ),
      )
      .orderBy(...moiNhatTruoc(znsChienDich.code))
      .limit(q.limit + 1);
    const trang = paginate(rows, q.limit);
    return { data: await this.view(this.db, trang.rows), next_cursor: trang.next_cursor };
  }

  private async mot(tx: DbOrTx, id: string, khoa = false): Promise<ChienDich> {
    const q = tx
      .select()
      .from(znsChienDich)
      .where(and(eq(znsChienDich.id, id), isNull(znsChienDich.deletedAt)));
    const [r] = khoa ? await q.for('update') : await q;
    if (!r) throw notFound();
    return r;
  }

  private async raMot(tx: DbOrTx, id: string) {
    return (await this.view(tx, [await this.mot(tx, id)]))[0]!;
  }

  async get(actor: UserActor, id: string) {
    canMotTrong(actor, XEM_CHIEN_DICH);
    return this.raMot(this.db, id);
  }

  /** Số liệu tính lại của chiến dịch đã lưu, cho cả người chỉ có quyền duyệt: chỉ số đếm và tiền. */
  async estimate(actor: UserActor, id: string) {
    canMotTrong(actor, XEM_CHIEN_DICH);
    const cd = await this.mot(this.db, id);
    const r = await this.xemTruoc(this.db, {
      template_id: cd.templateId,
      tham_so: (cd.thamSo ?? {}) as Record<string, string>,
      bo_loc: (cd.boLoc ?? {}) as z.infer<typeof BoLocBody>,
      noi_dung_oa: cd.noiDungOa ?? '',
      lich: cd.lich,
      hen_luc: cd.henLuc?.toISOString() ?? null,
      moi_ngay: cd.moiNgay,
    });
    return {
      thong_ke: r.thong_ke,
      don_gia: r.don_gia,
      chi_phi: r.chi_phi,
      con_ngan_sach: r.con_ngan_sach,
      du_ngan_sach: r.du_ngan_sach,
    };
  }

  /**
   * Nhật ký từng tin, mới nhất trước. **Không trả khách, số điện thoại, uid hay mã tin của Zalo**: người có
   * quyền chiến dịch không nhất thiết được xem khách đó.
   */
  async messages(actor: UserActor, id: string, q: z.infer<typeof CampaignMessageQuery>) {
    canMotTrong(actor, XEM_CHIEN_DICH);
    await this.mot(this.db, id);
    const rows = await this.db
      .select({
        id: znsGui.id,
        code: znsGui.code,
        luc: znsGui.luc,
        loaiTin: znsGui.loaiTin,
        quaOa: znsGui.quaOa,
        trangThai: znsGui.trangThai,
        maLoi: znsGui.maLoi,
        ghiChu: znsGui.ghiChu,
        chiPhi: znsGui.chiPhi,
      })
      .from(znsGui)
      .where(
        and(
          eq(znsGui.chienDichId, id),
          isNull(znsGui.deletedAt),
          q.trang_thai ? eq(znsGui.trangThai, q.trang_thai) : undefined,
          truocCursor(znsGui.code, q.cursor),
        ),
      )
      .orderBy(...moiNhatTruoc(znsGui.code))
      .limit(q.limit + 1);
    const trang = paginate(rows, q.limit);
    return {
      data: trang.rows.map((r) => ({
        id: r.id,
        luc: r.luc.toISOString(),
        kenh: r.loaiTin === 'thu' ? 'thu' : r.quaOa ? 'oa' : 'zns',
        trang_thai: r.trangThai,
        ma_loi: r.maLoi,
        ghi_chu: r.ghiChu,
        chi_phi: Number(r.chiPhi),
      })),
      next_cursor: trang.next_cursor,
    };
  }

  private kiem(actor: UserActor, hanh_dong: HanhDongChienDich, cd: ChienDich | null) {
    return kiem_thao_tac_chien_dich({
      hanh_dong,
      trang_thai: (cd?.trangThai ?? 'nhap') as TrangThaiChienDich,
      co_quyen: (m) => can(actor, m),
      la_nguoi_tao: cd?.createdBy === actor.id,
      la_admin: actor.roleCode === 'AD',
    });
  }

  private ghiNhatKy(
    tx: DbOrTx,
    actor: UserActor,
    action: string,
    cd: ChienDich,
    after: Record<string, unknown>,
    ctx: RequestContext,
  ) {
    return this.audit.record(
      {
        actor,
        action,
        entity: 'crm.zns_chien_dich',
        entityId: cd.id,
        before: { trang_thai: cd.trangThai },
        after: { code: cd.code, ...after },
        ctx,
      },
      tx,
    );
  }

  /** Kiểm biểu mẫu và ước tính (`zns_cdSave_`); trả các cột để ghi. */
  private async cot(tx: DbOrTx, input: z.infer<typeof CampaignBody>) {
    const pv = await this.xemTruoc(tx, input);
    kiem_chien_dich({
      ten: input.ten,
      mau_da_duyet: pv.mau ? pv.mau.daDuyet : null,
      lich: input.lich as LichZns,
      moi_ngay: input.moi_ngay,
      oa_mien_phi: !!input.bo_loc.oa_mien_phi,
      noi_dung_oa: input.noi_dung_oa,
      thieu: pv.thieu,
    });
    if (input.lich === 'hen' && !input.hen_luc) {
      throw new ProblemError(400, 'validation', 'Nhập giờ hẹn gửi.');
    }
    return {
      ten: input.ten,
      templateId: input.template_id,
      thamSo: input.tham_so,
      boLoc: input.bo_loc,
      noiDungOa: input.noi_dung_oa || null,
      lich: input.lich,
      henLuc: input.lich !== 'ngay' && input.hen_luc ? new Date(input.hen_luc) : null,
      moiNgay: input.moi_ngay,
      uocTinh: pv.thong_ke.zns,
      uocOa: pv.thong_ke.oa,
      uocChiPhi: String(pv.chi_phi),
    };
  }

  async create(
    tx: DbOrTx,
    actor: UserActor,
    input: z.infer<typeof CampaignBody>,
    ctx: RequestContext,
  ) {
    chiNhanVien(actor);
    const cot = await this.cot(tx, input);
    const [r] = await tx
      .insert(znsChienDich)
      .values({
        ...cot,
        code: await nextCode(tx, 'crm.zns_chien_dich'),
        trangThai: 'nhap',
        createdBy: actor.id,
        updatedBy: actor.id,
      })
      .returning();
    await this.ghiNhatKy(tx, actor, 'zns.chien_dich.tao', r!, { ten: r!.ten }, ctx);
    return this.raMot(tx, r!.id);
  }

  async update(
    actor: UserActor,
    id: string,
    version: number,
    patch: z.infer<typeof CampaignPatch>,
    ctx: RequestContext,
  ) {
    chiNhanVien(actor);
    return this.db.transaction(async (tx) => {
      const cd = await this.mot(tx, id, true);
      this.kiem(actor, 'sua', cd);
      // Người sửa nội dung thành tác giả: nếu không chặn thì sửa bản nháp của người khác rồi tự duyệt được.
      if (cd.createdBy !== actor.id && !(actor.roleCode === 'AD')) {
        throw new ProblemError(
          403,
          'chi_nguoi_tao_sua',
          'Chỉ người tạo hoặc Admin sửa được chiến dịch.',
        );
      }
      if (cd.version !== version) throw versionConflict();
      const cu = (await this.view(tx, [cd]))[0]!;
      const gop = {
        ten: cu.ten,
        template_id: cu.template_id,
        tham_so: cu.tham_so,
        bo_loc: cu.bo_loc,
        noi_dung_oa: cu.noi_dung_oa,
        lich: cu.lich,
        hen_luc: cu.hen_luc,
        moi_ngay: cu.moi_ngay,
        ...Object.fromEntries(Object.entries(patch).filter(([, v]) => v !== undefined)),
      } as z.infer<typeof CampaignBody>;
      await tx
        .update(znsChienDich)
        .set({
          ...(await this.cot(tx, gop)),
          trangThai: 'nhap',
          version: cd.version + 1,
          updatedAt: new Date(),
          updatedBy: actor.id,
        })
        .where(eq(znsChienDich.id, id));
      await this.ghiNhatKy(tx, actor, 'zns.chien_dich.sua', cd, { ...patch }, ctx);
      return this.raMot(tx, id);
    });
  }

  async remove(actor: UserActor, id: string, ctx: RequestContext): Promise<void> {
    chiNhanVien(actor);
    await this.db.transaction(async (tx) => {
      const cd = await this.mot(tx, id, true);
      this.kiem(actor, 'xoa', cd);
      await tx
        .update(znsChienDich)
        .set({ deletedAt: new Date(), updatedBy: actor.id })
        .where(eq(znsChienDich.id, id));
      await this.ghiNhatKy(tx, actor, 'zns.chien_dich.xoa', cd, {}, ctx);
    });
  }

  /** Người duyệt: Admin và Quản lý (thông báo trong app). */
  private async nguoiDuyet(tx: DbOrTx) {
    const rows = await tx
      .select({ id: users.id })
      .from(users)
      .innerJoin(roles, eq(roles.id, users.roleId))
      .where(and(inArray(roles.code, ['AD', 'QL']), isNull(users.deletedAt)));
    return rows.map((r) => r.id);
  }

  async action(
    actor: UserActor,
    id: string,
    hanhDong: 'gui_duyet' | 'duyet' | 'tu_choi' | 'dung' | 'tiep_tuc',
    version: number | null,
    lyDo: string,
    ctx: RequestContext,
  ) {
    chiNhanVien(actor);
    return this.db.transaction(async (tx) => {
      // Khóa ngân sách trước khóa dòng, cùng thứ tự với vòng gửi.
      await khoaGhi(tx, 'zns.ngan_sach');
      const cd = await this.mot(tx, id, true);
      const sang = this.kiem(actor, hanhDong, cd)!;
      if (version !== null && cd.version !== version) throw versionConflict();
      const set: Partial<typeof znsChienDich.$inferInsert> = { trangThai: sang };
      if (hanhDong === 'gui_duyet') set.lyDo = null;
      if (hanhDong === 'tu_choi') {
        set.nguoiDuyet = actor.id;
        set.ngayDuyet = new Date();
        set.lyDo = lyDo || null;
      }
      if (hanhDong === 'duyet')
        Object.assign(set, await this.chot(tx, cd), { nguoiDuyet: actor.id });
      if (hanhDong === 'dung') await this.huyTinCho(tx, cd.id);
      if (hanhDong === 'tiep_tuc') set.lyDo = null;
      await tx
        .update(znsChienDich)
        .set({ ...set, version: cd.version + 1, updatedAt: new Date(), updatedBy: actor.id })
        .where(eq(znsChienDich.id, id));
      await this.ghiNhatKy(tx, actor, `zns.chien_dich.${hanhDong}`, cd, { trang_thai: sang }, ctx);
      if (hanhDong === 'gui_duyet') {
        await guiThongBao(tx, {
          den: await this.nguoiDuyet(tx),
          nguoiGui: actor.id,
          loai: 'dx',
          tieuDe: `Duyệt chiến dịch ZNS: ${cd.ten}`,
          noiDung: `${cd.uocTinh} tin · ước tính ${Number(cd.uocChiPhi).toLocaleString('vi-VN')} đ`,
          link: 'zns',
        });
      }
      if (hanhDong === 'duyet' || hanhDong === 'tu_choi') {
        await guiThongBao(tx, {
          den: [cd.createdBy],
          nguoiGui: actor.id,
          loai: 'dx',
          tieuDe: `${hanhDong === 'duyet' ? 'Đã duyệt' : 'Từ chối'} chiến dịch ZNS: ${cd.ten}`,
          noiDung: hanhDong === 'tu_choi' ? lyDo : null,
          link: 'zns',
        });
      }
      return this.raMot(tx, id);
    });
  }

  /** Lúc duyệt: tính lại người nhận, kiểm ngân sách và **chốt danh sách**. */
  private async chot(tx: DbOrTx, cd: ChienDich) {
    const now = new Date();
    const mau: MauRow | null = await docMau(tx, cd.templateId);
    if (!mau?.daDuyet) {
      throw new ProblemError(409, 'mau_chua_duyet', 'Mẫu chưa được Zalo duyệt.');
    }
    const nn = await this.nguoiNhan(tx, cd.boLoc as BoLocZns, now);
    if (!nn.danh_sach.length) {
      throw new ProblemError(409, 'khong_co_nguoi_nhan', 'Bộ lọc không còn người nhận nào.');
    }
    const { chi_phi } = kiem_ngan_sach_duyet({
      so_tin_zns: nn.thong_ke.zns,
      don_gia: Number(mau.donGia),
      da_dung: await docDaDung(tx, now),
      cau_hinh: await docCauHinhZns(tx),
    });
    await tx.delete(znsNguoiNhan).where(eq(znsNguoiNhan.chienDichId, cd.id));
    await tx.insert(znsNguoiNhan).values(
      nn.danh_sach.map((x, i) => ({
        chienDichId: cd.id,
        stt: i + 1,
        khachHangId: x.khach_id,
        sdt: x.sdt,
        uid: x.uid,
      })),
    );
    return {
      ngayDuyet: now,
      lyDo: null,
      uocTinh: nn.thong_ke.zns,
      uocOa: nn.thong_ke.oa,
      uocChiPhi: String(chi_phi),
    };
  }

  /** Dừng: tin đã xếp chưa gửi bị hủy và ra khỏi sổ, để tiếp tục thì xếp lại. */
  private async huyTinCho(tx: DbOrTx, chienDichId: string): Promise<void> {
    const huy = await tx
      .update(tinDi)
      .set({ trangThai: 'bo_qua', ketQuaMa: 'chien_dich_dung', khoaTrung: null })
      .where(
        and(
          eq(tinDi.trangThai, 'cho'),
          inArray(
            tinDi.id,
            tx
              .select({ id: znsGui.tinDiId })
              .from(znsGui)
              .where(
                and(
                  eq(znsGui.chienDichId, chienDichId),
                  isNotNull(znsGui.tinDiId),
                  isNotNull(znsGui.khachHangId),
                ),
              ),
          ),
        ),
      )
      .returning({ id: tinDi.id });
    if (!huy.length) return;
    await tx
      .update(znsGui)
      .set({ deletedAt: new Date(), tinDiId: null })
      .where(
        inArray(
          znsGui.tinDiId,
          huy.map((x) => x.id),
        ),
      );
  }

  /** Gửi thử tới một số điện thoại: tính tiền và ngân sách chiến dịch như tin thật, không gắn khách. */
  async test(
    tx: DbOrTx,
    actor: UserActor,
    id: string,
    input: z.infer<typeof CampaignTestBody>,
    ctx: RequestContext,
  ) {
    chiNhanVien(actor);
    const z = this.zalo;
    if (!z) throw new ProblemError(409, 'zalo_chua_bat', 'Kênh Zalo đang tắt.');
    if (!(await z.tokens.trangThai()).da_ket_noi) {
      throw new ProblemError(409, 'zalo_chua_ket_noi', 'Chưa kết nối Zalo OA.');
    }
    await khoaGhi(tx, 'zns.ngan_sach');
    const cd = await this.mot(tx, id, true);
    this.kiem(actor, 'gui_thu', cd);
    const [u] = await tx.select({ sdt: users.sdt }).from(users).where(eq(users.id, actor.id));
    const sdt = so_dien_thoai_zns(input.sdt || u?.sdt);
    if (!sdt) {
      throw new ProblemError(400, 'validation', 'Nhập số điện thoại (Zalo) của bạn để gửi thử.');
    }
    const now = new Date();
    const v = await kiemTinZns(tx, {
      nguon: 'chien_dich',
      khachId: null,
      templateId: cd.templateId,
      now,
    });
    if (!v.duoc) throw new ProblemError(409, 'zns_bi_chan', v.thong_bao);
    const nn = await this.nguoiNhan(tx, cd.boLoc as BoLocZns, now);
    const data = du_lieu_chien_dich(
      ghepCuaMau(await docMau(tx, cd.templateId)),
      cd.thamSo as Record<string, string>,
      nn.mau_khach ? bienKhach(nn.mau_khach, now) : {},
    ).du_lieu;
    const tin = await xepTinZns(tx, {
      loai: LOAI_GUI_THU,
      den: sdt,
      noiDung: { template_id: cd.templateId, data, tracking_id: ma_theo_doi_zns(cd.code, now) },
      hetHanLuc: new Date(now.getTime() + HAN_ZALO_MS),
      createdBy: actor.id,
    });
    await ghiTinZns(tx, {
      luc: now,
      nguon: 'chien_dich',
      loaiTin: 'thu',
      chienDichId: cd.id,
      sdt,
      templateId: cd.templateId,
      chiPhi: String(v.gia),
      trangThai: 'dang_cho',
      tinDiId: tin!.id,
      createdBy: actor.id,
    });
    await this.ghiNhatKy(tx, actor, 'zns.chien_dich.gui_thu', cd, { chi_phi: v.gia }, ctx);
    return { chi_phi: v.gia };
  }

  /** `zns_cdList_` phần hiệu quả: phản hồi Zalo 7 ngày, đơn hàng 30 ngày sau tin thành công đầu tiên. */
  private async hieuQua(chienDichId: string) {
    const res = await this.db.execute<{ phan_hoi: number; don_hang: number }>(sql`
      with n as (
        select khach_hang_id as kid, min(luc) as luc from crm.zns_gui
        where chien_dich_id = ${chienDichId} and khach_hang_id is not null
          and trang_thai = 'thanh_cong' and deleted_at is null
        group by khach_hang_id
      )
      select
        count(*) filter (where exists (
          select 1 from crm.trao_doi t where t.khach_hang_id = n.kid and t.ben_gui = 'khach'
            and t.kenh = 'zalo' and t.luc > n.luc and t.luc <= n.luc + interval '7 days'
        ))::int as phan_hoi,
        count(*) filter (where exists (
          select 1 from sales.don_hang d where d.khach_hang_id = n.kid and d.deleted_at is null
            and d.trang_thai is distinct from 'huy'
            and d.ngay_dang_ky >= (n.luc at time zone 'Asia/Ho_Chi_Minh')::date
            and d.ngay_dang_ky <= (n.luc at time zone 'Asia/Ho_Chi_Minh')::date + 30
        ))::int as don_hang
      from n`);
    return res.rows[0]!;
  }

  async report(actor: UserActor) {
    canMotTrong(actor, XEM_CAI_DAT);
    const now = new Date();
    const rows = await this.db
      .select()
      .from(znsChienDich)
      .where(and(isNull(znsChienDich.deletedAt), ne(znsChienDich.trangThai, 'nhap')))
      .orderBy(...moiNhatTruoc(znsChienDich.code))
      .limit(50);
    const chien_dich = [];
    for (const cd of await this.view(this.db, rows)) {
      const h = await this.hieuQua(cd.id);
      chien_dich.push({
        id: cd.id,
        code: cd.code,
        ten: cd.ten,
        trang_thai: cd.trang_thai,
        tong_ket: cd.tong_ket,
        ...h,
        chi_phi_don: h.don_hang ? Math.round(cd.tong_ket.chi_phi / h.don_hang) : null,
      });
    }
    const auto: ZnsGuiRow[] = await this.db
      .select()
      .from(znsGui)
      .where(
        and(
          isNull(znsGui.deletedAt),
          eq(znsGui.nguon, 'tu_dong'),
          sql`${znsGui.luc} >= ${dauThang(now)}`,
        ),
      );
    const da = await docDaDung(this.db, now);
    const c = await docCauHinhZns(this.db);
    return {
      ngan_sach: c.ngan_sach,
      da_dung: da,
      tu_dong: {
        gui: auto.filter((g) => g.trangThai !== 'chan').length,
        thanh_cong: auto.filter((g) => g.trangThai === 'thanh_cong').length,
        chi_phi: da.tu_dong,
      },
      chien_dich,
    };
  }
}
