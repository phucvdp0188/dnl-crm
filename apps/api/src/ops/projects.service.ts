/**
 * Dự án, viết lại `Projects.js:da_save_`, `da_canEdit_`, `da_genTasks_`, `da_stats_`,
 * `da_fromQuote_`, `da_fromOrder_` (gắn báo giá, đơn khi tạo).
 * Dự án hoàn thành → đơn hoàn thành (`da_onDoneDon_`) thuộc phần đơn hàng (S4b phần B).
 */
import {
  canh_bao_cam_ket,
  co_hoi_khi_gan,
  ENUM_NGHIEP_VU,
  kiem_hoan_thanh_du_an,
  ngay_hoan_thanh_du_kien,
  ngay_viet_nam,
  nhan_enum,
  sinh_viec_tu_mau,
  tien_do_du_an,
  type DonViThoiGian,
} from '@dnl/domain';
import { Inject, Injectable } from '@nestjs/common';
import { and, asc, eq, ilike, inArray, isNull, or, sql } from 'drizzle-orm';
import { z } from 'zod';
import { AuditService, type RequestContext } from '../audit/audit.service.js';
import { can, type UserActor } from '../auth/actor.js';
import {
  invalid,
  khachTrongPhamVi,
  like,
  mangCuaActor,
  maEnum,
  ngay,
  notFound,
  outOfScope,
  tenNguoiDung,
  text,
  tienVnd,
  timNhanVien,
  uuidRef,
} from '../common/chung.js';
import { nextCode } from '../common/code-sequence.js';
import { raApi, vaoCot } from '../common/cot.js';
import { moiNhatTruoc, truocCursor } from '../common/cursor-ma.js';
import { pageQuery, paginate } from '../common/cursor.js';
import { chiNhanVien, ngayLe } from '../common/du-lieu.js';
import { ProblemError } from '../common/problem.js';
import { guiThongBao } from '../common/thong-bao.js';
import { versionConflict } from '../common/version.js';
import { apDungSuKien, khoaCoHoi } from '../crm/su-kien-co-hoi.js';
import { DB, type Db, type DbOrTx } from '../db/client.js';
import {
  baoGia,
  chiTietDon,
  coHoi,
  congViec,
  congViecChecklist,
  donHang,
  duAn,
  duAnBinhLuan,
  duAnDongDon,
  khachHang,
  mauDuAn,
  users,
} from '../db/schema/index.js';
import { kiemTuSua } from '../kpi/tu-sua.js';
import { mangDuAn } from '../scope/mang-sql.js';
import { hoanThanhDonTheoDuAn } from '../sales/hoan-thanh-theo-du-an.js';
import { ScopeService } from '../scope/scope.service.js';

const E = ENUM_NGHIEP_VU;
const SO = ['gia_tri'];

/** Cột KPI, lương 3P của hệ cũ: chưa có chức năng nào dùng, không trả ra. */
const COT_NOI_BO = [
  'khong_tinh_kpi',
  'ck_nhac',
  'nhom_p3',
  'thanh_vien_ph',
  'so_loi_hs',
  'nguoi_chot',
  'chia_p3',
];

function duAnRaApi(d: object): Record<string, unknown> {
  const o = raApi(d, SO);
  for (const c of COT_NOI_BO) delete o[c];
  return o;
}
const TT_DA = E.TT_DA.ma as [string, ...string[]];

const chung = {
  ten_da: text(300),
  quan_ly_da: uuidRef,
  thanh_vien: z.array(z.uuid()).max(30).optional(),
  ngay_bat_dau: ngay,
  han_hoan_thanh: ngay,
  gia_tri: tienVnd,
  dt_ly_do: text(500),
  mo_ta: text(4000),
  /** Cam kết với khách: đếm từ ngày nhận đủ hồ sơ (`da_ckStart_`). */
  ck_so: z.number().int().min(1).max(3650).nullable().optional(),
  ck_don_vi: maEnum(E.TG_DONVI.ma),
  ck_nguon: text(200),
  ngay_nhan_hs: ngay,
  phu_trach_hs: uuidRef,
};
export const ProjectCreateBody = z.strictObject({
  ...chung,
  khach_hang_id: z.uuid(),
  loai_da: z.string().trim().min(1).max(100),
  co_hoi_id: z.uuid().optional(),
  bao_gia_id: z.uuid().optional(),
  don_hang_id: z.uuid().optional(),
  /** Sinh việc theo mẫu của loại dự án ngay khi tạo (mặc định có). */
  sinh_viec: z.boolean().default(true),
});
export const ProjectPatchBody = z.strictObject({ ...chung, ket_luan: text(4000) });
export const ProjectStatusBody = z.strictObject({
  trang_thai: z.enum(TT_DA),
  /** Đóng dự án dù còn việc mở. */
  bo_qua_viec_mo: z.boolean().default(false),
});
export const ProjectQuery = z.object({
  q: z.string().trim().max(100).optional(),
  trang_thai: z.enum(TT_DA).optional(),
  khach_hang_id: z.uuid().optional(),
  cua_toi: z.enum(['true', 'false']).optional(),
  ...pageQuery,
});

type DuAn = typeof duAn.$inferSelect;

const DON_VI: Record<string, DonViThoiGian> = {
  ngay_lam_viec: 'ngay_lam_viec',
  ngay: 'ngay',
  thang: 'thang',
};

/** Người trong dự án: quản lý và thành viên (`da_members_`). */
export const nguoiDuAn = (d: Pick<DuAn, 'quanLyDa' | 'thanhVien'>): string[] => [
  ...new Set([d.quanLyDa, ...(d.thanhVien ?? [])].filter((x): x is string => !!x)),
];

@Injectable()
export class ProjectsService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly scope: ScopeService,
    private readonly audit: AuditService,
  ) {}

  private trongPhamVi(actor: UserActor) {
    chiNhanVien(actor);
    return and(
      isNull(duAn.deletedAt),
      this.scope.projectCondition(actor),
      mangDuAn(mangCuaActor(actor), actor.id),
    )!;
  }

  async find(actor: UserActor, id: string, tx: DbOrTx = this.db, lock = false): Promise<DuAn> {
    const query = tx
      .select()
      .from(duAn)
      .where(and(eq(duAn.id, id), this.trongPhamVi(actor)));
    const [row] = await (lock ? query.for('update') : query);
    if (!row) throw notFound('Không tìm thấy dự án hoặc bạn không có quyền.');
    return row;
  }

  /** `da_canEdit_`: Admin, quản lý dự án, hoặc người mở được dự án, thấy khách và không phải NV. */
  async duocSua(tx: DbOrTx, actor: UserActor, d: DuAn): Promise<boolean> {
    if (actor.roleCode === 'AD' || d.quanLyDa === actor.id) return true;
    if (!can(actor, 'DA_TAO') || actor.roleCode === 'NV' || !d.khachHangId) return false;
    const [kh] = await tx
      .select({ id: khachHang.id })
      .from(khachHang)
      .where(and(eq(khachHang.id, d.khachHangId), khachTrongPhamVi(this.scope, actor)));
    return !!kh;
  }

  private async kiemSua(tx: DbOrTx, actor: UserActor, d: DuAn): Promise<void> {
    if (!(await this.duocSua(tx, actor, d))) {
      throw new ProblemError(403, 'forbidden', 'Chỉ quản lý dự án được thực hiện việc này.');
    }
  }

  private async kiemNhanVien(tx: DbOrTx, ids: readonly string[]) {
    for (const id of ids) {
      const [u] = await tx.select({ status: users.status }).from(users).where(eq(users.id, id));
      if (u?.status !== 'hoat_dong' || !(await timNhanVien(tx, id))) {
        throw invalid('Thành viên dự án không hợp lệ.');
      }
    }
  }

  private async tienDo(tx: DbOrTx, ids: string[]) {
    const rows = ids.length
      ? await tx
          .select({
            duAnId: congViec.duAnId,
            trangThai: congViec.trangThai,
            han: congViec.hanXuLy,
          })
          .from(congViec)
          .where(and(inArray(congViec.duAnId, ids), isNull(congViec.deletedAt)))
      : [];
    const homNay = ngay_viet_nam();
    return (d: Pick<DuAn, 'id' | 'trangThai'>) => {
      const ds = rows.filter((r) => r.duAnId === d.id);
      const tinh = ds.filter((r) => r.trangThai !== 'huy');
      const mo = tinh.filter((r) => r.trangThai !== 'hoan_thanh');
      return {
        so_viec: tinh.length,
        viec_xong: tinh.length - mo.length,
        viec_qua_han: mo.filter((r) => r.han && r.han < homNay).length,
        tien_do: tien_do_du_an(
          d.trangThai,
          ds.map((r) => r.trangThai),
        ),
      };
    };
  }

  private async rows(tx: DbOrTx, ds: DuAn[]) {
    const tienDo = await this.tienDo(
      tx,
      ds.map((d) => d.id),
    );
    const ten = await tenNguoiDung(tx, [...ds.flatMap(nguoiDuAn), ...ds.map((d) => d.phuTrachHs)]);
    const le = await ngayLe(tx);
    const homNay = ngay_viet_nam();
    const khIds = [...new Set(ds.map((d) => d.khachHangId).filter((x): x is string => !!x))];
    const kh = khIds.length
      ? await tx
          .select({ id: khachHang.id, code: khachHang.code, ten: khachHang.tenDn })
          .from(khachHang)
          .where(inArray(khachHang.id, khIds))
      : [];
    return ds.map((d) => {
      const k = kh.find((x) => x.id === d.khachHangId);
      return {
        ...duAnRaApi(d),
        id: d.id,
        code: d.code,
        version: d.version,
        thanh_vien: d.thanhVien ?? [],
        ten_thanh_vien: (d.thanhVien ?? []).map((u) => ten(u) ?? ''),
        ten_quan_ly: ten(d.quanLyDa),
        ten_phu_trach_hs: ten(d.phuTrachHs),
        ...canh_bao_cam_ket({
          han_cam_ket: d.hanCamKet,
          trang_thai: d.trangThai,
          hom_nay: homNay,
          ngay_le: le,
        }),
        ma_khach_hang: k?.code ?? null,
        ten_khach_hang: k?.ten ?? null,
        ...tienDo(d),
      };
    });
  }

  async list(actor: UserActor, query: z.infer<typeof ProjectQuery>) {
    const q = query.q ? like(query.q) : undefined;
    const me = sql`${actor.id}::uuid`;
    const ds = await this.db
      .select()
      .from(duAn)
      .where(
        and(
          this.trongPhamVi(actor),
          q ? or(ilike(duAn.code, q), ilike(duAn.tenDa, q)) : undefined,
          query.trang_thai ? eq(duAn.trangThai, query.trang_thai) : undefined,
          query.khach_hang_id ? eq(duAn.khachHangId, query.khach_hang_id) : undefined,
          query.cua_toi === 'true'
            ? sql`(${duAn.quanLyDa} = ${me} or ${me} = any(${duAn.thanhVien}))`
            : undefined,
          truocCursor(duAn.code, query.cursor),
        ),
      )
      .orderBy(...moiNhatTruoc(duAn.code))
      .limit(query.limit + 1);
    const page = paginate(ds, query.limit);
    return { rows: await this.rows(this.db, page.rows), next_cursor: page.next_cursor };
  }

  private async view(tx: DbOrTx, actor: UserActor, d: DuAn) {
    const [row] = await this.rows(tx, [d]);
    return { ...row!, duoc_sua: await this.duocSua(tx, actor, d) };
  }

  async get(actor: UserActor, id: string) {
    return this.view(this.db, actor, await this.find(actor, id));
  }

  /** Báo giá, đơn, cơ hội gắn khi tạo phải cùng khách và người gửi thấy được. */
  private async kiemChungTu(
    tx: DbOrTx,
    actor: UserActor,
    input: z.infer<typeof ProjectCreateBody>,
  ) {
    if (input.bao_gia_id) {
      const [bg] = await tx
        .select({ id: baoGia.id })
        .from(baoGia)
        .where(
          and(
            eq(baoGia.id, input.bao_gia_id),
            isNull(baoGia.deletedAt),
            eq(baoGia.khachHangId, input.khach_hang_id),
            this.scope.quoteCondition(actor),
          ),
        );
      if (!bg) throw invalid('Báo giá không thuộc khách hàng của dự án.');
    }
    if (input.don_hang_id) {
      const [don] = await tx
        .select({ trangThai: donHang.trangThai })
        .from(donHang)
        .where(
          and(
            eq(donHang.id, input.don_hang_id),
            isNull(donHang.deletedAt),
            eq(donHang.khachHangId, input.khach_hang_id),
          ),
        );
      if (!don) throw invalid('Đơn hàng không thuộc khách hàng của dự án.');
      if (don.trangThai === 'huy') throw invalid('Đơn hàng đã hủy.');
    }
  }

  /** `da_ckHan_`: có số cam kết thì tính từ `tu` (ngày nhận hồ sơ, không có thì ngày bắt đầu). */
  private async hanCamKet(
    tx: DbOrTx,
    tu: string,
    so: number | null | undefined,
    donVi: string | null | undefined,
  ): Promise<string | null> {
    if (!so) return null;
    const dv = DON_VI[donVi ?? ''] ?? 'ngay_lam_viec';
    return ngay_hoan_thanh_du_kien(tu, so, dv, await ngayLe(tx));
  }

  /** Cho file dự án (`tep`): khách của dự án, đã kiểm phạm vi. */
  async choTep(tx: DbOrTx, actor: UserActor, id: string) {
    const d = await this.find(actor, id, tx);
    return { khach_hang_id: d.khachHangId, khong_tai: null };
  }

  /** `da_post0_`: dòng hệ thống ghi vào trao đổi của dự án. */
  async ghiTraoDoi(tx: DbOrTx, actor: UserActor, duAnId: string, noiDung: string) {
    await tx.insert(duAnBinhLuan).values({
      code: await nextCode(tx, 'ops.du_an_binh_luan'),
      duAnId,
      luc: new Date(),
      nguoi: actor.id,
      noiDung,
      createdBy: actor.id,
      updatedBy: actor.id,
    });
  }

  /** Dòng đơn chưa thuộc dự án nào thì gắn vào dự án này (`da_linkCore_` mặc định). */
  private async ganDongDon(tx: DbOrTx, duAnId: string, donHangId: string) {
    const dong = await tx
      .select({ id: chiTietDon.id })
      .from(chiTietDon)
      .where(
        and(
          eq(chiTietDon.donHangId, donHangId),
          isNull(chiTietDon.deletedAt),
          sql`not exists (select 1 from ops.du_an_dong_don x
            join ops.du_an d on d.id = x.du_an_id and d.deleted_at is null
            where x.chi_tiet_don_id = ${chiTietDon.id})`,
        ),
      )
      .orderBy(asc(chiTietDon.code));
    if (dong.length) {
      await tx
        .insert(duAnDongDon)
        .values(dong.map((d, i) => ({ duAnId, chiTietDonId: d.id, stt: i + 1 })));
    }
  }

  /** Phần tạo của `da_save_`. */
  async create(
    tx: DbOrTx,
    actor: UserActor,
    input: z.infer<typeof ProjectCreateBody>,
    ctx: RequestContext,
  ) {
    chiNhanVien(actor);
    const [kh] = await tx
      .select()
      .from(khachHang)
      .where(and(eq(khachHang.id, input.khach_hang_id), khachTrongPhamVi(this.scope, actor)));
    if (!kh) throw outOfScope('Bạn không có quyền với khách hàng này.');
    await this.kiemChungTu(tx, actor, input);
    if (input.gia_tri && !input.bao_gia_id && !input.don_hang_id && !input.dt_ly_do) {
      throw invalid('Nhập doanh thu tay (không gắn báo giá, đơn hàng) phải ghi lý do.');
    }
    const quanLy = input.quan_ly_da ?? actor.id;
    const thanhVien = [...new Set(input.thanh_vien ?? [])];
    await this.kiemNhanVien(tx, [quanLy, ...thanhVien]);

    const [ch] = input.co_hoi_id
      ? await tx
          .select({ id: coHoi.id })
          .from(coHoi)
          .where(
            and(
              eq(coHoi.id, input.co_hoi_id),
              isNull(coHoi.deletedAt),
              this.scope.leadCondition(actor),
            ),
          )
      : [];
    if (input.co_hoi_id && (!ch || !can(actor, 'CO_HOI'))) {
      throw outOfScope('Bạn không có quyền với cơ hội này.');
    }

    const batDau = input.ngay_bat_dau ?? ngay_viet_nam();
    if (input.phu_trach_hs) await this.kiemNhanVien(tx, [input.phu_trach_hs]);
    const hanCamKet = await this.hanCamKet(
      tx,
      input.ngay_nhan_hs ?? batDau,
      input.ck_so,
      input.ck_don_vi,
    );

    // Ba trường này ghi riêng bên dưới (`coHoiId`, `quanLyDa`, `thanhVien`).
    const RIENG = ['sinh_viec', 'co_hoi_id', 'quan_ly_da', 'thanh_vien'];
    const cot = Object.fromEntries(Object.entries(input).filter(([k]) => !RIENG.includes(k)));
    let [row] = await tx
      .insert(duAn)
      .values({
        ...vaoCot<typeof duAn.$inferInsert>(cot, SO),
        code: await nextCode(tx, 'ops.du_an'),
        tenDa: input.ten_da || `${input.loai_da} – ${kh.tenDn ?? kh.code}`,
        quanLyDa: quanLy,
        thanhVien,
        ngayBatDau: batDau,
        ckDonVi: input.ck_so ? input.ck_don_vi || 'ngay_lam_viec' : null,
        ckNguon: input.ck_so ? (input.ck_nguon ?? null) : null,
        hanCamKet,
        hanHoanThanh: input.han_hoan_thanh ?? hanCamKet,
        trangThai: 'moi',
        coHoiId: ch?.id ?? null,
        createdBy: actor.id,
        updatedBy: actor.id,
      })
      .returning();
    if (input.don_hang_id) await this.ganDongDon(tx, row!.id, input.don_hang_id);
    await this.audit.record(
      { actor, action: 'du_an.tao', entity: 'ops.du_an', entityId: row!.id, after: row, ctx },
      tx,
    );
    await guiThongBao(tx, {
      den: nguoiDuAn(row!),
      nguoiGui: actor.id,
      loai: 'da',
      tieuDe: `Bạn được thêm vào dự án ${row!.code}`,
      noiDung: row!.tenDa,
      link: `projects/${row!.id}`,
    });
    if (input.sinh_viec && (await this.sinhViec(tx, actor, row!, ctx))) {
      row = await this.ghi(
        tx,
        actor,
        row!,
        { trangThai: 'dang_thuc_hien' },
        'du_an.sinh_viec',
        ctx,
      );
    }
    if (ch) {
      const khoa = (await khoaCoHoi(tx, ch.id))!;
      await apDungSuKien(tx, this.audit, {
        cur: khoa,
        actor,
        ctx,
        them: khoa.duAnId ? {} : { duAnId: row!.id },
        suKien: co_hoi_khi_gan({
          giai_doan: khoa.giaiDoan,
          ma_du_an: row!.code,
          hom_nay: ngay_viet_nam(),
        }),
      });
    }
    return this.view(tx, actor, row!);
  }

  /** `da_genTasks_`. Trả số việc đã tạo; loại dự án không có mẫu thì 0. */
  private async sinhViec(
    tx: DbOrTx,
    actor: UserActor,
    d: DuAn,
    ctx: RequestContext,
  ): Promise<number> {
    const buoc = await tx
      .select()
      .from(mauDuAn)
      .where(
        and(
          isNull(mauDuAn.deletedAt),
          eq(mauDuAn.kichHoat, true),
          eq(mauDuAn.loaiDa, d.loaiDa ?? ''),
        ),
      )
      .orderBy(asc(mauDuAn.thuTu), asc(mauDuAn.code));
    if (!buoc.length) return 0;
    const [kh] = d.khachHangId
      ? await tx.select().from(khachHang).where(eq(khachHang.id, d.khachHangId))
      : [];
    const dangLam = async (id: string | null | undefined) => {
      if (!id) return null;
      const [u] = await tx.select({ status: users.status }).from(users).where(eq(users.id, id));
      return u?.status === 'hoat_dong' && (await timNhanVien(tx, id)) ? id : null;
    };
    const batDau = d.ngayBatDau ?? ngay_viet_nam();
    const viec = sinh_viec_tu_mau(
      buoc.map((b) => ({
        thu_tu: b.thuTu,
        ten_viec: b.tenViec,
        danh_muc: b.danhMuc,
        bat_dau_sau: b.batDauSau,
        so_ngay: b.soNgay,
        sau_buoc: b.sauBuoc,
        // `cong_viec.cong_doan_kpi` giữ chữ của hệ cũ ('1', '2', '3'), mẫu lưu mã.
        cong_doan_kpi: b.congDoanKpi ? (nhan_enum('CONG_DOAN', b.congDoanKpi) ?? null) : null,
        giao_cho: b.giaoCho,
        checklist: b.checklist,
      })),
      {
        ngay_bat_dau: batDau,
        han_hoan_thanh: d.hanHoanThanh,
        quan_ly: d.quanLyDa ?? actor.id,
        thanh_vien: d.thanhVien ?? [],
        nv_ke_toan: await dangLam(kh?.nvPhuTrach),
        nv_phap_ly: await dangLam(kh?.nvPhapLy),
        ngay_le: await ngayLe(tx),
      },
    );
    const ids: string[] = [];
    for (const v of viec) {
      const [row] = await tx
        .insert(congViec)
        .values({
          code: await nextCode(tx, 'ops.cong_viec'),
          khachHangId: d.khachHangId,
          duAnId: d.id,
          tieuDe: v.tieu_de,
          danhMuc: v.danh_muc,
          loai: 'su_vu',
          mauCongViecCode: 'DA',
          ky: batDau.slice(0, 4),
          batDau: v.bat_dau,
          hanXuLy: v.han_xu_ly,
          nguoiThucHien: v.nguoi_thuc_hien,
          nguoiGiao: actor.id,
          nguoiGiamSat: v.nguoi_giam_sat,
          uuTien: 'trung_binh',
          trangThai: 'chua_bat_dau',
          tienDo: '0',
          soNgayBuoc: v.so_ngay_buoc,
          congDoanKpi: v.cong_doan_kpi,
          createdBy: actor.id,
          updatedBy: actor.id,
        })
        .returning({ id: congViec.id });
      ids.push(row!.id);
      if (v.checklist.length) {
        await tx
          .insert(congViecChecklist)
          .values(v.checklist.map((noiDung, i) => ({ congViecId: row!.id, stt: i + 1, noiDung })));
      }
    }
    // Phụ thuộc gán sau khi mọi việc đã có id.
    for (const [i, v] of viec.entries()) {
      if (!v.cho.length) continue;
      await tx
        .update(congViec)
        .set({ choViec: v.cho.map((j) => ids[j]!) })
        .where(eq(congViec.id, ids[i]!));
    }
    await this.audit.record(
      {
        actor,
        action: 'cong_viec.sinh_tu_mau',
        entity: 'ops.du_an',
        entityId: d.id,
        after: { so_viec: viec.length },
        ctx,
      },
      tx,
    );
    // Chỉ báo người của bước làm được ngay; bước chờ báo khi đến lượt.
    const dau = new Map<string, string[]>();
    for (const v of viec) {
      if (v.cho.length) continue;
      dau.set(v.nguoi_thuc_hien, [...(dau.get(v.nguoi_thuc_hien) ?? []), v.tieu_de]);
    }
    for (const [nguoi, tieuDe] of dau) {
      await guiThongBao(tx, {
        den: [nguoi],
        nguoiGui: actor.id,
        loai: 'cv',
        tieuDe: `Dự án ${d.code}: ${tieuDe.length} việc mới cho bạn`,
        noiDung: tieuDe.join('; '),
        link: `projects/${d.id}`,
      });
    }
    return viec.length;
  }

  private async ghi(
    tx: DbOrTx,
    actor: UserActor,
    cur: DuAn,
    patch: Partial<typeof duAn.$inferInsert>,
    action: string,
    ctx: RequestContext,
  ): Promise<DuAn> {
    const [row] = await tx
      .update(duAn)
      .set({ ...patch, version: cur.version + 1, updatedAt: new Date(), updatedBy: actor.id })
      .where(eq(duAn.id, cur.id))
      .returning();
    await this.audit.record(
      { actor, action, entity: 'ops.du_an', entityId: cur.id, before: cur, after: row, ctx },
      tx,
    );
    return row!;
  }

  private async khoa(actor: UserActor, id: string, version: number, tx: DbOrTx) {
    const cur = await this.find(actor, id, tx, true);
    if (cur.version !== version) throw versionConflict();
    return cur;
  }

  /** Phần sửa của `da_save_`: người không quản lý dự án chỉ sửa được kết luận. */
  async update(
    actor: UserActor,
    id: string,
    version: number,
    input: z.infer<typeof ProjectPatchBody>,
    ctx: RequestContext,
  ) {
    return this.db.transaction(async (tx) => {
      const cur = await this.khoa(actor, id, version, tx);
      const doi = Object.entries(input).filter(([, v]) => v !== undefined);
      if (doi.some(([k]) => k !== 'ket_luan')) await this.kiemSua(tx, actor, cur);
      if (input.quan_ly_da === null) throw invalid('Dự án phải có quản lý.');
      const giaTri = input.gia_tri;
      if (
        giaTri !== undefined &&
        giaTri !== (cur.giaTri === null ? null : Number(cur.giaTri)) &&
        !cur.baoGiaId &&
        !cur.donHangId &&
        !(input.dt_ly_do ?? cur.dtLyDo)
      ) {
        throw invalid('Sửa doanh thu tay phải ghi lý do.');
      }
      if (input.phu_trach_hs && input.phu_trach_hs !== cur.phuTrachHs) {
        await this.kiemNhanVien(tx, [input.phu_trach_hs]);
      }
      // Cùng hai trường của thẻ KPI: không tự sửa đầu vào lương của mình (ADR-004, S107).
      const doiDauVaoLuong = (
        [
          [input.phu_trach_hs, cur.phuTrachHs],
          [input.ngay_nhan_hs, cur.ngayNhanHs],
        ] as const
      ).some(([moi, cu]) => moi !== undefined && (moi ?? null) !== (cu ?? null));
      if (doiDauVaoLuong) await kiemTuSua(tx, actor, cur.code);
      const patch = vaoCot<typeof duAn.$inferInsert>(input, SO);
      // Dự án chưa từng có số cam kết thì giữ nguyên hạn đã chuyển từ hệ cũ.
      const doiCamKet =
        (cur.ckSo !== null || input.ck_so !== undefined) &&
        [input.ck_so, input.ck_don_vi, input.ngay_nhan_hs, input.ngay_bat_dau].some(
          (v) => v !== undefined,
        );
      if (doiCamKet) {
        const ckSo = input.ck_so === undefined ? cur.ckSo : input.ck_so;
        const donVi = (input.ck_don_vi === undefined ? cur.ckDonVi : input.ck_don_vi) || null;
        const nhan = input.ngay_nhan_hs === undefined ? cur.ngayNhanHs : input.ngay_nhan_hs;
        const batDau = input.ngay_bat_dau === undefined ? cur.ngayBatDau : input.ngay_bat_dau;
        patch.ckDonVi = ckSo ? (donVi ?? 'ngay_lam_viec') : null;
        if (!ckSo) patch.ckNguon = null;
        const han = await this.hanCamKet(
          tx,
          nhan ?? batDau ?? ngay_viet_nam(cur.createdAt),
          ckSo,
          donVi,
        );
        if (han !== cur.hanCamKet) Object.assign(patch, { hanCamKet: han, ckNhac: null });
      }
      if (input.thanh_vien) patch.thanhVien = [...new Set(input.thanh_vien)];
      const moi = [
        ...(input.quan_ly_da ? [input.quan_ly_da] : []),
        ...(patch.thanhVien ?? []),
      ].filter((u) => !nguoiDuAn(cur).includes(u));
      await this.kiemNhanVien(tx, moi);
      const row = await this.ghi(tx, actor, cur, patch, 'du_an.sua', ctx);
      if (doiDauVaoLuong) await kiemTuSua(tx, actor, cur.code);
      await guiThongBao(tx, {
        den: moi,
        nguoiGui: actor.id,
        loai: 'da',
        tieuDe: `Bạn được thêm vào dự án ${row.code}`,
        noiDung: row.tenDa,
        link: `projects/${row.id}`,
      });
      return this.view(tx, actor, row);
    });
  }

  async moveStatus(
    tx: DbOrTx,
    actor: UserActor,
    id: string,
    version: number,
    input: z.infer<typeof ProjectStatusBody>,
    ctx: RequestContext,
  ) {
    const cur = await this.khoa(actor, id, version, tx);
    await this.kiemSua(tx, actor, cur);
    if (input.trang_thai === cur.trangThai) return this.view(tx, actor, cur);
    if (input.trang_thai === 'hoan_thanh') {
      const viec = await tx
        .select({ trangThai: congViec.trangThai })
        .from(congViec)
        .where(and(eq(congViec.duAnId, id), isNull(congViec.deletedAt)));
      kiem_hoan_thanh_du_an(
        viec.map((v) => v.trangThai),
        input.bo_qua_viec_mo,
      );
    }
    const dong = input.trang_thai === 'hoan_thanh' || input.trang_thai === 'huy';
    const row = await this.ghi(
      tx,
      actor,
      cur,
      {
        trangThai: input.trang_thai,
        ...(input.trang_thai === 'hoan_thanh' ? { ngayKetThuc: ngay_viet_nam() } : {}),
        ...(dong ? {} : { ngayKetThuc: null }),
      },
      'du_an.doi_trang_thai',
      ctx,
    );
    const nhan = (tt: string | null) => (tt ? (nhan_enum('TT_DA', tt) ?? tt) : '');
    await this.ghiTraoDoi(
      tx,
      actor,
      id,
      `Đổi trạng thái: ${nhan(cur.trangThai)} → ${nhan(row.trangThai)}`,
    );
    if (row.trangThai === 'hoan_thanh') {
      await hoanThanhDonTheoDuAn(tx, this.audit, actor, row, ctx);
    }
    return this.view(tx, actor, row);
  }

  /** Sinh việc mẫu cho dự án chưa sinh (hệ cũ chạy lại là nhân đôi việc). */
  async generateTasks(
    tx: DbOrTx,
    actor: UserActor,
    id: string,
    version: number,
    ctx: RequestContext,
  ) {
    const cur = await this.khoa(actor, id, version, tx);
    await this.kiemSua(tx, actor, cur);
    if (cur.trangThai === 'huy' || cur.trangThai === 'hoan_thanh') {
      throw new ProblemError(409, 'du_an_da_dong', 'Dự án đã đóng.');
    }
    const [da] = await tx
      .select({ id: congViec.id })
      .from(congViec)
      .where(
        and(
          eq(congViec.duAnId, id),
          eq(congViec.mauCongViecCode, 'DA'),
          isNull(congViec.deletedAt),
        ),
      )
      .limit(1);
    if (da) {
      throw new ProblemError(409, 'da_sinh_viec', 'Dự án đã sinh việc theo mẫu.');
    }
    if (!(await this.sinhViec(tx, actor, cur, ctx))) {
      throw invalid('Loại dự án này chưa có bước mẫu.');
    }
    const row = await this.ghi(
      tx,
      actor,
      cur,
      cur.trangThai === 'moi' || !cur.trangThai ? { trangThai: 'dang_thuc_hien' } : {},
      'du_an.sinh_viec',
      ctx,
    );
    return this.view(tx, actor, row);
  }
}
