/**
 * Người giới thiệu: `Sales.js:ngt_list_`, `ngt_get_`, `Api.js:api_save_`/`api_delete_` (NguoiGioiThieu),
 * `Leads.js:lk_ngtQuick_`, `lk_ngtFromLH_`, `lk_lhFromNGT_`. Quyền `HH_QL`; ô chọn và thêm nhanh mở cho nhân viên.
 */
import { ENUM_NGHIEP_VU, ngay_viet_nam, tim_ngt_theo_sdt } from '@dnl/domain';
import { Inject, Injectable } from '@nestjs/common';
import { and, asc, eq, isNotNull, isNull, sql } from 'drizzle-orm';
import { z } from 'zod';
import { AuditService, type RequestContext } from '../audit/audit.service.js';
import { can, type UserActor } from '../auth/actor.js';
import {
  invalid,
  khoaGhi,
  khoaSdtHopLe,
  khoaSdtSql,
  maEnum,
  ngay,
  notFound,
  tenNguoiDung,
  text,
} from '../common/chung.js';
import { nextCode } from '../common/code-sequence.js';
import { raApi, vaoCot } from '../common/cot.js';
import { chiNhanVien } from '../common/du-lieu.js';
import { ProblemError } from '../common/problem.js';
import { versionConflict } from '../common/version.js';
import { chuanLienLac } from '../crm/contacts.service.js';
import { DB, type Db, type DbOrTx } from '../db/client.js';
import { donHang, hoaHong, khachHang, lienHe, nguoiGioiThieu } from '../db/schema/index.js';
import { ScopeService } from '../scope/scope.service.js';
import { khoanHoaHong, so } from './du-lieu.js';

const E = ENUM_NGHIEP_VU;
/** Ai được thêm nhanh người giới thiệu từ ô chọn (`lk_ngtQuick_`). */
const QUYEN_THEM_NHANH = ['CO_HOI', 'DH_SUA', 'KH_SUA', 'HH_QL', 'HD_SUA'] as const;

const tyLe = z.number().min(0).max(100).multipleOf(0.01);
export const ReferrerBody = z.strictObject({
  ho_ten: text(200),
  sdt: text(100),
  email: text(300),
  quan_he: text(200),
  ty_le_hh: tyLe.nullable().optional(),
  ngan_hang: text(200),
  so_tk: text(40),
  chu_tk: text(200),
  ngay_tao: ngay,
  trang_thai: maEnum(E.TT_DT.ma),
  ghi_chu: text(2000),
  hhgt_kieu: maEnum(E.HHGT_KIEU.ma),
  hhgt_muc: z.number().min(0).max(999_999_999_999).multipleOf(0.01).nullable().optional(),
  /** Thêm vào danh bạ (`_themLH`); mặc định có khi tạo mới, không khi sửa. */
  them_lien_he: z.boolean().optional(),
});
export const ReferrerQuickBody = z.strictObject({
  /** Chọn người liên hệ sẵn có thay vì nhập tên, SĐT. */
  lien_he_id: z.uuid().optional(),
  ho_ten: z.string().trim().max(200).optional(),
  sdt: z.string().trim().max(100).optional(),
  email: z.string().trim().max(300).optional(),
  ty_le_hh: tyLe.optional(),
  ngan_hang: text(200),
  so_tk: text(40),
  chu_tk: text(200),
});
export const ReferrerQuery = z.object({
  q: z.string().trim().max(100).optional(),
  trang_thai: z.enum(E.TT_DT.ma as [string, ...string[]]).optional(),
  cho_duyet: z.enum(['true', 'false']).optional(),
  tu: z.iso.date().optional(),
  den: z.iso.date().optional(),
});
export const ReferrerDetailQuery = z.object({
  tu: z.iso.date().optional(),
  den: z.iso.date().optional(),
});

type Row = typeof nguoiGioiThieu.$inferSelect;
type LienHe = typeof lienHe.$inferSelect;

function view(r: Row) {
  const o = raApi(r, ['ty_le_hh', 'hhgt_muc']);
  delete o.zalo_uid;
  delete o.zalo_ten;
  delete o.zalo_tuong_tac_cuoi;
  return o as Record<string, unknown> & { id: string; version: number };
}

const trong = (d: string | null, tu?: string, den?: string) => {
  const x = (d ?? '').slice(0, 10);
  return (!tu || x >= tu) && (!den || x <= den);
};

@Injectable()
export class NguoiGioiThieuService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly scope: ScopeService,
    private readonly audit: AuditService,
  ) {}

  /** Ô chọn người giới thiệu (hệ cũ `meta.referrers`); tỷ lệ chỉ cho người xem được hoa hồng. */
  async options(actor: UserActor) {
    chiNhanVien(actor);
    const thayTyLe = can(actor, 'GIA_NHAP') || can(actor, 'HH_QL');
    const rows = await this.db
      .select()
      .from(nguoiGioiThieu)
      .where(isNull(nguoiGioiThieu.deletedAt))
      .orderBy(asc(nguoiGioiThieu.hoTen));
    return {
      rows: rows.map((n) => ({
        id: n.id,
        code: n.code,
        ho_ten: n.hoTen,
        sdt: n.sdt,
        trang_thai: n.trangThai,
        cho_duyet: n.choDuyet,
        ty_le_hh: thayTyLe && n.tyLeHh !== null ? Number(n.tyLeHh) : null,
      })),
    };
  }

  /** `ngt_list_`: số khách, đơn, doanh thu, hoa hồng tính, chưa chốt, đã chi, chờ chi. */
  async list(actor: UserActor, query: z.infer<typeof ReferrerQuery>) {
    chiNhanVien(actor);
    const { tu, den } = query;
    const q = query.q?.toLowerCase();
    const ds = await this.db
      .select()
      .from(nguoiGioiThieu)
      .where(
        and(
          isNull(nguoiGioiThieu.deletedAt),
          query.trang_thai ? eq(nguoiGioiThieu.trangThai, query.trang_thai) : undefined,
          query.cho_duyet === 'true' ? eq(nguoiGioiThieu.choDuyet, true) : undefined,
        ),
      )
      .orderBy(sql`length(${nguoiGioiThieu.code})`, asc(nguoiGioiThieu.code));
    const khach = await this.db
      .select({ ngt: khachHang.ngtCode, so: sql<number>`count(*)::int` })
      .from(khachHang)
      .where(and(isNull(khachHang.deletedAt), isNotNull(khachHang.ngtCode)))
      .groupBy(khachHang.ngtCode);
    const don = await this.db
      .select({ ngt: donHang.ngtCode, ngay: donHang.ngayDangKy, hang: donHang.tongTienHang })
      .from(donHang)
      .where(
        and(
          isNull(donHang.deletedAt),
          isNotNull(donHang.ngtCode),
          sql`${donHang.trangThai} is distinct from 'huy'`,
        ),
      );
    const bang = await this.db.select().from(hoaHong).where(isNull(hoaHong.deletedAt));
    const khoan = await khoanHoaHong(this.db, { tu, den });
    const soKhach = new Map(khach.map((r) => [r.ngt, r.so]));
    const rows = ds
      .filter((n) => !q || [n.code, n.hoTen, n.sdt, n.email].join(' ').toLowerCase().includes(q))
      .map((n) => {
        const k = khoan.filter((x) => x.ngt_code === n.code);
        const d = don.filter((x) => x.ngt === n.code && trong(x.ngay, tu, den));
        const h = bang.filter((x) => x.ngtCode === n.code);
        const cong = <T>(xs: T[], f: (x: T) => number) => xs.reduce((a, x) => a + f(x), 0);
        return {
          ...view(n),
          so_khach: soKhach.get(n.code) ?? 0,
          so_don: d.length,
          doanh_thu: cong(d, (x) => so(x.hang)),
          da_thu: cong(k, (x) => x.co_so),
          hoa_hong_tinh: cong(k, (x) => x.hoa_hong),
          chua_chot: cong(k, (x) => (x.da_chot ? 0 : x.hoa_hong)),
          da_chi: cong(h, (x) =>
            x.trangThai === 'da_chi' && trong(x.ngayChi, tu, den) ? so(x.soTien) : 0,
          ),
          cho_chi: cong(h, (x) => (x.trangThai === 'da_chi' ? 0 : so(x.soTien))),
        };
      });
    const cot = [
      'so_don',
      'doanh_thu',
      'da_thu',
      'hoa_hong_tinh',
      'chua_chot',
      'da_chi',
      'cho_chi',
    ] as const;
    const tong = Object.fromEntries(cot.map((c) => [c, rows.reduce((a, r) => a + r[c], 0)]));
    return { rows, tong };
  }

  private async tim(tx: DbOrTx, id: string, lock = false): Promise<Row> {
    const q = tx
      .select()
      .from(nguoiGioiThieu)
      .where(and(eq(nguoiGioiThieu.id, id), isNull(nguoiGioiThieu.deletedAt)));
    const [row] = await (lock ? q.for('update') : q);
    if (!row) throw notFound('Không tìm thấy người giới thiệu.');
    return row;
  }

  /** `ngt_get_`. */
  async get(actor: UserActor, id: string, query: z.infer<typeof ReferrerDetailQuery>) {
    chiNhanVien(actor);
    const n = await this.tim(this.db, id);
    const { tu, den } = query;
    const donTatCa = await this.db
      .select()
      .from(donHang)
      .where(and(isNull(donHang.deletedAt), eq(donHang.ngtCode, n.code)))
      .orderBy(sql`${donHang.ngayDangKy} desc nulls last`, sql`${donHang.code} desc`);
    const doanhThu = new Map<string, number>();
    for (const d of donTatCa) {
      if (d.trangThai !== 'huy' && d.khachHangId) {
        doanhThu.set(d.khachHangId, (doanhThu.get(d.khachHangId) ?? 0) + so(d.tongTienHang));
      }
    }
    const idKhach = [...doanhThu.keys()];
    const khach = await this.db
      .select()
      .from(khachHang)
      .where(
        and(
          isNull(khachHang.deletedAt),
          idKhach.length
            ? sql`(${khachHang.ngtCode} = ${n.code} or ${khachHang.id} in ${idKhach})`
            : eq(khachHang.ngtCode, n.code),
        ),
      )
      .orderBy(sql`length(${khachHang.code})`, asc(khachHang.code));
    const tenKh = new Map(khach.map((k) => [k.id, k.tenDn]));
    const khoan = await khoanHoaHong(this.db, { tu, den, ngt: n.code });
    const bang = await this.db
      .select()
      .from(hoaHong)
      .where(and(isNull(hoaHong.deletedAt), eq(hoaHong.ngtCode, n.code)))
      .orderBy(sql`length(${hoaHong.code}) desc`, sql`${hoaHong.code} desc`);
    const ten = await tenNguoiDung(this.db, [
      ...donTatCa.map((d) => d.nguoiPhuTrach),
      ...khach.map((k) => k.nvPhuTrach),
    ]);
    return {
      ...view(n),
      khach_hang: khach.map((k) => ({
        id: k.id,
        code: k.code,
        ten_dn: k.tenDn,
        ngay_bat_dau: k.ngayBatDau,
        ten_nv_phu_trach: ten(k.nvPhuTrach),
        doanh_thu: doanhThu.get(k.id) ?? 0,
      })),
      don_hang: donTatCa
        .filter((d) => trong(d.ngayDangKy, tu, den))
        .map((d) => ({
          id: d.id,
          code: d.code,
          ngay_dang_ky: d.ngayDangKy,
          khach_hang_id: d.khachHangId,
          ten_khach_hang: (d.khachHangId && tenKh.get(d.khachHangId)) || null,
          tong_tien: so(d.tongTien),
          da_thu: so(d.daThu),
          ty_le_hh: so(d.tyLeHh),
          trang_thai: d.trangThai,
          ten_nguoi_phu_trach: ten(d.nguoiPhuTrach),
        })),
      khoan_thu: khoan,
      chua_chot: khoan.reduce((a, k) => a + (k.da_chot ? 0 : k.hoa_hong), 0),
      hoa_hong: bang.map((h) => raApi(h, ['doanh_thu_da_thu', 'so_tien_tinh', 'dieu_chinh', 'so_tien'])), // prettier-ignore
    };
  }

  private kiemNoiDung(input: z.infer<typeof ReferrerBody>) {
    if (input.hhgt_kieu && input.hhgt_kieu !== 'khong_tinh' && input.hhgt_muc === null) {
      throw invalid('Nhập mức hoa hồng cho phần NCC thu trực tiếp.');
    }
  }

  private async insert(
    tx: DbOrTx,
    actor: UserActor,
    values: Omit<typeof nguoiGioiThieu.$inferInsert, 'code' | 'createdBy' | 'updatedBy'>,
    ctx: RequestContext,
  ): Promise<Row> {
    const [row] = await tx
      .insert(nguoiGioiThieu)
      .values({
        ...values,
        ngayTao: values.ngayTao ?? ngay_viet_nam(),
        trangThai: values.trangThai ?? 'dang_hop_tac',
        code: await nextCode(tx, 'crm.nguoi_gioi_thieu'),
        createdBy: actor.id,
        updatedBy: actor.id,
      })
      .returning();
    await this.audit.record(
      { actor, action: 'nguoi_gioi_thieu.tao', entity: 'crm.nguoi_gioi_thieu', entityId: row!.id, after: row, ctx }, // prettier-ignore
      tx,
    );
    return row!;
  }

  private async sua(
    tx: DbOrTx,
    actor: UserActor,
    cu: Row,
    doi: Partial<typeof nguoiGioiThieu.$inferInsert>,
    ctx: RequestContext,
  ): Promise<Row> {
    const [row] = await tx
      .update(nguoiGioiThieu)
      .set({ ...doi, version: cu.version + 1, updatedAt: new Date(), updatedBy: actor.id })
      .where(eq(nguoiGioiThieu.id, cu.id))
      .returning();
    await this.audit.record(
      { actor, action: 'nguoi_gioi_thieu.sua', entity: 'crm.nguoi_gioi_thieu', entityId: cu.id, before: cu, after: row, ctx }, // prettier-ignore
      tx,
    );
    return row!;
  }

  private async lienHeTheoSdt(tx: DbOrTx, sdt: string | null): Promise<LienHe | undefined> {
    const key = sdt ? khoaSdtHopLe(sdt) : null;
    if (!key) return undefined;
    const [row] = await tx
      .select()
      .from(lienHe)
      .where(and(isNull(lienHe.deletedAt), sql`${khoaSdtSql(lienHe.sdt)} = ${key}`))
      .orderBy(sql`length(${lienHe.code})`, asc(lienHe.code))
      .limit(1);
    return row;
  }

  private async themLienHe(
    tx: DbOrTx,
    actor: UserActor,
    values: Pick<typeof lienHe.$inferInsert, 'hoTen' | 'sdt' | 'email' | 'chucDanh' | 'ngtCode'>,
    ctx: RequestContext,
  ): Promise<LienHe> {
    const [row] = await tx
      .insert(lienHe)
      .values({
        ...values,
        code: await nextCode(tx, 'crm.lien_he'),
        nguoiPhuTrach: actor.id,
        createdBy: actor.id,
        updatedBy: actor.id,
      })
      .returning();
    await this.audit.record(
      { actor, action: 'lien_he.tao', entity: 'crm.lien_he', entityId: row!.id, after: row, ctx },
      tx,
    );
    return row!;
  }

  private async suaLienHe(
    tx: DbOrTx,
    actor: UserActor,
    cu: LienHe,
    doi: Partial<typeof lienHe.$inferInsert>,
    ctx: RequestContext,
  ) {
    const [row] = await tx
      .update(lienHe)
      .set({ ...doi, version: cu.version + 1, updatedAt: new Date(), updatedBy: actor.id })
      .where(eq(lienHe.id, cu.id))
      .returning();
    await this.audit.record(
      { actor, action: 'lien_he.sua', entity: 'crm.lien_he', entityId: cu.id, before: cu, after: row, ctx }, // prettier-ignore
      tx,
    );
  }

  /** `lk_lhFromNGT_`: đồng bộ người liên hệ đã gắn, hoặc thêm vào danh bạ. */
  private async dongBoDanhBa(
    tx: DbOrTx,
    actor: UserActor,
    n: Row,
    them: boolean,
    ctx: RequestContext,
  ) {
    const [lh] = await tx
      .select()
      .from(lienHe)
      .where(and(isNull(lienHe.deletedAt), eq(lienHe.ngtCode, n.code)))
      .orderBy(sql`length(${lienHe.code})`, asc(lienHe.code))
      .limit(1)
      .for('update');
    if (lh) {
      const trung = await this.lienHeTheoSdt(tx, n.sdt);
      await this.suaLienHe(
        tx,
        actor,
        lh,
        {
          hoTen: n.hoTen,
          email: n.email,
          ...(!trung || trung.id === lh.id ? { sdt: n.sdt } : {}),
        },
        ctx,
      );
      return;
    }
    if (!them) return;
    const cu = await this.lienHeTheoSdt(tx, n.sdt);
    if (cu) {
      if (!cu.ngtCode) await this.suaLienHe(tx, actor, cu, { ngtCode: n.code }, ctx);
      return;
    }
    await this.themLienHe(
      tx,
      actor,
      { hoTen: n.hoTen, sdt: n.sdt, email: n.email, chucDanh: n.quanHe, ngtCode: n.code },
      ctx,
    );
  }

  async create(
    tx: DbOrTx,
    actor: UserActor,
    raw: z.infer<typeof ReferrerBody>,
    ctx: RequestContext,
  ) {
    const input = chuanLienLac(raw);
    if (!input.ho_ten) throw invalid('Nhập họ tên người giới thiệu.');
    this.kiemNoiDung(input);
    await khoaGhi(tx, 'lien_he.sdt');
    const { them_lien_he, ...cot } = input;
    const row = await this.insert(
      tx,
      actor,
      { ...vaoCot<typeof nguoiGioiThieu.$inferInsert>(cot, ['ty_le_hh', 'hhgt_muc']), hoTen: input.ho_ten }, // prettier-ignore
      ctx,
    );
    await this.dongBoDanhBa(tx, actor, row, them_lien_he ?? true, ctx);
    return view(row);
  }

  async update(
    actor: UserActor,
    id: string,
    version: number,
    raw: z.infer<typeof ReferrerBody>,
    ctx: RequestContext,
  ) {
    const input = chuanLienLac(raw);
    if (input.ho_ten === null) throw invalid('Nhập họ tên người giới thiệu.');
    this.kiemNoiDung(input);
    return this.db.transaction(async (tx) => {
      await khoaGhi(tx, 'lien_he.sdt');
      const cu = await this.tim(tx, id, true);
      if (cu.version !== version) throw versionConflict();
      const { them_lien_he, ...cot } = input;
      const doi = vaoCot<typeof nguoiGioiThieu.$inferInsert>(cot, ['ty_le_hh', 'hhgt_muc']);
      // Nhập tỷ lệ là duyệt (`ChoDuyet = ''`).
      if (input.ty_le_hh != null) doi.choDuyet = false;
      const row = await this.sua(tx, actor, cu, doi, ctx);
      await this.dongBoDanhBa(tx, actor, row, them_lien_he ?? false, ctx);
      return view(row);
    });
  }

  /** Chỉ xóa người chưa gắn đơn, khách, bảng hoa hồng; đã dùng thì chuyển "Ngừng". */
  async remove(actor: UserActor, id: string, version: number, ctx: RequestContext) {
    await this.db.transaction(async (tx) => {
      const cu = await this.tim(tx, id, true);
      if (cu.version !== version) throw versionConflict();
      const dung = await tx.execute(sql`select 1
        where exists (select 1 from ${donHang} where ${donHang.ngtCode} = ${cu.code})
          or exists (select 1 from ${khachHang} where ${khachHang.ngtCode} = ${cu.code})
          or exists (select 1 from ${hoaHong} where ${hoaHong.ngtCode} = ${cu.code} and ${hoaHong.deletedAt} is null)`);
      if (dung.rows.length) {
        throw new ProblemError(
          409,
          'dang_duoc_dung',
          'Đã có dữ liệu liên quan, không xóa được. Hãy chuyển trạng thái "Ngừng".',
        );
      }
      await tx
        .update(nguoiGioiThieu)
        .set({ deletedAt: new Date(), version: cu.version + 1, updatedBy: actor.id })
        .where(eq(nguoiGioiThieu.id, id));
      await this.audit.record(
        { actor, action: 'nguoi_gioi_thieu.xoa', entity: 'crm.nguoi_gioi_thieu', entityId: id, before: cu, ctx }, // prettier-ignore
        tx,
      );
    });
  }

  private async theoMa(tx: DbOrTx, ma: string | null): Promise<Row | undefined> {
    if (!ma) return undefined;
    const [row] = await tx
      .select()
      .from(nguoiGioiThieu)
      .where(and(eq(nguoiGioiThieu.code, ma), isNull(nguoiGioiThieu.deletedAt)));
    return row;
  }

  /** `lk_ngtByPhone_`: người cùng SĐT chưa gắn người liên hệ nào (trừ `boQua`). */
  private async theoSdt(tx: DbOrTx, sdt: string | null, boQua?: string) {
    if (!sdt) return null;
    const ds = await tx
      .select()
      .from(nguoiGioiThieu)
      .where(isNull(nguoiGioiThieu.deletedAt))
      .orderBy(sql`length(${nguoiGioiThieu.code})`, asc(nguoiGioiThieu.code));
    const gan = await tx
      .select({ id: lienHe.id, ma: lienHe.ngtCode })
      .from(lienHe)
      .where(and(isNull(lienHe.deletedAt), isNotNull(lienHe.ngtCode)));
    return tim_ngt_theo_sdt(ds, new Set(gan.filter((l) => l.id !== boQua).map((l) => l.ma!)), sdt);
  }

  /**
   * `lk_ngtQuick_`: thêm nhanh từ ô chọn. Đã có (theo SĐT) thì trả người đó. Không có `HH_QL` thì tỷ lệ để trống,
   * chờ quản lý duyệt. Chỉ trả thông tin người giới thiệu, không trả người liên hệ của người khác.
   */
  async quick(
    tx: DbOrTx,
    actor: UserActor,
    raw: z.infer<typeof ReferrerQuickBody>,
    ctx: RequestContext,
  ) {
    chiNhanVien(actor);
    if (!QUYEN_THEM_NHANH.some((q) => can(actor, q))) {
      throw new ProblemError(403, 'forbidden', 'Bạn không có quyền thêm người giới thiệu.');
    }
    const input = chuanLienLac(raw);
    const quanLy = can(actor, 'HH_QL');
    const ra = (n: Row, daCo: boolean) => ({
      id: n.id,
      code: n.code,
      ho_ten: n.hoTen,
      cho_duyet: n.choDuyet,
      ty_le_hh: quanLy && n.tyLeHh !== null ? Number(n.tyLeHh) : null,
      da_co: daCo,
    });
    await khoaGhi(tx, 'lien_he.sdt');

    let lh: LienHe | undefined;
    if (input.lien_he_id) {
      [lh] = await tx
        .select()
        .from(lienHe)
        .where(
          and(
            eq(lienHe.id, input.lien_he_id),
            isNull(lienHe.deletedAt),
            this.scope.contactCondition(actor),
          ),
        )
        .for('update');
      if (!lh) throw notFound('Không tìm thấy người liên hệ hoặc bạn không có quyền.');
    } else {
      if (!input.ho_ten) throw invalid('Nhập họ tên người giới thiệu.');
      lh = await this.lienHeTheoSdt(tx, input.sdt || null);
    }
    const daGan = await this.theoMa(tx, lh?.ngtCode ?? null);
    if (daGan && !input.lien_he_id) return ra(daGan, true);
    if (!lh) {
      const co = await this.theoSdt(tx, input.sdt || null);
      if (co) {
        await this.dongBoDanhBa(tx, actor, co, true, ctx);
        return ra(co, true);
      }
      lh = await this.themLienHe(
        tx,
        actor,
        { hoTen: input.ho_ten!, sdt: input.sdt || null, email: input.email || null },
        ctx,
      );
    }

    // `lk_ngtFromLH_`.
    let n: Row | null = daGan ?? (await this.theoSdt(tx, lh.sdt, lh.id));
    const daCo = !!n;
    const tk = {
      ...(input.ngan_hang !== undefined ? { nganHang: input.ngan_hang } : {}),
      ...(input.so_tk !== undefined ? { soTk: input.so_tk } : {}),
      ...(input.chu_tk !== undefined ? { chuTk: input.chu_tk } : {}),
    };
    const tyLeMoi =
      quanLy && input.ty_le_hh !== undefined
        ? { tyLeHh: String(input.ty_le_hh), choDuyet: false }
        : {};
    const hoTen = lh.hoTen || input.ho_ten;
    if (!hoTen) throw invalid('Người liên hệ chưa có họ tên.');
    const lienHeDoi = { hoTen, sdt: lh.sdt, email: lh.email };
    if (n) {
      // Tài khoản nhận hoa hồng của người đã có: chỉ quản lý hoa hồng sửa.
      n = await this.sua(tx, actor, n, { ...lienHeDoi, ...(quanLy ? tk : {}), ...tyLeMoi }, ctx);
    } else {
      n = await this.insert(
        tx,
        actor,
        { ...lienHeDoi, ...tk, quanHe: lh.chucDanh, choDuyet: !('tyLeHh' in tyLeMoi), ...tyLeMoi },
        ctx,
      );
    }
    if (lh.ngtCode !== n.code) await this.suaLienHe(tx, actor, lh, { ngtCode: n.code }, ctx);
    return ra(n, daCo);
  }
}
