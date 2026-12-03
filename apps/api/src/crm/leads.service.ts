/** Cơ hội, viết lại `Leads.js:ch_list_`, `ch_get_`, `ch_save_`, `ch_stage_`, `ch_activity_`, `ch_convert_`. */
import {
  chi_thuoc_mang,
  chuyen_giai_doan,
  co_hoi_khi_gan,
  cong_ngay,
  DO_DAI_NOI_DUNG_HOAT_DONG,
  ENUM_NGHIEP_VU,
  giai_doan_khi_tao,
  giai_doan_sau_hoat_dong,
  khoa_sdt,
  loai_khach_khi_chuyen,
  LOAI_HOAT_DONG_NHAP_TAY,
  NHAT_KY_LIEN_HE_DAU_TIEN,
  ngay_viet_nam,
  nguon_mac_dinh,
  phu_trach_khi_chuyen,
  ten_co_hoi_mac_dinh,
  type GiaiDoan,
  type LoaiHoatDongNhapTay,
} from '@dnl/domain';
import { Inject, Injectable } from '@nestjs/common';
import { and, desc, eq, isNull, ne, sql } from 'drizzle-orm';
import { z } from 'zod';
import { AuditService, type RequestContext } from '../audit/audit.service.js';
import type { UserActor } from '../auth/actor.js';
import { nextCode } from '../common/code-sequence.js';
import { versionConflict } from '../common/version.js';
import { DB, type Db, type DbOrTx } from '../db/client.js';
import {
  baoGia,
  coHoi,
  coHoiHoatDong,
  donHang,
  duAn,
  khachHang,
  lienHe,
} from '../db/schema/index.js';
import { ScopeService } from '../scope/scope.service.js';
import {
  danhMucDichVu,
  daGui,
  invalid,
  iso,
  khachTrongPhamVi,
  khoaGhi,
  kiemGiaoViec,
  layNhanVien,
  maEnum,
  ngay,
  notFound,
  outOfScope,
  so,
  tenNguoiDung,
  text,
  tienVnd,
  timNhanVien,
  uuidRef,
} from '../common/chung.js';
import { chuanLienLac, ContactsService, toContact } from './contacts.service.js';
import { CustomersService } from './customers.service.js';
import { leadViews } from './lead-view.js';
import { apDungSuKien } from './su-kien-co-hoi.js';

const E = ENUM_NGHIEP_VU;
const GD = E.GD_CH.ma as readonly GiaiDoan[];

const fields = {
  ten_ch: text(300),
  lien_he_id: uuidRef,
  khach_hang_id: uuidRef,
  ten_dn_moi: text(300),
  dich_vu: z.array(z.string().trim().min(1).max(40)).max(30).optional(),
  gia_tri_du_kien: tienVnd,
  nguon_khach: maEnum(E.NGUON_KH.ma),
  nguoi_phu_trach: uuidRef,
  ngay_du_kien_chot: ngay,
  ngay_hen_tiep: ngay,
  ghi_chu: text(2000),
};

export const LeadPatchBody = z.strictObject(fields);
export const LeadCreateBody = z.strictObject({
  ...fields,
  giai_doan: z.enum(GD as [GiaiDoan, ...GiaiDoan[]]).optional(),
  /** Người liên hệ nhập trực tiếp: tìm theo SĐT, chưa có thì tạo. */
  lien_he: z
    .strictObject({ ho_ten: text(200), sdt: text(100), email: text(300), chuc_danh: text(100) })
    .optional(),
});
export const MoveStageBody = z.strictObject({
  giai_doan: z.enum(GD as [GiaiDoan, ...GiaiDoan[]]),
  ly_do: text(1000),
  ghi_chu: text(1000),
});
export const ActivityBody = z.strictObject({
  loai: z.enum(LOAI_HOAT_DONG_NHAP_TAY),
  noi_dung: z.string().trim().min(1).max(10_000),
  ngay_hen_tiep: ngay,
});
export const LinkBody = z.strictObject({
  don_hang_id: z.uuid().optional(),
  du_an_id: z.uuid().optional(),
});
export const ConvertBody = z.strictObject({
  ten_dn: text(300),
  mst: text(40),
  loai_kh: z.enum(['doanh_nghiep', 'ho_kinh_doanh', 'ca_nhan']).optional(),
  dia_chi: text(500),
});

export const LeadQuery = z.object({
  q: z.string().trim().max(100).optional(),
  nguoi_phu_trach: z.uuid().optional(),
  ngt_code: z.string().max(40).optional(),
  cua_toi: z.enum(['true', 'false']).optional(),
  /** Chỉ hiện cơ hội đã Thắng/Thua trong N ngày; -1 là tất cả. */
  dong_trong_ngay: z.coerce.number().int().min(-1).max(3650).default(30),
  /** Chỉ lấy một giai đoạn; `tong` vẫn tính trên mọi giai đoạn. */
  giai_doan: z.enum(GD as [GiaiDoan, ...GiaiDoan[]]).optional(),
  /** Có `limit` thì phân trang; không có thì trả cả bảng như trước (web, mobile hiện tại). */
  limit: z.coerce.number().int().min(1).max(200).optional(),
  cursor: z.string().max(100).optional(),
});

/** Cursor mờ = vị trí (offset) trong danh sách đã sắp xếp. */
function giaiMaCursor(cursor: string | undefined): number {
  if (!cursor) return 0;
  const s = Buffer.from(cursor, 'base64url').toString('utf8');
  if (!/^\d{1,9}$/.test(s)) throw invalid('Dữ liệu không hợp lệ: cursor.');
  return Number(s);
}

type CoHoi = typeof coHoi.$inferSelect;
type Insert = typeof coHoi.$inferInsert;

const COT = {
  ten_ch: 'tenCh',
  lien_he_id: 'lienHeId',
  khach_hang_id: 'khachHangId',
  ten_dn_moi: 'tenDnMoi',
  dich_vu: 'dichVu',
  gia_tri_du_kien: 'giaTriDuKien',
  nguon_khach: 'nguonKhach',
  nguoi_phu_trach: 'nguoiPhuTrach',
  ngay_du_kien_chot: 'ngayDuKienChot',
  ngay_hen_tiep: 'ngayHenTiep',
  ghi_chu: 'ghiChu',
} as const satisfies Record<keyof typeof fields, keyof Insert>;

function toColumns(input: Partial<z.infer<typeof LeadPatchBody>>): Partial<Insert> {
  return Object.fromEntries(
    Object.entries(daGui(input)).map(([k, v]) => [
      COT[k as keyof typeof COT],
      k === 'gia_tri_du_kien' && typeof v === 'number' ? String(v) : v,
    ]),
  );
}

const GIAO_NGOAI_NHOM = 'Chỉ giao cơ hội cho nhân viên trong nhóm của bạn.';

@Injectable()
export class LeadsService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly scope: ScopeService,
    private readonly audit: AuditService,
    private readonly contacts: ContactsService,
    private readonly customers: CustomersService,
  ) {}

  /** Kanban (`ch_list_`). */
  async list(actor: UserActor, query: z.infer<typeof LeadQuery>) {
    const days = query.dong_trong_ngay;
    const mocDong = days >= 0 ? cong_ngay(ngay_viet_nam(), -days) : null;
    let rows = await leadViews(
      this.db,
      and(
        this.scope.leadCondition(actor),
        mocDong
          ? sql`(${coHoi.giaiDoan} is null or ${coHoi.giaiDoan} not in ('thang', 'thua')
              or coalesce(${coHoi.ngayChot}, (${coHoi.createdAt} at time zone 'Asia/Ho_Chi_Minh')::date) >= ${mocDong}::date)`
          : undefined,
        query.nguoi_phu_trach ? eq(coHoi.nguoiPhuTrach, query.nguoi_phu_trach) : undefined,
        query.ngt_code ? eq(coHoi.ngtCode, query.ngt_code) : undefined,
        query.cua_toi === 'true' ? eq(coHoi.nguoiPhuTrach, actor.id) : undefined,
      )!,
    );
    const q = query.q?.toLowerCase();
    if (q) {
      const sdt = khoa_sdt(query.q);
      rows = rows.filter(
        (r) =>
          (sdt && khoa_sdt(r.sdt_lien_he).includes(sdt)) ||
          [
            r.code,
            r.ten_ch,
            r.ten_lien_he,
            r.sdt_lien_he,
            r.ten_dn,
            r.ten_dich_vu.join(', '),
            r.ghi_chu,
          ]
            .join(' ')
            .toLowerCase()
            .includes(q),
      );
    }
    const tong = Object.fromEntries(GD.map((g) => [g, { so: 0, gia_tri: 0 }])) as Record<
      GiaiDoan,
      { so: number; gia_tri: number }
    >;
    for (const r of rows) {
      const t = tong[r.giai_doan as GiaiDoan];
      if (!t) continue;
      t.so++;
      t.gia_tri += r.gia_tri_du_kien ?? 0;
    }
    const loc = query.giai_doan ? rows.filter((r) => r.giai_doan === query.giai_doan) : rows;
    const batDau = giaiMaCursor(query.cursor);
    const trang = query.limit === undefined ? loc : loc.slice(batDau, batDau + query.limit);
    const tiep = batDau + (query.limit ?? 0);
    return {
      rows: trang,
      tong,
      giai_doan: [...GD],
      total: loc.length,
      next_cursor:
        query.limit !== undefined && tiep < loc.length
          ? Buffer.from(String(tiep)).toString('base64url')
          : null,
    };
  }

  /** Cơ hội trong phạm vi (`ch_get0_`); `lock` để sửa. */
  private async find(actor: UserActor, id: string, tx: DbOrTx, lock = false): Promise<CoHoi> {
    const query = tx
      .select()
      .from(coHoi)
      .where(and(eq(coHoi.id, id), isNull(coHoi.deletedAt), this.scope.leadCondition(actor)));
    const [row] = await (lock ? query.for('update') : query);
    if (!row) throw notFound('Không tìm thấy cơ hội hoặc không có quyền.');
    return row;
  }

  private async view(tx: DbOrTx, id: string) {
    const [v] = await leadViews(tx, eq(coHoi.id, id));
    return v!;
  }

  /** `ch_get_`. */
  async get(actor: UserActor, id: string, tx: DbOrTx = this.db) {
    const c = await this.find(actor, id, tx);
    const [lh] = c.lienHeId
      ? await tx
          .select()
          .from(lienHe)
          .where(and(eq(lienHe.id, c.lienHeId), isNull(lienHe.deletedAt)))
      : [];
    const hoatDong = await tx
      .select()
      .from(coHoiHoatDong)
      .where(and(eq(coHoiHoatDong.coHoiId, id), isNull(coHoiHoatDong.deletedAt)))
      .orderBy(desc(coHoiHoatDong.thoiGian), desc(coHoiHoatDong.code));
    const bg = await tx
      .select()
      .from(baoGia)
      .where(and(eq(baoGia.coHoiId, id), isNull(baoGia.deletedAt)))
      .orderBy(desc(baoGia.code));
    const dn = lh
      ? await tx
          .select()
          .from(khachHang)
          .where(and(eq(khachHang.lienHeId, lh.id), isNull(khachHang.deletedAt)))
          .orderBy(khachHang.code)
      : [];
    const ten = await tenNguoiDung(tx, [
      ...hoatDong.map((h) => h.nguoiThucHien),
      lh?.nguoiPhuTrach ?? null,
    ]);
    return {
      co_hoi: await this.view(tx, id),
      lien_he: lh ? toContact(lh, ten) : null,
      hoat_dong: hoatDong.map((h) => ({
        id: h.id,
        code: h.code,
        thoi_gian: iso(h.thoiGian),
        nguoi_thuc_hien: h.nguoiThucHien,
        ten_nguoi_thuc_hien: ten(h.nguoiThucHien),
        loai: h.loai,
        noi_dung: h.noiDung,
        ngay_hen_tiep: h.ngayHenTiep,
      })),
      bao_gia: bg.map((b) => ({
        id: b.id,
        code: b.code,
        trang_thai: b.trangThai,
        tong_tien: so(b.tongTien),
        ngay_lap: b.ngayLap,
        hieu_luc_den: b.hieuLucDen,
      })),
      doanh_nghiep_cua_lien_he: dn.map((k) => ({
        id: k.id,
        code: k.code,
        ten_dn: k.tenDn,
        mst: k.mst,
        trang_thai: k.trangThai,
      })),
      co_hoi_khac: lh
        ? await leadViews(
            tx,
            and(eq(coHoi.lienHeId, lh.id), ne(coHoi.id, id), this.scope.leadCondition(actor))!,
            'moi_nhat',
          )
        : [],
    };
  }

  private async ghiHoatDong(
    tx: DbOrTx,
    actor: UserActor,
    coHoiId: string,
    loai: string,
    noiDung: string,
    ngayHenTiep: string | null = null,
  ) {
    const [row] = await tx
      .insert(coHoiHoatDong)
      .values({
        code: await nextCode(tx, 'crm.co_hoi_hoat_dong'),
        coHoiId,
        thoiGian: new Date(),
        nguoiThucHien: actor.id,
        loai,
        noiDung,
        ngayHenTiep,
        createdBy: actor.id,
        updatedBy: actor.id,
      })
      .returning();
    return row!;
  }

  /** Cập nhật cơ hội đã khóa, tăng version và ghi nhật ký. */
  private async ghi(
    tx: DbOrTx,
    actor: UserActor,
    cur: CoHoi,
    patch: Partial<Insert>,
    action: string,
    ctx: RequestContext,
  ): Promise<void> {
    const [row] = await tx
      .update(coHoi)
      .set({ ...patch, version: cur.version + 1, updatedAt: new Date(), updatedBy: actor.id })
      .where(eq(coHoi.id, cur.id))
      .returning();
    await this.audit.record(
      { actor, action, entity: 'crm.co_hoi', entityId: cur.id, before: cur, after: row, ctx },
      tx,
    );
  }

  /** Khách và liên hệ được gắn trực tiếp phải trong phạm vi của người gửi. */
  private async kiemThamChieu(
    tx: DbOrTx,
    actor: UserActor,
    khachHangId: string | null | undefined,
    lienHeId: string | null | undefined,
  ) {
    if (khachHangId) {
      // Không dùng `assertCustomer`: khách đã xóa mềm cũng phải bị từ chối.
      const [kh] = await tx
        .select({ id: khachHang.id })
        .from(khachHang)
        .where(and(eq(khachHang.id, khachHangId), khachTrongPhamVi(this.scope, actor)));
      if (!kh) throw outOfScope('Bạn không có quyền với khách hàng này.');
    }
    if (lienHeId) {
      const [row] = await tx
        .select({ id: lienHe.id })
        .from(lienHe)
        .where(
          and(
            eq(lienHe.id, lienHeId),
            isNull(lienHe.deletedAt),
            this.scope.contactCondition(actor),
          ),
        );
      if (!row) throw outOfScope('Bạn không có quyền với người liên hệ này.');
    }
  }

  private giaoViec(tx: DbOrTx, actor: UserActor, moi: string, hienTai: string | null) {
    return kiemGiaoViec(tx, this.scope, actor, moi, hienTai, GIAO_NGOAI_NHOM);
  }

  /** Phần tạo của `ch_save_`. */
  async create(
    tx: DbOrTx,
    actor: UserActor,
    input: z.infer<typeof LeadCreateBody>,
    ctx: RequestContext,
  ) {
    const { lien_he: nhapTay, giai_doan, ...rest } = input;
    await this.kiemThamChieu(tx, actor, rest.khach_hang_id, rest.lien_he_id);
    let lienHeId = rest.lien_he_id ?? null;

    if (nhapTay && (nhapTay.ho_ten || nhapTay.sdt)) {
      const nhap = chuanLienLac(nhapTay);
      if (nhap.sdt) await khoaGhi(tx, 'lien_he.sdt');
      const found = nhap.sdt ? await this.contacts.timTheoSdt(tx, nhap.sdt) : undefined;
      if (found) {
        lienHeId = found.id;
        const bo = {
          ...(nhap.email && !found.email ? { email: nhap.email } : {}),
          ...(nhap.chuc_danh && !found.chucDanh ? { chucDanh: nhap.chuc_danh } : {}),
        };
        if (Object.keys(bo).length) {
          const [sau] = await tx
            .update(lienHe)
            .set({ ...bo, version: found.version + 1, updatedAt: new Date(), updatedBy: actor.id })
            .where(eq(lienHe.id, found.id))
            .returning();
          await this.audit.record(
            {
              actor,
              action: 'lien_he.bo_sung',
              entity: 'crm.lien_he',
              entityId: found.id,
              before: found,
              after: sau,
              ctx,
            },
            tx,
          );
        }
      } else {
        const hoTen = nhap.ho_ten || nhap.sdt!;
        lienHeId = (await this.contacts.insert(tx, actor, { ...nhap, ho_ten: hoTen }, ctx)).id;
      }
    }

    const [lh] = lienHeId ? await tx.select().from(lienHe).where(eq(lienHe.id, lienHeId)) : [];
    const [kh] = rest.khach_hang_id
      ? await tx.select().from(khachHang).where(eq(khachHang.id, rest.khach_hang_id))
      : [];
    if (!lh && !kh) {
      throw invalid('Nhập người liên hệ (tên, số điện thoại) hoặc chọn doanh nghiệp đã có.');
    }
    if (!lienHeId && kh?.lienHeId) lienHeId = kh.lienHeId;

    const maDv = rest.dich_vu ?? [];
    const dv = await danhMucDichVu(tx, maDv);
    const nguoiPhuTrach = rest.nguoi_phu_trach ?? actor.id;
    await this.giaoViec(tx, actor, nguoiPhuTrach, null);
    const ngtCode = lh?.ngtCode || kh?.ngtCode || null;
    const giaTri = rest.gia_tri_du_kien ?? maDv.reduce((a, m) => a + (dv.get(m)?.don_gia ?? 0), 0);

    const [row] = await tx
      .insert(coHoi)
      .values({
        ...toColumns(rest),
        code: await nextCode(tx, 'crm.co_hoi'),
        lienHeId,
        tenCh:
          rest.ten_ch ??
          ten_co_hoi_mac_dinh(
            maDv.map((m) => dv.get(m)?.ten ?? m),
            kh?.tenDn || rest.ten_dn_moi || lh?.hoTen || '',
          ),
        giaTriDuKien: String(giaTri),
        ngtCode,
        nguonKhach: rest.nguon_khach ?? nguon_mac_dinh({ ngt_code: ngtCode, co_khach: !!kh }),
        nguoiPhuTrach,
        giaiDoan: giai_doan_khi_tao(giai_doan),
        createdBy: actor.id,
        updatedBy: actor.id,
      })
      .returning();
    await this.ghiHoatDong(
      tx,
      actor,
      row!.id,
      'ghi_chu',
      `Tạo cơ hội${rest.ghi_chu ? `: ${rest.ghi_chu}` : ''}`,
      rest.ngay_hen_tiep ?? null,
    );
    await this.audit.record(
      { actor, action: 'co_hoi.tao', entity: 'crm.co_hoi', entityId: row!.id, after: row, ctx },
      tx,
    );
    return this.view(tx, row!.id);
  }

  /** Phần sửa của `ch_save_`: không đổi giai đoạn. */
  async update(
    actor: UserActor,
    id: string,
    version: number,
    input: z.infer<typeof LeadPatchBody>,
    ctx: RequestContext,
  ) {
    return this.db.transaction(async (tx) => {
      const cur = await this.find(actor, id, tx, true);
      if (cur.version !== version) throw versionConflict();
      await this.kiemThamChieu(
        tx,
        actor,
        input.khach_hang_id === cur.khachHangId ? null : input.khach_hang_id,
        input.lien_he_id === cur.lienHeId ? null : input.lien_he_id,
      );
      const lienHeId = input.lien_he_id === undefined ? cur.lienHeId : input.lien_he_id;
      const khachHangId = input.khach_hang_id === undefined ? cur.khachHangId : input.khach_hang_id;
      if (!lienHeId && !khachHangId) {
        throw invalid('Cơ hội phải có người liên hệ hoặc doanh nghiệp.');
      }
      if (input.nguoi_phu_trach === null) throw invalid('Cơ hội phải có người phụ trách.');
      if (input.nguoi_phu_trach) {
        await this.giaoViec(tx, actor, input.nguoi_phu_trach, cur.nguoiPhuTrach);
      }
      await this.ghi(tx, actor, cur, toColumns(input), 'co_hoi.sua', ctx);
      return this.view(tx, id);
    });
  }

  /** `ch_stage_`. */
  async moveStage(
    tx: DbOrTx,
    actor: UserActor,
    id: string,
    input: z.infer<typeof MoveStageBody>,
    ctx: RequestContext,
  ) {
    const cur = await this.find(actor, id, tx, true);
    const kq = chuyen_giai_doan({
      hien_tai: cur.giaiDoan,
      moi: input.giai_doan,
      ly_do: input.ly_do,
      ghi_chu: input.ghi_chu,
      hom_nay: ngay_viet_nam(),
    });
    if (kq) {
      const t = kq.thay_doi;
      await this.ghi(
        tx,
        actor,
        cur,
        {
          giaiDoan: t.giai_doan,
          ngayChot: t.ngay_chot,
          ...(t.ly_do_thua !== undefined ? { lyDoThua: t.ly_do_thua } : {}),
          ...(t.ngay_hen_tiep !== undefined ? { ngayHenTiep: t.ngay_hen_tiep } : {}),
        },
        'co_hoi.doi_giai_doan',
        ctx,
      );
      await this.ghiHoatDong(tx, actor, id, 'doi_giai_doan', kq.nhat_ky);
    }
    return this.view(tx, id);
  }

  /** `ch_activity_`. */
  async addActivity(
    tx: DbOrTx,
    actor: UserActor,
    id: string,
    input: z.infer<typeof ActivityBody>,
    ctx: RequestContext,
  ) {
    const cur = await this.find(actor, id, tx, true);
    const loai: LoaiHoatDongNhapTay = input.loai;
    const hoatDong = await this.ghiHoatDong(
      tx,
      actor,
      id,
      loai,
      input.noi_dung.slice(0, DO_DAI_NOI_DUNG_HOAT_DONG),
      input.ngay_hen_tiep ?? null,
    );
    await this.audit.record(
      {
        actor,
        action: 'co_hoi_hoat_dong.tao',
        entity: 'crm.co_hoi_hoat_dong',
        entityId: hoatDong.id,
        after: hoatDong,
        ctx,
      },
      tx,
    );
    const moi = giai_doan_sau_hoat_dong(cur.giaiDoan, loai);
    const patch: Partial<Insert> = {
      ...(input.ngay_hen_tiep !== undefined ? { ngayHenTiep: input.ngay_hen_tiep } : {}),
      ...(moi ? { giaiDoan: moi } : {}),
    };
    if (moi) await this.ghiHoatDong(tx, actor, id, 'doi_giai_doan', NHAT_KY_LIEN_HE_DAU_TIEN);
    if (Object.keys(patch).length) {
      await this.ghi(tx, actor, cur, patch, 'co_hoi.hoat_dong', ctx);
    }
    return this.get(actor, id, tx);
  }

  /** `ch_link_`: gắn đơn hàng, dự án vào cơ hội (cơ hội thành Thắng). Hệ cũ không kiểm đích. */
  async link(
    tx: DbOrTx,
    actor: UserActor,
    id: string,
    input: z.infer<typeof LinkBody>,
    ctx: RequestContext,
  ) {
    if (!input.don_hang_id && !input.du_an_id) throw invalid('Không có gì để gắn.');
    const cur = await this.find(actor, id, tx, true);
    let maDon: string | null = null;
    let maDuAn: string | null = null;
    if (input.don_hang_id) {
      const [don] = await tx
        .select({ code: donHang.code })
        .from(donHang)
        .where(
          and(
            eq(donHang.id, input.don_hang_id),
            isNull(donHang.deletedAt),
            this.scope.khachCondition(actor, sql`sales.don_hang.khach_hang_id`),
          ),
        );
      if (!don) throw outOfScope('Bạn không có quyền với đơn hàng này.');
      maDon = don.code;
    }
    if (input.du_an_id) {
      const [da] = await tx
        .select({ code: duAn.code })
        .from(duAn)
        .where(
          and(
            eq(duAn.id, input.du_an_id),
            isNull(duAn.deletedAt),
            this.scope.projectCondition(actor),
          ),
        );
      if (!da) throw outOfScope('Bạn không có quyền với dự án này.');
      maDuAn = da.code;
    }
    await apDungSuKien(tx, this.audit, {
      cur,
      actor,
      ctx,
      them: {
        ...(input.don_hang_id ? { donHangId: input.don_hang_id } : {}),
        ...(input.du_an_id ? { duAnId: input.du_an_id } : {}),
      },
      suKien: co_hoi_khi_gan({
        giai_doan: cur.giaiDoan,
        ma_don: maDon,
        ma_du_an: maDuAn,
        hom_nay: ngay_viet_nam(),
      }),
    });
    return this.view(tx, id);
  }

  /** `ch_convert_`: tạo hồ sơ khách từ cơ hội. Giai đoạn không đổi. */
  async convert(
    tx: DbOrTx,
    actor: UserActor,
    id: string,
    input: z.infer<typeof ConvertBody>,
    ctx: RequestContext,
  ) {
    const cur = await this.find(actor, id, tx, true);
    if (cur.khachHangId) {
      const [kh] = await tx.select().from(khachHang).where(eq(khachHang.id, cur.khachHangId));
      return { khach_hang_id: kh!.id, code: kh!.code, ten_dn: kh!.tenDn, da_co: true };
    }
    const [lh] = cur.lienHeId
      ? await tx.select().from(lienHe).where(eq(lienHe.id, cur.lienHeId))
      : [];
    let ten = (input.ten_dn ?? cur.tenDnMoi ?? '').trim();
    const { loai_kh, loai_hinh } = loai_khach_khi_chuyen(input.loai_kh, !!ten);
    if (!ten) ten = lh?.hoTen || cur.tenCh || '';

    const maDv = cur.dichVu ?? [];
    const dv = await danhMucDichVu(tx, maDv);
    const tatCaPhapLy =
      maDv.length > 0 &&
      maDv.every((m) => chi_thuoc_mang('NhomDV', dv.get(m)?.nhom ?? null) === 'phap_ly');
    const chu =
      (cur.nguoiPhuTrach ? await timNhanVien(tx, cur.nguoiPhuTrach) : null) ??
      (await layNhanVien(tx, actor.id, 'Người tạo'));

    const kh = await this.customers.create(
      tx,
      actor,
      {
        ten_dn: ten,
        mst: input.mst ?? null,
        dia_chi: input.dia_chi ?? lh?.diaChi ?? null,
        nguoi_dai_dien: lh?.hoTen ?? null,
        loai_kh,
        loai_hinh,
        nguon_khach: cur.nguonKhach,
        trang_thai: 'dang_hop_tac',
        ghi_chu: `Tạo từ cơ hội ${cur.code}`,
        ...phu_trach_khi_chuyen(chu, tatCaPhapLy),
      },
      ctx,
      // SĐT, email chép nguyên từ liên hệ: dữ liệu cũ sai định dạng không chặn việc chuyển.
      {
        sdt: lh?.sdt ?? null,
        email: lh?.email ?? null,
        lienHeId: cur.lienHeId,
        ngtCode: cur.ngtCode,
      },
    );
    await this.ghi(
      tx,
      actor,
      cur,
      { khachHangId: kh.id, tenDnMoi: null },
      'co_hoi.chuyen_khach',
      ctx,
    );
    await this.ghiHoatDong(tx, actor, id, 'ghi_chu', `Tạo hồ sơ khách ${kh.code} – ${kh.tenDn}`);
    return { khach_hang_id: kh.id, code: kh.code, ten_dn: kh.tenDn, da_co: false };
  }
}
