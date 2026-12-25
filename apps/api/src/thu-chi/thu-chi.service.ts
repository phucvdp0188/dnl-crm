/**
 * Sổ thu chi (menu 30). `Sales.js:tc_list_`, `tc_get_`, `tc_name_`, `tc_party_`, `tc_save_`, `tc_fix_`,
 * `tc_delete_`; quy tắc thuần ở `@dnl/domain` `thu-chi.ts`. Sổ chính là `fin.thanh_toan`: phiếu công nợ, phiếu
 * đơn hàng, đối tác, hoa hồng và phiếu khác là cùng một bảng, nên một khoản chỉ vào sổ một lần.
 *
 * Người có `DT_QL` thấy mọi phiếu; người chỉ có `CN_XEM` thấy phiếu của khách trong phạm vi (không thấy phiếu
 * đối tác, hoa hồng dù gắn khách), và nếu bị giới hạn mảng thì chỉ thấy phần thuộc mảng mình.
 */
import {
  chuan_doi_tuong,
  chuan_khoan_muc,
  chuan_ly_do,
  ghi_chu_sua_phieu,
  kiem_sua_phieu_don,
  KHOAN_MUC_DAI_TOI_DA,
  KHOAN_MUC_GOI_Y,
  KHOAN_MUC_HOA_HONG_GT,
  ngay_viet_nam,
  NHAN_NGUON_PHIEU,
  nguon_phieu,
  phan_bo_lai,
  quyen_tren_phieu,
  TEN_DOI_TUONG_DAI_TOI_DA,
  type NguonPhieu,
} from '@dnl/domain';
import { Inject, Injectable } from '@nestjs/common';
import { and, eq, ilike, inArray, isNotNull, isNull, or, sql, type SQL } from 'drizzle-orm';
import { z } from 'zod';
import { AuditService, type RequestContext } from '../audit/audit.service.js';
import { can, type UserActor } from '../auth/actor.js';
import { nextCode } from '../common/code-sequence.js';
import {
  invalid,
  KH_COLS,
  like,
  mangCuaActor,
  ngay,
  notFound,
  tenNguoiDung,
  text,
} from '../common/chung.js';
import { decodeCursor, pageQuery, paginate } from '../common/cursor.js';
import { chiNhanVien } from '../common/du-lieu.js';
import { ProblemError } from '../common/problem.js';
import { versionConflict } from '../common/version.js';
import { capNhatDaThu } from '../cong-no/cong-no-ghi.service.js';
import { dongBoSauGhiTien } from '../cong-no/rui-ro.service.js';
import { DB, type Db, type DbOrTx } from '../db/client.js';
import {
  congNo,
  deXuat,
  doiTac,
  donHang,
  hoaHong,
  khachHang,
  nguoiGioiThieu,
  phanBoThanhToan,
  roles,
  thanhToan,
  users,
} from '../db/schema/index.js';
import { mangCongNo, mangDonHang } from '../scope/mang-sql.js';
import { ScopeService } from '../scope/scope.service.js';
import { sanitize } from '../serialize/sanitize.js';
import { capNhatDon, phieuCuaDon } from '../sales/don-hang-ghi.js';
import { kiemThamChieuTep } from '../tep/tham-chieu.js';

const LOAI = z.enum(['thu', 'chi']);
const HINH_THUC = z.enum(['chuyen_khoan', 'tien_mat']);
const DOI_TUONG = z.enum(['khach_hang', 'doi_tac', 'nguoi_gioi_thieu', 'nhan_vien', 'khac']);
const soTien = z.number().int().min(1).max(999_999_999_999);

export const CashEntryQuery = z.object({
  loai: LOAI.optional(),
  doi_tuong: DOI_TUONG.optional(),
  ma_doi_tuong: z.string().trim().max(40).optional(),
  khach_hang_id: z.uuid().optional(),
  hinh_thuc: HINH_THUC.optional(),
  khoan_muc: z.string().trim().max(KHOAN_MUC_DAI_TOI_DA).optional(),
  tu: ngay.optional(),
  den: ngay.optional(),
  q: z.string().trim().max(100).optional(),
  ...pageQuery,
});

const THONG_TIN = {
  ngay: ngay,
  hinh_thuc: HINH_THUC.optional(),
  doi_tuong: DOI_TUONG.optional(),
  /** Mã khách, đối tác, người giới thiệu, nhân viên. */
  ma_doi_tuong: text(40),
  ten_doi_tuong: text(TEN_DOI_TUONG_DAI_TOI_DA),
  khoan_muc: text(KHOAN_MUC_DAI_TOI_DA),
  ghi_chu: text(1000),
};
export const CashEntryBody = z.strictObject({ loai: LOAI, so_tien: soTien, ...THONG_TIN });
export const CashEntryPatch = z.strictObject({
  loai: LOAI.optional(),
  so_tien: soTien.optional(),
  ...THONG_TIN,
  link_chung_tu: text(4000),
  /** Bắt buộc khi đổi số tiền hoặc ngày của phiếu thu gắn đơn, công nợ. */
  ly_do: text(300),
});
export const CashEntryCancel = z.strictObject({ ly_do: text(300) });

type Phieu = typeof thanhToan.$inferSelect;

const so = (v: string | null) => Number(v ?? 0);
const laKhach = (p: Pick<Phieu, 'doiTuong'>) => p.doiTuong === 'khach_hang' || p.doiTuong === null;

/** Chỉ số dòng phân bổ và bảng hoa hồng của từng phiếu, để biết chứng từ gốc. */
async function lienKet(tx: DbOrTx, ids: string[]) {
  const pb = ids.length
    ? await tx
        .select({
          thanhToanId: phanBoThanhToan.thanhToanId,
          stt: phanBoThanhToan.stt,
          congNoId: phanBoThanhToan.congNoId,
          congNoCode: phanBoThanhToan.congNoCode,
          soTien: phanBoThanhToan.soTien,
        })
        .from(phanBoThanhToan)
        .where(inArray(phanBoThanhToan.thanhToanId, ids))
        .orderBy(phanBoThanhToan.thanhToanId, phanBoThanhToan.stt)
    : [];
  const hh = ids.length
    ? await tx
        .select({ id: hoaHong.phieuChiId })
        .from(hoaHong)
        .where(and(inArray(hoaHong.phieuChiId, ids), isNull(hoaHong.deletedAt)))
    : [];
  return {
    phanBo: (id: string) => pb.filter((x) => x.thanhToanId === id),
    chiHoaHong: new Set(hh.map((x) => x.id)),
  };
}

function nguonCua(p: Phieu, coPhanBo: boolean, chiHoaHong: boolean): NguonPhieu | null {
  return nguon_phieu({
    co_don: !!p.donHangId,
    co_phan_bo: coPhanBo,
    khoan_muc: p.khoanMuc,
    doi_tuong: p.doiTuong,
    ghi_chu: p.ghiChu,
    nguon_cu: p.nguonCu,
    la_chi_hoa_hong: chiHoaHong,
  });
}

@Injectable()
export class ThuChiService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly scope: ScopeService,
    private readonly audit: AuditService,
  ) {}

  private xemHet(actor: UserActor) {
    return can(actor, 'DT_QL');
  }

  /** `tc_list_`: phiếu người gọi được thấy. */
  private phamVi(actor: UserActor): SQL {
    chiNhanVien(actor);
    const song = isNull(thanhToan.deletedAt);
    if (this.xemHet(actor)) return song;
    const mang = mangCuaActor(actor);
    const theoDon = mangDonHang(mang, actor.id);
    const theoCn = mangCongNo(mang);
    return and(
      song,
      or(eq(thanhToan.doiTuong, 'khach_hang'), isNull(thanhToan.doiTuong)),
      sql`${thanhToan.khoanMuc} is distinct from ${KHOAN_MUC_HOA_HONG_GT}`,
      isNotNull(thanhToan.khachHangId),
      this.scope.khachCondition(actor, sql`fin.thanh_toan.khach_hang_id`),
      theoDon
        ? sql`(fin.thanh_toan.don_hang_id is null or fin.thanh_toan.don_hang_id in
            (select sales.don_hang.id from sales.don_hang where ${theoDon}))`
        : undefined,
      theoCn
        ? sql`(not exists (select 1 from fin.phan_bo_thanh_toan pb where pb.thanh_toan_id = fin.thanh_toan.id)
            or exists (select 1 from fin.phan_bo_thanh_toan pb
              join fin.cong_no on fin.cong_no.id = pb.cong_no_id
              where pb.thanh_toan_id = fin.thanh_toan.id and ${theoCn}))`
        : undefined,
    )!;
  }

  private timKiem(q: string): SQL {
    const s = like(q);
    return or(
      ilike(thanhToan.code, s),
      ilike(thanhToan.ghiChu, s),
      ilike(thanhToan.khoanMuc, s),
      ilike(thanhToan.tenDoiTuong, s),
      ilike(thanhToan.maDoiTuong, s),
      sql`fin.thanh_toan.khach_hang_id in (select k.id from crm.khach_hang k
        where k.code ilike ${s} or k.ten_dn ilike ${s})`,
      sql`fin.thanh_toan.don_hang_id in (select d.id from sales.don_hang d where d.code ilike ${s})`,
      sql`(fin.thanh_toan.doi_tuong = 'doi_tac' and fin.thanh_toan.ma_doi_tuong in
        (select x.code from crm.doi_tac x where x.ten_dt ilike ${s}))`,
      sql`(fin.thanh_toan.doi_tuong = 'nguoi_gioi_thieu' and fin.thanh_toan.ma_doi_tuong in
        (select x.code from crm.nguoi_gioi_thieu x where x.ho_ten ilike ${s}))`,
      sql`(fin.thanh_toan.doi_tuong = 'nhan_vien' and fin.thanh_toan.ma_doi_tuong in
        (select x.code from sys.users x where x.ho_ten ilike ${s}))`,
    )!;
  }

  /** `tc_name_` cho cả trang, kèm mã đơn, nguồn và số tiền theo mảng. */
  private async views(tx: DbOrTx, actor: UserActor, rows: readonly Phieu[]) {
    const ids = rows.map((r) => r.id);
    const lk = await lienKet(tx, ids);
    const theoMa = (dt: string) => [
      ...new Set(rows.filter((r) => r.doiTuong === dt && r.maDoiTuong).map((r) => r.maDoiTuong!)),
    ];
    const idKh = [...new Set(rows.map((r) => r.khachHangId).filter((x): x is string => !!x))];
    const idDon = [...new Set(rows.map((r) => r.donHangId).filter((x): x is string => !!x))];
    const maDt = theoMa('doi_tac');
    const maNgt = theoMa('nguoi_gioi_thieu');
    const maNv = theoMa('nhan_vien');
    const kh = idKh.length
      ? await tx
          .select({ id: khachHang.id, ten: khachHang.tenDn })
          .from(khachHang)
          .where(inArray(khachHang.id, idKh))
      : [];
    const don = idDon.length
      ? await tx
          .select({ id: donHang.id, code: donHang.code })
          .from(donHang)
          .where(inArray(donHang.id, idDon))
      : [];
    const dt = maDt.length
      ? await tx
          .select({ code: doiTac.code, ten: doiTac.tenDt })
          .from(doiTac)
          .where(inArray(doiTac.code, maDt))
      : [];
    const ngt = maNgt.length
      ? await tx
          .select({ code: nguoiGioiThieu.code, ten: nguoiGioiThieu.hoTen })
          .from(nguoiGioiThieu)
          .where(inArray(nguoiGioiThieu.code, maNgt))
      : [];
    const nv = maNv.length
      ? await tx
          .select({ code: users.code, ten: users.hoTen })
          .from(users)
          .where(inArray(users.code, maNv))
      : [];
    const tenNv = await tenNguoiDung(
      tx,
      rows.map((r) => r.nguoiThu),
    );

    // Người bị giới hạn mảng (không có DT_QL) chỉ thấy phần phân bổ thuộc mảng mình.
    const mang = this.xemHet(actor) ? null : mangCuaActor(actor);
    const theoCn = mangCongNo(mang);
    const phanCuaMinh = new Map<string, number>();
    if (theoCn && ids.length) {
      const phan = await tx
        .select({
          id: phanBoThanhToan.thanhToanId,
          tong: sql<string>`coalesce(sum(${phanBoThanhToan.soTien}), 0)`,
        })
        .from(phanBoThanhToan)
        .innerJoin(congNo, eq(congNo.id, phanBoThanhToan.congNoId))
        .where(and(inArray(phanBoThanhToan.thanhToanId, ids), theoCn))
        .groupBy(phanBoThanhToan.thanhToanId);
      for (const p of phan) phanCuaMinh.set(p.id, Number(p.tong));
    }

    return rows.map((r) => {
      const nguon = nguonCua(r, lk.phanBo(r.id).length > 0, lk.chiHoaHong.has(r.id));
      const doiTuong = r.doiTuong ?? 'khach_hang';
      const tim = (ds: { code: string; ten: string | null }[]) =>
        ds.find((x) => x.code === r.maDoiTuong)?.ten ?? r.maDoiTuong;
      const ten =
        doiTuong === 'khach_hang'
          ? (kh.find((k) => k.id === r.khachHangId)?.ten ?? r.maDoiTuong)
          : doiTuong === 'doi_tac'
            ? tim(dt)
            : doiTuong === 'nguoi_gioi_thieu'
              ? tim(ngt)
              : doiTuong === 'nhan_vien'
                ? tim(nv)
                : r.tenDoiTuong;
      return {
        id: r.id,
        code: r.code,
        version: r.version,
        loai: r.loai ?? 'thu',
        ngay_tt: r.ngayTt,
        so_tien: theoCn && lk.phanBo(r.id).length ? (phanCuaMinh.get(r.id) ?? 0) : so(r.soTien),
        hinh_thuc: r.hinhThuc,
        doi_tuong: doiTuong,
        ma_doi_tuong: r.maDoiTuong,
        ten_doi_tuong: ten ?? null,
        khach_hang_id: r.khachHangId,
        khoan_muc: r.khoanMuc,
        ghi_chu: r.ghiChu,
        link_chung_tu: r.linkChungTu,
        don_hang_id: r.donHangId,
        ma_don: don.find((d) => d.id === r.donHangId)?.code ?? null,
        nguoi_thu: r.nguoiThu,
        ten_nguoi_thu: tenNv(r.nguoiThu),
        nguon,
        nhan_nguon: nguon ? NHAN_NGUON_PHIEU[nguon] : null,
        created_at: r.createdAt.toISOString(),
      };
    });
  }

  async list(actor: UserActor, query: z.infer<typeof CashEntryQuery>) {
    const where = and(
      this.phamVi(actor),
      query.loai ? eq(thanhToan.loai, query.loai) : undefined,
      query.doi_tuong
        ? query.doi_tuong === 'khach_hang'
          ? or(eq(thanhToan.doiTuong, 'khach_hang'), isNull(thanhToan.doiTuong))
          : eq(thanhToan.doiTuong, query.doi_tuong)
        : undefined,
      query.ma_doi_tuong ? eq(thanhToan.maDoiTuong, query.ma_doi_tuong) : undefined,
      query.khach_hang_id ? eq(thanhToan.khachHangId, query.khach_hang_id) : undefined,
      query.hinh_thuc ? eq(thanhToan.hinhThuc, query.hinh_thuc) : undefined,
      query.khoan_muc ? eq(thanhToan.khoanMuc, query.khoan_muc) : undefined,
      query.tu ? sql`${thanhToan.ngayTt} >= ${query.tu}::date` : undefined,
      query.den ? sql`${thanhToan.ngayTt} <= ${query.den}::date` : undefined,
      query.q ? this.timKiem(query.q) : undefined,
    );
    // Mới nhất trước theo (ngày, mã); cursor là mã dòng cuối trang trước.
    const sau = decodeCursor(query.cursor);
    const ngayXep = sql`coalesce(${thanhToan.ngayTt}, '0001-01-01'::date)`;
    const rows = await this.db
      .select()
      .from(thanhToan)
      .where(
        and(
          where,
          sau
            ? sql`(${ngayXep}, length(${thanhToan.code}), ${thanhToan.code}) <
                (select coalesce(t.ngay_tt, '0001-01-01'::date), length(t.code), t.code
                 from fin.thanh_toan t where t.code = ${sau})`
            : undefined,
        ),
      )
      .orderBy(
        sql`${ngayXep} desc`,
        sql`length(${thanhToan.code}) desc`,
        sql`${thanhToan.code} desc`,
      )
      .limit(query.limit + 1);
    const page = paginate(rows, query.limit);
    const [tong] = await this.db
      .select({
        so_phieu: sql<number>`count(*)::int`,
        thu: sql<string>`coalesce(sum(${thanhToan.soTien}) filter (where ${thanhToan.loai} is distinct from 'chi'), 0)`,
        chi: sql<string>`coalesce(sum(${thanhToan.soTien}) filter (where ${thanhToan.loai} = 'chi'), 0)`,
      })
      .from(thanhToan)
      .where(where);
    // Người giới hạn mảng không nhận tổng: phiếu gộp có phần của mảng kia.
    const anTong = !this.xemHet(actor) && !!mangCuaActor(actor);
    const thu = Number(tong!.thu);
    const chi = Number(tong!.chi);
    return {
      rows: sanitize(actor, 'thanh_toan', await this.views(this.db, actor, page.rows)),
      next_cursor: page.next_cursor,
      tong: {
        so_phieu: tong!.so_phieu,
        thu: anTong ? null : thu,
        chi: anTong ? null : chi,
        ton: anTong ? null : thu - chi,
      },
    };
  }

  /** Khoản mục gợi ý và đã dùng (`tc_get_`, `AppSales.html:TC_KM`). */
  async options(actor: UserActor) {
    const daDung = await this.db
      .selectDistinct({ km: thanhToan.khoanMuc })
      .from(thanhToan)
      .where(and(this.phamVi(actor), isNotNull(thanhToan.khoanMuc)))
      .orderBy(thanhToan.khoanMuc)
      .limit(100);
    const km = [...KHOAN_MUC_GOI_Y, ...daDung.map((x) => x.km!)].filter(
      (x) => x !== KHOAN_MUC_HOA_HONG_GT,
    );
    return { khoan_muc: [...new Set(km)] };
  }

  private async tim(tx: DbOrTx, actor: UserActor, id: string, lock = false): Promise<Phieu> {
    const q = tx
      .select()
      .from(thanhToan)
      .where(and(eq(thanhToan.id, id), this.phamVi(actor)));
    const [row] = await (lock ? q.for('update') : q);
    if (!row) throw notFound('Không tìm thấy phiếu hoặc bạn không có quyền.');
    return row;
  }

  private async chiTiet(tx: DbOrTx, actor: UserActor, p: Phieu) {
    const [view] = await this.views(tx, actor, [p]);
    const lk = await lienKet(tx, [p.id]);
    const quyen = quyen_tren_phieu(view!.nguon, !!p.donHangId);
    const sua = this.xemHet(actor);
    const theoCn = mangCongNo(sua ? null : mangCuaActor(actor));
    const phanBo = lk.phanBo(p.id);
    const idCn = phanBo.map((x) => x.congNoId).filter((x): x is string => !!x);
    const cn = idCn.length
      ? await tx
          .select({ id: congNo.id, ky: congNo.ky })
          .from(congNo)
          .where(and(inArray(congNo.id, idCn), theoCn))
      : [];
    const [dx] = await tx
      .select({ id: deXuat.id, code: deXuat.code })
      .from(deXuat)
      .where(or(eq(deXuat.phieuChiId, p.id), eq(deXuat.phieuThuId, p.id)));
    return {
      ...sanitize(actor, 'thanh_toan', view!),
      de_xuat: dx ?? null,
      muc_sua: sua ? quyen.muc_sua : null,
      duoc_huy: sua && quyen.duoc_huy,
      can_ly_do: sua && quyen.can_ly_do,
      phan_bo: phanBo
        .filter((x) => !theoCn || cn.some((c) => c.id === x.congNoId))
        .map((x) => ({
          cong_no_id: x.congNoId,
          code: x.congNoCode,
          ky: cn.find((c) => c.id === x.congNoId)?.ky ?? null,
          so_tien: so(x.soTien),
        })),
    };
  }

  async get(actor: UserActor, id: string, tx: DbOrTx = this.db) {
    return this.chiTiet(tx, actor, await this.tim(tx, actor, id));
  }

  /** `tc_party_`: đối tượng phải tồn tại; khách phải trong phạm vi của người lập. */
  private async doiTuong(
    tx: DbOrTx,
    actor: UserActor,
    input: { doi_tuong?: string; ma_doi_tuong?: string | null; ten_doi_tuong?: string | null },
  ) {
    const d = chuan_doi_tuong(input);
    let khachHangId: string | null = null;
    const ma = d.ma_doi_tuong;
    if (d.doi_tuong === 'khach_hang') {
      const [k] = await tx
        .select({ id: khachHang.id })
        .from(khachHang)
        .where(and(eq(khachHang.code, ma!), isNull(khachHang.deletedAt)));
      if (!k) throw invalid('Không tìm thấy khách hàng.');
      await this.scope.assertCustomer(actor, khachHang, KH_COLS, k.id, tx);
      khachHangId = k.id;
    } else if (d.doi_tuong === 'doi_tac') {
      const [x] = await tx
        .select({ id: doiTac.id })
        .from(doiTac)
        .where(and(eq(doiTac.code, ma!), isNull(doiTac.deletedAt)));
      if (!x) throw invalid('Không tìm thấy đối tác.');
    } else if (d.doi_tuong === 'nguoi_gioi_thieu') {
      const [x] = await tx
        .select({ id: nguoiGioiThieu.id })
        .from(nguoiGioiThieu)
        .where(and(eq(nguoiGioiThieu.code, ma!), isNull(nguoiGioiThieu.deletedAt)));
      if (!x) throw invalid('Không tìm thấy người giới thiệu.');
    } else if (d.doi_tuong === 'nhan_vien') {
      const [x] = await tx
        .select({ id: users.id })
        .from(users)
        .innerJoin(roles, eq(roles.id, users.roleId))
        .where(and(eq(users.code, ma!), isNull(users.deletedAt), eq(roles.actorType, 'staff')));
      if (!x) throw invalid('Không tìm thấy nhân viên.');
    }
    return {
      doiTuong: d.doi_tuong,
      maDoiTuong: d.ma_doi_tuong,
      tenDoiTuong: d.ten_doi_tuong,
      khachHangId,
    };
  }

  private ngayPhieu(v: string | null | undefined): string {
    const homNay = ngay_viet_nam();
    if (v && v > homNay) throw invalid('Ngày phiếu ở tương lai.');
    return v ?? homNay;
  }

  /** `tc_save_` phần tạo: phiếu thu, chi khác. */
  async create(
    tx: DbOrTx,
    actor: UserActor,
    input: z.infer<typeof CashEntryBody>,
    ctx: RequestContext,
  ) {
    chiNhanVien(actor);
    const dt = await this.doiTuong(tx, actor, input);
    const [row] = await tx
      .insert(thanhToan)
      .values({
        ...dt,
        code: await nextCode(tx, 'fin.thanh_toan'),
        loai: input.loai,
        ngayTt: this.ngayPhieu(input.ngay),
        soTien: String(input.so_tien),
        hinhThuc: input.hinh_thuc ?? 'chuyen_khoan',
        khoanMuc: chuan_khoan_muc(input.khoan_muc ?? null),
        ghiChu: input.ghi_chu ?? null,
        nguoiThu: actor.id,
        createdBy: actor.id,
        updatedBy: actor.id,
      })
      .returning();
    await this.audit.record(
      {
        actor,
        action: `thanh_toan.lap_phieu_${input.loai}`,
        entity: 'fin.thanh_toan',
        entityId: row!.id,
        after: row,
        ctx,
      },
      tx,
    );
    return this.chiTiet(tx, actor, row!);
  }

  /**
   * Khóa chứng từ gốc rồi khóa phiếu (cùng thứ tự với lúc thu tiền), và kiểm khách của chứng từ trong phạm vi,
   * mảng của người sửa (`assertCustomer_`, `mang_assert_`).
   */
  private async khoa(tx: DbOrTx, actor: UserActor, id: string, version: number) {
    const truoc = await this.tim(tx, actor, id);
    const [don] = truoc.donHangId
      ? await tx.select().from(donHang).where(eq(donHang.id, truoc.donHangId)).for('update')
      : [];
    const pb = (await lienKet(tx, [id])).phanBo(id);
    const idCn = pb.map((x) => x.congNoId).filter((x): x is string => !!x);
    const cn = idCn.length
      ? await tx
          .select()
          .from(congNo)
          .where(inArray(congNo.id, idCn))
          .orderBy(congNo.id)
          .for('update')
      : [];
    const cur = await this.tim(tx, actor, id, true);
    if (cur.version !== version) throw versionConflict();
    const lk = await lienKet(tx, [id]);
    const nguon = nguonCua(cur, lk.phanBo(id).length > 0, lk.chiHoaHong.has(id));
    const quyen = quyen_tren_phieu(nguon, !!cur.donHangId);
    if (don?.khachHangId && (nguon === 'don_hang' || nguon === 'hoa_hong_ncc')) {
      await this.scope.assertCustomer(actor, khachHang, KH_COLS, don.khachHangId, tx);
    }
    if (nguon === 'cong_no') {
      for (const khach of new Set(cn.map((c) => c.khachHangId))) {
        await this.scope.assertCustomer(actor, khachHang, KH_COLS, khach, tx);
      }
      const theoCn = mangCongNo(mangCuaActor(actor));
      if (theoCn && idCn.length) {
        const thay = await tx
          .select({ id: congNo.id })
          .from(congNo)
          .where(and(inArray(congNo.id, idCn), theoCn));
        if (thay.length !== cn.length) {
          throw new ProblemError(403, 'out_of_scope', 'Phiếu có khoản công nợ thuộc mảng khác.');
        }
      }
    }
    return { cur, don, cn, phanBo: lk.phanBo(id), nguon, quyen };
  }

  private async ghiLai(
    tx: DbOrTx,
    actor: UserActor,
    cur: Phieu,
    patch: Partial<typeof thanhToan.$inferInsert>,
    action: string,
    ctx: RequestContext,
    them: Record<string, unknown> = {},
  ) {
    const [row] = await tx
      .update(thanhToan)
      .set({ ...patch, version: cur.version + 1, updatedAt: new Date(), updatedBy: actor.id })
      .where(eq(thanhToan.id, cur.id))
      .returning();
    await this.audit.record(
      {
        actor,
        action,
        entity: 'fin.thanh_toan',
        entityId: cur.id,
        before: cur,
        after: { ...row, ...them },
        ctx,
      },
      tx,
    );
    return row!;
  }

  private async tinhLaiCongNo(
    tx: DbOrTx,
    actor: UserActor,
    cn: readonly (typeof congNo.$inferSelect)[],
    ctx: RequestContext,
  ) {
    if (!cn.length) return;
    await capNhatDaThu(tx, cn, actor.id);
    for (const khach of new Set(cn.map((c) => c.khachHangId))) {
      await dongBoSauGhiTien(tx, this.audit, actor, khach, ctx);
    }
  }

  /** `tc_save_` phần sửa và `tc_fix_`: trường được đổi theo chứng từ gốc của phiếu. */
  async update(
    actor: UserActor,
    id: string,
    version: number,
    input: z.infer<typeof CashEntryPatch>,
    ctx: RequestContext,
  ) {
    return this.db.transaction(async (tx) => {
      const { cur, don, cn, phanBo, nguon, quyen } = await this.khoa(tx, actor, id, version);
      const loaiCu = (cur.loai ?? 'thu') as 'thu' | 'chi';
      const doiTuongCu = cur.doiTuong ?? 'khach_hang';

      const loai = input.loai ?? loaiCu;
      const tienCu = so(cur.soTien);
      const tienMoi = input.so_tien ?? tienCu;
      const ngayMoi = input.ngay ?? cur.ngayTt;
      const doiLoai = loai !== loaiCu;
      const doiTien = tienMoi !== tienCu;
      const doiNgay = ngayMoi !== cur.ngayTt;
      const doiDoiTuong =
        (input.doi_tuong !== undefined && input.doi_tuong !== doiTuongCu) ||
        (input.ma_doi_tuong !== undefined && input.ma_doi_tuong !== cur.maDoiTuong) ||
        (input.ten_doi_tuong !== undefined && input.ten_doi_tuong !== cur.tenDoiTuong);

      const khoaTruong =
        (quyen.muc_sua === 'tien' && (doiLoai || doiDoiTuong)) ||
        (quyen.muc_sua === 'ghi_chu' && (doiLoai || doiDoiTuong || doiTien || doiNgay));
      if (khoaTruong) {
        throw new ProblemError(
          409,
          'phieu_khoa_truong',
          `Phiếu thuộc ${NHAN_NGUON_PHIEU[nguon!].toLowerCase()}: sửa số tiền, đối tượng tại chứng từ gốc.`,
        );
      }
      if (doiNgay) this.ngayPhieu(ngayMoi);

      const patch: Partial<typeof thanhToan.$inferInsert> = {
        loai,
        soTien: String(tienMoi),
        ngayTt: ngayMoi,
        ...(input.hinh_thuc ? { hinhThuc: input.hinh_thuc } : {}),
        ...(doiDoiTuong
          ? await this.doiTuong(tx, actor, {
              doi_tuong: input.doi_tuong ?? doiTuongCu,
              ma_doi_tuong: input.ma_doi_tuong !== undefined ? input.ma_doi_tuong : cur.maDoiTuong,
              ten_doi_tuong:
                input.ten_doi_tuong !== undefined ? input.ten_doi_tuong : cur.tenDoiTuong,
            })
          : {}),
        ...(input.khoan_muc !== undefined
          ? { khoanMuc: chuan_khoan_muc(input.khoan_muc, cur.khoanMuc) }
          : {}),
        ...(input.ghi_chu !== undefined ? { ghiChu: input.ghi_chu } : {}),
        ...(input.link_chung_tu !== undefined ? { linkChungTu: input.link_chung_tu } : {}),
      };
      if (quyen.muc_sua !== 'du' && cur.khoanMuc === KHOAN_MUC_HOA_HONG_GT) {
        delete patch.khoanMuc;
      }
      if (input.link_chung_tu) {
        const cu = new Set((cur.linkChungTu ?? '').split('\n').map((x) => x.trim()));
        const moi = input.link_chung_tu.split('\n').filter((x) => !cu.has(x.trim()));
        await kiemThamChieuTep(tx, 'thu_chi', id, [moi.join('\n')]);
      }

      if (quyen.muc_sua === 'tien' && (doiTien || doiNgay)) {
        patch.ghiChu = ghi_chu_sua_phieu({
          ghi_chu: patch.ghiChu !== undefined ? patch.ghiChu : cur.ghiChu,
          luc: new Date().toLocaleString('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' }).slice(0, 16),
          nguoi: (await tenNguoiDung(tx, [actor.id]))(actor.id) ?? '',
          tien_cu: tienCu,
          tien_moi: tienMoi,
          ngay_cu: cur.ngayTt,
          ngay_moi: ngayMoi,
          ly_do: input.ly_do ?? null,
        });
      }

      if (nguon === 'don_hang' && doiTien && don && laKhach(cur)) {
        const phieu = await phieuCuaDon(tx, don.id);
        kiem_sua_phieu_don({
          loai: loaiCu,
          da_thu: phieu.da_thu,
          tong_tien: so(don.tongTien),
          cu: tienCu,
          moi: tienMoi,
        });
      }

      // `tc_fix_` công nợ: hoàn phân bổ cũ, phân bổ số mới vào đúng các dòng trong phiếu.
      let phanBoMoi: { cong_no_id: string; so_tien: number }[] | null = null;
      if (nguon === 'cong_no' && doiTien && loaiCu === 'thu') {
        const dong = phanBo.flatMap((p) => {
          const c = cn.find((x) => x.id === p.congNoId);
          return c ? [{ id: c.id, tien_cu: so(p.soTien), con_lai: so(c.conLai) }] : [];
        });
        phanBoMoi = phan_bo_lai(dong, tienMoi).map((x) => ({
          cong_no_id: x.id,
          so_tien: x.so_tien,
        }));
        await tx.delete(phanBoThanhToan).where(eq(phanBoThanhToan.thanhToanId, id));
        await tx.insert(phanBoThanhToan).values(
          phanBoMoi.map((x, i) => ({
            thanhToanId: id,
            stt: i + 1,
            congNoId: x.cong_no_id,
            congNoCode: cn.find((c) => c.id === x.cong_no_id)!.code,
            soTien: String(x.so_tien),
          })),
        );
      }

      const row = await this.ghiLai(tx, actor, cur, patch, 'thanh_toan.sua', ctx, {
        ...(phanBoMoi ? { phan_bo_cu: phanBo, phan_bo: phanBoMoi } : {}),
      });
      if (doiTien && don && nguon === 'don_hang') {
        await capNhatDon(tx, this.audit, { actor, cur: don, action: 'don_hang.sua_phieu', ctx });
      }
      if (phanBoMoi) await this.tinhLaiCongNo(tx, actor, cn, ctx);
      return this.chiTiet(tx, actor, row);
    });
  }

  /** `tc_delete_`: hủy phiếu (xóa mềm), tính lại đơn hoặc công nợ. */
  async cancel(
    tx: DbOrTx,
    actor: UserActor,
    id: string,
    version: number,
    input: z.infer<typeof CashEntryCancel>,
    ctx: RequestContext,
  ) {
    const { cur, don, cn, nguon, quyen } = await this.khoa(tx, actor, id, version);
    if (!quyen.duoc_huy) {
      throw new ProblemError(
        409,
        'khong_huy_duoc',
        `Phiếu gắn với ${NHAN_NGUON_PHIEU[nguon!].toLowerCase()}: hủy hoặc hoàn tiền tại chứng từ gốc.`,
      );
    }
    const lyDo = quyen.can_ly_do ? chuan_ly_do(input.ly_do) : (input.ly_do ?? null);
    if (nguon === 'don_hang' && don && laKhach(cur)) {
      const phieu = await phieuCuaDon(tx, don.id);
      kiem_sua_phieu_don({
        loai: (cur.loai ?? 'thu') as 'thu' | 'chi',
        da_thu: phieu.da_thu,
        tong_tien: so(don.tongTien),
        cu: so(cur.soTien),
        moi: 0,
      });
    }
    await this.ghiLai(tx, actor, cur, { deletedAt: new Date() }, 'thanh_toan.huy', ctx, {
      ly_do: lyDo,
    });
    if (don) {
      await capNhatDon(tx, this.audit, { actor, cur: don, action: 'don_hang.huy_phieu', ctx });
    }
    await this.tinhLaiCongNo(tx, actor, cn, ctx);
    return { id, code: cur.code, da_huy: true };
  }

  /** Bản ghi đích của file chứng từ (`tep.service`): file sổ thu chi không gắn khách. */
  async choTep(tx: DbOrTx, actor: UserActor, id: string) {
    await this.tim(tx, actor, id);
    return { khach_hang_id: null, khong_tai: null };
  }
}
