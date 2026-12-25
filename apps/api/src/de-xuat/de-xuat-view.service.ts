/** Đọc đề xuất: danh sách theo hộp, chi tiết, tạm ứng còn dư (`Workflow.js:dx_list_`, `dx_get_`). */
import { can_chi_tien, con_du_tam_ung, duoc_rut, type TrangThaiDeXuat } from '@dnl/domain';
import { Inject, Injectable } from '@nestjs/common';
import { and, eq, ilike, inArray, isNull, or, sql, type SQL } from 'drizzle-orm';
import { z } from 'zod';
import { can, type UserActor } from '../auth/actor.js';
import { like, ngay, tenNguoiDung } from '../common/chung.js';
import { decodeCursor, pageQuery, paginate } from '../common/cursor.js';
import { chiNhanVien } from '../common/du-lieu.js';
import { DB, type Db, type DbOrTx } from '../db/client.js';
import { congNo, deXuat, khachHang, loaiDeXuat, thanhToan } from '../db/schema/index.js';
import { ScopeService } from '../scope/scope.service.js';
import { timDeXuat, type DeXuat } from './de-xuat-chung.js';
import { loaiView } from './loai-de-xuat.service.js';

export const HOP = ['cho', 'gui', 'xuly', 'chi', 'tat'] as const;

export const RequestQuery = z.object({
  hop: z.enum(HOP).optional(),
  trang_thai: z
    .enum(['cho_duyet', 'can_bo_sung', 'da_duyet', 'da_chi', 'tu_choi', 'da_huy'])
    .optional(),
  loai_id: z.uuid().optional(),
  nguoi_tao: z.uuid().optional(),
  khach_hang_id: z.uuid().optional(),
  tu: ngay.optional(),
  den: ngay.optional(),
  q: z.string().trim().max(100).optional(),
  ...pageQuery,
});

export const AdvanceQuery = z.object({ nguoi_tao: z.uuid().optional() });

const so = (v: string | null) => (v === null ? null : Number(v));

const canChiSql = sql`${deXuat.trangThai} = 'da_duyet' and ${deXuat.canChi} and coalesce(${deXuat.soTien}, 0) > 0`;

/** Phần đã trừ và đã thu lại của từng phiếu tạm ứng, chỉ tính hoàn ứng đã chi. */
export async function quyetToanCua(tx: DbOrTx, ids: readonly string[]) {
  const rows = ids.length
    ? await tx
        .select({
          tamUngId: deXuat.tamUngId,
          tru: deXuat.soTruTamUng,
          thu: deXuat.soThuTamUng,
        })
        .from(deXuat)
        .where(
          and(
            inArray(deXuat.tamUngId, [...ids]),
            eq(deXuat.trangThai, 'da_chi'),
            isNull(deXuat.deletedAt),
          ),
        )
    : [];
  return (id: string) =>
    rows
      .filter((r) => r.tamUngId === id)
      .map((r) => ({ tru: Number(r.tru ?? 0), thu: Number(r.thu ?? 0) }));
}

@Injectable()
export class DeXuatViewService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly scope: ScopeService,
  ) {}

  /** Điều kiện của từng hộp, như `dx_list_.H`. */
  private hop(actor: UserActor): Record<(typeof HOP)[number], SQL> {
    const me = actor.id;
    const xemTat = can(actor, 'DX_XEM') || actor.roleCode === 'AD';
    return {
      cho: sql`${deXuat.trangThai} = 'cho_duyet' and ${me}::uuid = any(${deXuat.nguoiDuyet})`,
      gui: sql`${deXuat.nguoiTao} = ${me}::uuid`,
      xuly: sql`${deXuat.nguoiTao} is distinct from ${me}::uuid and (
        ${deXuat.buoc} @> ${JSON.stringify([{ by: me }])}::jsonb
        or ${deXuat.buoc} @> ${JSON.stringify([{ fw: [{ from: me }] }])}::jsonb)`,
      chi: can(actor, 'DX_CHI') ? canChiSql : sql`false`,
      tat: !xemTat
        ? sql`false`
        : actor.roleCode === 'AD'
          ? sql`true`
          : sql`${deXuat.nguoiTao} in (${this.scope.usersInScope(actor)})`,
    };
  }

  async list(actor: UserActor, query: z.infer<typeof RequestQuery>) {
    chiNhanVien(actor);
    const H = this.hop(actor);
    const song = isNull(deXuat.deletedAt);
    const [dem] = await this.db
      .select({
        cho: sql<number>`count(*) filter (where ${H.cho})::int`,
        gui: sql<number>`count(*) filter (where ${H.gui})::int`,
        xuly: sql<number>`count(*) filter (where ${H.xuly})::int`,
        chi: sql<number>`count(*) filter (where ${H.chi})::int`,
        tat: sql<number>`count(*) filter (where ${H.tat})::int`,
      })
      .from(deXuat)
      .where(song);
    const hop = query.hop ?? (dem!.cho ? 'cho' : 'gui');
    const s = query.q ? like(query.q) : null;
    const where = and(
      song,
      H[hop],
      query.trang_thai ? eq(deXuat.trangThai, query.trang_thai) : undefined,
      query.loai_id ? eq(deXuat.loaiId, query.loai_id) : undefined,
      query.nguoi_tao ? eq(deXuat.nguoiTao, query.nguoi_tao) : undefined,
      query.khach_hang_id ? eq(deXuat.khachHangId, query.khach_hang_id) : undefined,
      query.tu
        ? sql`(${deXuat.ngayGui} at time zone 'Asia/Ho_Chi_Minh')::date >= ${query.tu}::date`
        : undefined,
      query.den
        ? sql`(${deXuat.ngayGui} at time zone 'Asia/Ho_Chi_Minh')::date <= ${query.den}::date`
        : undefined,
      s
        ? or(
            ilike(deXuat.code, s),
            ilike(deXuat.tieuDe, s),
            ilike(deXuat.tenLoai, s),
            sql`${deXuat.nguoiTao} in (select u.id from sys.users u where u.ho_ten ilike ${s})`,
            sql`${deXuat.khachHangId} in (select k.id from crm.khach_hang k
              where k.code ilike ${s} or k.ten_dn ilike ${s})`,
          )
        : undefined,
    );
    // Hộp việc cần làm: cũ nhất trước; còn lại mới nhất trước.
    const cuTruoc = hop === 'cho' || hop === 'chi';
    const sau = decodeCursor(query.cursor);
    const khoa = sql`(length(${deXuat.code}), ${deXuat.code})`;
    const moc = sau ? sql`(length(${sau}::text), ${sau}::text)` : null;
    const rows = await this.db
      .select()
      .from(deXuat)
      .where(
        and(where, moc ? (cuTruoc ? sql`${khoa} > ${moc}` : sql`${khoa} < ${moc}`) : undefined),
      )
      .orderBy(
        ...(cuTruoc
          ? [sql`length(${deXuat.code})`, sql`${deXuat.code}`]
          : [sql`length(${deXuat.code}) desc`, sql`${deXuat.code} desc`]),
      )
      .limit(query.limit + 1);
    const page = paginate(rows, query.limit);
    const [tong] = await this.db
      .select({
        so_de_xuat: sql<number>`count(*)::int`,
        so_tien: sql<string>`coalesce(sum(${deXuat.soTien}), 0)`,
      })
      .from(deXuat)
      .where(where);
    return {
      hop,
      dem: dem!,
      rows: await this.rows(this.db, page.rows),
      next_cursor: page.next_cursor,
      tong: { so_de_xuat: tong!.so_de_xuat, so_tien: Number(tong!.so_tien) },
    };
  }

  /** Dòng tóm tắt (`dx_view_` bản ngắn). */
  private async rows(tx: DbOrTx, ds: readonly DeXuat[]) {
    const ten = await tenNguoiDung(
      tx,
      ds.flatMap((d) => [d.nguoiTao, ...d.nguoiDuyet]),
    );
    const idKh = [...new Set(ds.map((d) => d.khachHangId).filter((x): x is string => !!x))];
    const kh = idKh.length
      ? await tx
          .select({ id: khachHang.id, ten: khachHang.tenDn })
          .from(khachHang)
          .where(inArray(khachHang.id, idKh))
      : [];
    const idLoai = [...new Set(ds.map((d) => d.loaiId))];
    const loai = idLoai.length
      ? await tx
          .select({ id: loaiDeXuat.id, icon: loaiDeXuat.icon })
          .from(loaiDeXuat)
          .where(inArray(loaiDeXuat.id, idLoai))
      : [];
    return ds.map((d) => ({
      id: d.id,
      code: d.code,
      version: d.version,
      loai_id: d.loaiId,
      ten_loai: d.tenLoai,
      icon: loai.find((l) => l.id === d.loaiId)?.icon ?? null,
      tieu_de: d.tieuDe,
      nguoi_tao: d.nguoiTao,
      ten_nguoi_tao: ten(d.nguoiTao),
      ngay_gui: d.ngayGui?.toISOString() ?? null,
      so_tien: so(d.soTien),
      khach_hang_id: d.khachHangId,
      ten_khach: kh.find((k) => k.id === d.khachHangId)?.ten ?? null,
      tu_ngay: d.tuNgay,
      den_ngay: d.denNgay,
      trang_thai: d.trangThai as TrangThaiDeXuat,
      ngay_xong: d.ngayXong?.toISOString() ?? null,
      nguoi_duyet: d.nguoiDuyet,
      ten_nguoi_duyet: d.nguoiDuyet.map((u) => ten(u) ?? ''),
    }));
  }

  /** Chi tiết kèm quyền của người gọi. Không kiểm quyền xem: phía gọi đã kiểm. */
  async chiTiet(tx: DbOrTx, actor: UserActor, d: DeXuat) {
    const [dong] = await this.rows(tx, [d]);
    const [loai] = await tx.select().from(loaiDeXuat).where(eq(loaiDeXuat.id, d.loaiId));
    const nguoiTrongBuoc = d.buoc.flatMap((s) => [
      ...s.nguoi,
      s.by ?? null,
      ...(s.fw ?? []).flatMap((f) => [f.from, f.to]),
    ]);
    const truong = loai!.truong;
    const giaTri = (type: string) =>
      truong
        .filter((f) => f.type === type)
        .map((f) => String(d.duLieu[f.k] ?? ''))
        .filter((v) => z.uuid().safeParse(v).success);
    const ten = await tenNguoiDung(tx, [...nguoiTrongBuoc, ...giaTri('user')]);
    const idKh = giaTri('kh');
    const kh = idKh.length
      ? await tx
          .select({ id: khachHang.id, ten: khachHang.tenDn })
          .from(khachHang)
          .where(inArray(khachHang.id, idKh))
      : [];
    const [cn] = d.congNoId ? await tx.select().from(congNo).where(eq(congNo.id, d.congNoId)) : [];
    const idPhieu = [d.phieuChiId, d.phieuThuId].filter((x): x is string => !!x);
    const phieu = idPhieu.length
      ? await tx.select().from(thanhToan).where(inArray(thanhToan.id, idPhieu))
      : [];
    const phieuView = (id: string | null) => {
      const p = phieu.find((x) => x.id === id);
      return p
        ? { id: p.id, code: p.code, so_tien: Number(p.soTien ?? 0), ngay_tt: p.ngayTt }
        : null;
    };
    const [tamUng] = d.tamUngId
      ? await tx
          .select({ id: deXuat.id, code: deXuat.code, soTien: deXuat.soTien })
          .from(deXuat)
          .where(eq(deXuat.id, d.tamUngId))
      : [];
    const laTamUng = d.vaiTamUng === 'tam_ung' && d.trangThai === 'da_chi';
    const quyetToan = laTamUng ? await quyetToanCua(tx, [d.id]) : null;

    const trangThai = d.trangThai as TrangThaiDeXuat;
    const soTien = so(d.soTien);
    const cuaToi = d.nguoiTao === actor.id;
    const chiTien = can(actor, 'DX_CHI');
    const choChi = can_chi_tien({ can_chi: d.canChi, so_tien: soTien, trang_thai: trangThai });
    const rut = duoc_rut(
      {
        trang_thai: trangThai,
        che_do: d.cheDo as never,
        nguoi_tao: d.nguoiTao ?? '',
        buoc: d.buoc,
      },
      actor.id,
    );
    return {
      ...dong!,
      che_do: d.cheDo,
      chi_ho: d.chiHo,
      can_chi: d.canChi,
      vai_tam_ung: d.vaiTamUng,
      loai: loaiView(loai!),
      du_lieu: d.duLieu,
      /** Tên của các trường `kh`, `user` theo mã trường. */
      du_lieu_ten: Object.fromEntries(
        truong
          .filter((f) => f.type === 'kh' || f.type === 'user')
          .map((f) => {
            const v = String(d.duLieu[f.k] ?? '');
            const t = f.type === 'kh' ? (kh.find((k) => k.id === v)?.ten ?? null) : ten(v || null);
            return [f.k, t];
          })
          .filter(([, v]) => v),
      ),
      buoc: d.buoc.map((s) => ({
        ten: s.ten,
        nguoi: s.nguoi,
        ten_nguoi: s.nguoi.map((u) => ten(u) ?? ''),
        kq: s.kq,
        gc: s.gc,
        by: s.by ?? null,
        ten_by: ten(s.by ?? null),
        at: s.at ?? null,
        chuyen_tiep: (s.fw ?? []).map((f) => ({
          ...f,
          ten_from: ten(f.from),
          ten_to: ten(f.to),
        })),
      })),
      file_dinh_kem: d.fileDinhKem,
      ghi_chu: d.ghiChu,
      cong_no: cn
        ? {
            id: cn.id,
            code: cn.code,
            so_tien: Number(cn.tongTien),
            da_thu: Number(cn.daThu),
            con_lai: Number(cn.conLai ?? 0),
          }
        : null,
      phieu_chi: phieuView(d.phieuChiId),
      phieu_thu: phieuView(d.phieuThuId),
      tam_ung: tamUng ? { id: tamUng.id, code: tamUng.code, so_tien: so(tamUng.soTien) } : null,
      so_tru_tam_ung: so(d.soTruTamUng),
      so_thu_tam_ung: so(d.soThuTamUng),
      /** Phiếu tạm ứng đã chi: số còn chưa quyết toán. */
      con_du_tam_ung: quyetToan ? con_du_tam_ung(soTien ?? 0, quyetToan(d.id)) : null,
      quyen: {
        duyet: trangThai === 'cho_duyet' && d.nguoiDuyet.includes(actor.id),
        sua: cuaToi && trangThai === 'can_bo_sung',
        rut,
        chi: chiTien && !cuaToi && choChi,
        huy_da_duyet: chiTien && trangThai === 'da_duyet' && (choChi || !!d.congNoId),
        dao: chiTien && trangThai === 'da_chi',
      },
    };
  }

  async get(actor: UserActor, id: string, tx: DbOrTx = this.db) {
    chiNhanVien(actor);
    return this.chiTiet(tx, actor, await timDeXuat(tx, this.scope, actor, id));
  }

  /** Bản ghi đích của file (`tep.service`): chứng từ đề xuất không gắn khách, quyền xét theo phiếu. */
  async choTep(tx: DbOrTx, actor: UserActor, id: string) {
    await timDeXuat(tx, this.scope, actor, id);
    return { khach_hang_id: null, khong_tai: null };
  }

  /** Tạm ứng đã chi còn dư: của mình, hoặc (người có `DX_CHI`) của người được chỉ định. */
  async advances(actor: UserActor, query: z.infer<typeof AdvanceQuery>) {
    chiNhanVien(actor);
    const nguoi = can(actor, 'DX_CHI') ? (query.nguoi_tao ?? actor.id) : actor.id;
    const ds = await this.db
      .select()
      .from(deXuat)
      .where(
        and(
          eq(deXuat.nguoiTao, nguoi),
          eq(deXuat.vaiTamUng, 'tam_ung'),
          eq(deXuat.trangThai, 'da_chi'),
          isNull(deXuat.deletedAt),
        ),
      )
      .orderBy(sql`length(${deXuat.code})`, deXuat.code);
    const qt = await quyetToanCua(
      this.db,
      ds.map((d) => d.id),
    );
    const rows = ds
      .map((d) => ({
        id: d.id,
        code: d.code,
        tieu_de: d.tieuDe,
        ngay_gui: d.ngayGui?.toISOString() ?? null,
        so_tien: Number(d.soTien ?? 0),
        con_du: con_du_tam_ung(Number(d.soTien ?? 0), qt(d.id)),
      }))
      .filter((r) => r.con_du > 0);
    return { rows };
  }
}
