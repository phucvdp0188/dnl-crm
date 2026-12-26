/**
 * Bảng lương và thù lao pháp lý theo tháng (menu 20), viết lại `Kpi.js:kpi_meta_`, `kpi_month_`, `kpi_team_`,
 * `kpi_adjust_`, `kpi_close_`, `kpi_reopen_`, `kpi_confirm_`, `kpi_pay_`.
 *
 * Bảng đã chốt là bản chụp: đọc lại nguyên văn. Chỉ điều chỉnh, chấm công, phụ cấp riêng và "tính lại" mới tính
 * lại, và chỉ khi còn ở "Đã chốt". Không đưa số tiền vào thông báo hay log.
 */
import { Inject, Injectable } from '@nestjs/common';
import {
  cau_hinh_3p,
  chi_luong,
  chot_nguoi_nay,
  duoc_xem_nhom,
  duoc_xem_phieu,
  ho_so_kpi,
  kiem_chot_thang,
  kiem_dieu_chinh,
  kiem_mo_chot,
  kiem_xac_nhan,
  moc_3p,
  ngay_viet_nam,
  nguoi_huong_3p,
  tinh_phieu_luong,
  type PhieuLuong,
  type TrangThaiChotLuong,
} from '@dnl/domain';
import { and, eq, isNull, sql } from 'drizzle-orm';
import { z } from 'zod';
import { AuditService, type RequestContext } from '../audit/audit.service.js';
import type { UserActor } from '../auth/actor.js';
import { invalid, ngay } from '../common/chung.js';
import { nextCode } from '../common/code-sequence.js';
import { ProblemError } from '../common/problem.js';
import { guiThongBao } from '../common/thong-bao.js';
import { DB, type Db, type DbOrTx } from '../db/client.js';
import { bangLuong, thanhToan } from '../db/schema/index.js';
import { ScopeService } from '../scope/scope.service.js';
import {
  khoaNguoi,
  khongCoQuyen,
  khongThay,
  duocQuanLyLuong,
  kiemQuanLyLuong,
  nguoiDuocXem,
  nguoiGoi,
  theoTen,
  tomTatNguoi,
  type NguoiGoi,
} from './chung.js';
import { napLuong, so, type DuLieuLuong, type NguoiDung } from './du-lieu.js';

export const KY = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Kỳ phải có dạng yyyy-mm.');
export const KyBatBuoc = z.object({ ky: KY });
export const KyTuyChon = z.object({ ky: KY.optional() });
export const CloseBody = z.strictObject({
  ky: KY,
  nhan_vien_id: z.uuid().optional(),
  cho_thang_nay: z.boolean().default(false),
});
export const AdjustBody = z.strictObject({
  dong: z
    .array(
      z.strictObject({
        ten: z.string().max(120),
        so_tien: z.number().int().min(-999_999_999_999).max(999_999_999_999),
        dot: z.union([z.literal(1), z.literal(2)]).default(1),
        ly_do: z.string().max(300).default(''),
      }),
    )
    .max(30),
});
export const ConfirmBody = z.strictObject({ ghi_chu: z.string().trim().max(500).optional() });
export const PayBody = z.strictObject({
  dot: z.union([z.literal(1), z.literal(2)]),
  ngay: ngay.optional(),
  hinh_thuc: z.enum(['chuyen_khoan', 'tien_mat']).default('chuyen_khoan'),
  ghi_so_quy: z.boolean().default(true),
});

export type BangLuong = typeof bangLuong.$inferSelect;

const trangThai = (r: BangLuong | null | undefined) =>
  (r?.trangThai as TrangThaiChotLuong | undefined) ?? null;

const loiCanChot = () => new ProblemError(409, 'chua_chot', 'Chưa chốt bảng tháng này.');

@Injectable()
export class BangLuongService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly scope: ScopeService,
    private readonly audit: AuditService,
  ) {}

  private async nap(tx: DbOrTx, actor: UserActor) {
    const data = await napLuong(tx, ngay_viet_nam());
    const u = await nguoiGoi(this.scope, tx, actor, data.nguoi);
    return { data, u };
  }

  private async dong(tx: DbOrTx, nv: string, ky: string): Promise<BangLuong | null> {
    const [r] = await tx
      .select()
      .from(bangLuong)
      .where(and(eq(bangLuong.nhanVienId, nv), eq(bangLuong.ky, ky), isNull(bangLuong.deletedAt)));
    return r ?? null;
  }

  private async dongCuaKy(tx: DbOrTx, ky: string) {
    const rows = await tx
      .select()
      .from(bangLuong)
      .where(and(eq(bangLuong.ky, ky), isNull(bangLuong.deletedAt)));
    return new Map(rows.map((r) => [r.nhanVienId!, r]));
  }

  private tinh(data: DuLieuLuong, nv: NguoiDung, ky: string): PhieuLuong {
    return tinh_phieu_luong({
      dl: data.dl,
      don_gia: data.don_gia,
      cau_hinh: data.cau_hinh,
      cong_thang: data.cong_thang,
      nguoi: nv.id,
      ky,
      pham_vi: phamViCua(data, nv),
    });
  }

  /** `kpi_staff_`: có chế độ lương, phụ trách hồ sơ, hoặc hưởng 3P; đang làm và người gọi xem được. */
  private nhanSu(data: DuLieuLuong, u: NguoiGoi): NguoiDung[] {
    const ids = new Set<string>(data.dl.che_do.map((r) => r.nguoi));
    for (const f of ho_so_kpi(data.dl, data.don_gia)) if (f.chu) ids.add(f.chu);
    for (const id of nguoi_huong_3p(data.dl, data.cau_hinh)) ids.add(id);
    return data.nguoi.ds
      .filter((n) => ids.has(n.id) && n.dang_lam && duoc_xem_phieu(u, n.id))
      .sort(theoTen);
  }

  async meta(actor: UserActor) {
    const { data, u } = await this.nap(this.db, actor);
    const st = moc_3p(data.cau_hinh);
    const cfg = cau_hinh_3p(data.cau_hinh, data.dl.hom_nay.slice(0, 7));
    return {
      nhan_vien: this.nhanSu(data, u).map(tomTatNguoi),
      xem_nhom: duoc_xem_nhom(u),
      chot: u.la_admin || u.kpi_chot,
      admin: u.la_admin,
      cai_dat: u.cai_dat,
      toi: actor.id,
      hom_nay: data.dl.hom_nay,
      nhom_ho_so: [...new Set(data.don_gia.filter((r) => r.kich_hoat).map((r) => r.nhom_hs))],
      l3p: {
        thu: st.thu,
        chinh: st.chinh,
        nhom_p3: cfg.nhom.map((r) => ({ ma: r.ma, ten: r.ten, so_tien: r.so_tien ?? 0 })),
        chot_cach: cfg.chu('CHOT_CACH', 'Theo nhóm'),
        chot_pt: cfg.so('CHOT_PT', 5),
      },
    };
  }

  async team(actor: UserActor, q: z.infer<typeof KyTuyChon>) {
    const { data, u } = await this.nap(this.db, actor);
    if (!duoc_xem_nhom(u)) throw khongCoQuyen('Bạn không có quyền xem bảng KPI của nhóm.');
    const ky = q.ky ?? data.dl.hom_nay.slice(0, 7);
    const chot = await this.dongCuaKy(this.db, ky);
    return {
      ky,
      data: this.nhanSu(data, u).map((nv) => {
        const cl = chot.get(nv.uuid);
        const p = cl ? cl.phieu : this.tinh(data, nv, ky);
        return tomTatPhieu(nv, p, cl);
      }),
    };
  }

  private async xem(tx: DbOrTx, data: DuLieuLuong, u: NguoiGoi, nv: NguoiDung, ky: string) {
    const cl = await this.dong(tx, nv.uuid, ky);
    const goc: PhieuLuong = cl
      ? { ...cl.phieu, dieu_chinh: cl.dieuChinh }
      : this.tinh(data, nv, ky);
    const [quy] = (
      await tx.execute<{ tong: string }>(sql`select coalesce(sum(quy_tet), 0)::text as tong
        from hr.bang_luong where nhan_vien_id = ${nv.uuid}::uuid and deleted_at is null`)
    ).rows;
    // `keys` là dấu trả nội bộ, không đưa ra ngoài.
    const phieu = Object.fromEntries(Object.entries(goc).filter(([k]) => k !== 'keys'));
    return {
      nhan_vien: tomTatNguoi(nv),
      ky,
      phieu,
      /** Mã nhân viên xuất hiện trong phiếu → họ tên. */
      ten_nguoi: tenTrongPhieu(data, goc),
      chot: cl
        ? {
            trang_thai: cl.trangThai,
            version: cl.version,
            nguoi_chot: tenTheoId(data, cl.nguoiChot),
            ngay_chot: cl.ngayChot?.toISOString() ?? null,
            ngay_xac_nhan: cl.ngayXacNhan?.toISOString() ?? null,
            ma_tt1: cl.maTt1,
            ma_tt2: cl.maTt2,
            ghi_chu: cl.ghiChu,
          }
        : null,
      quyen: {
        chot: (u.la_admin || u.kpi_chot) && duocQuanLyLuong(u, nv.id),
        xac_nhan: nv.id === u.id && cl?.trangThai === 'da_chot',
        mo_chot: u.la_admin && !!cl && !cl.maTt1 && !cl.maTt2,
      },
      quy_tet_luy_ke: so(quy?.tong),
    };
  }

  async get(actor: UserActor, nvId: string, ky: string) {
    const { data, u } = await this.nap(this.db, actor);
    return this.xem(this.db, data, u, nguoiDuocXem(u, data.nguoi, nvId), ky);
  }

  /** Ghi bản chụp mới (hoặc thay bản đang "Đã chốt") cho một người. Đã giữ khóa của người đó. */
  private async ghiChot(
    tx: DbOrTx,
    actor: UserActor,
    data: DuLieuLuong,
    nv: NguoiDung,
    ky: string,
    cl: BangLuong | null,
    ctx: RequestContext,
    action = 'bang_luong.chot',
  ) {
    const p = this.tinh(data, nv, ky);
    const rec = {
      phuongPhap: p.phuong_phap,
      phieu: p,
      duLieuCu: null,
      keys: p.keys,
      trangThai: 'da_chot',
      thucLinh: String(p.tong.net),
      dot1: String(p.tong.dot1),
      dot2: String(p.tong.dot2),
      quyTet: String(p.tong.quy_tet),
      nguoiChot: actor.id,
      ngayChot: new Date(),
      updatedBy: actor.id,
      updatedAt: new Date(),
    };
    const [row] = cl
      ? await tx
          .update(bangLuong)
          .set({ ...rec, version: cl.version + 1 })
          .where(eq(bangLuong.id, cl.id))
          .returning()
      : await tx
          .insert(bangLuong)
          .values({
            ...rec,
            code: await nextCode(tx, 'hr.bang_luong'),
            nhanVienId: nv.uuid,
            ky,
            createdBy: actor.id,
          })
          .returning();
    await this.audit.record(
      {
        actor,
        action,
        entity: 'hr.bang_luong',
        entityId: row!.id,
        before: cl ? banGhiGon(cl) : undefined,
        after: banGhiGon(row!),
        ctx,
      },
      tx,
    );
    return row!;
  }

  /** `kpi_close_`. */
  async close(tx: DbOrTx, actor: UserActor, input: z.infer<typeof CloseBody>, ctx: RequestContext) {
    // Đọc lần đầu để biết danh sách; khóa xong đọc lại để thấy khoản vừa được chốt ở lệnh khác.
    const dau = await this.nap(tx, actor);
    kiem_chot_thang(dau.u, {
      ky: input.ky,
      hom_nay: dau.data.dl.hom_nay,
      loai: 'phap_ly',
      cho_thang_nay: input.cho_thang_nay,
    });
    const danhSach = input.nhan_vien_id
      ? [nguoiDuocXem(dau.u, dau.data.nguoi, input.nhan_vien_id)]
      : this.nhanSu(dau.data, dau.u);
    await khoaNguoi(
      tx,
      danhSach.map((n) => n.uuid),
    );
    const { data, u } = await this.nap(tx, actor);
    const cu = await this.dongCuaKy(tx, input.ky);
    const daChot: string[] = [];
    const boQua: string[] = [];
    for (const nv of danhSach) {
      const cl = cu.get(nv.uuid) ?? null;
      const duoc = chot_nguoi_nay(u, {
        nguoi: nv.id,
        loai: 'phap_ly',
        da_chot: trangThai(cl),
        ca_nhom: !input.nhan_vien_id,
      });
      if (!duoc) {
        boQua.push(nv.uuid);
        continue;
      }
      await this.ghiChot(tx, actor, data, nv, input.ky, cl, ctx);
      daChot.push(nv.uuid);
      await guiThongBao(tx, {
        den: [nv.uuid],
        nguoiGui: actor.id,
        loai: 'kpi',
        tieuDe: `Bảng KPI & thù lao tháng ${thangVn(input.ky)} đã chốt`,
        noiDung: 'Vào mục KPI & thù lao để xem và xác nhận.',
        link: `/pay-sheets?ky=${input.ky}`,
      });
    }
    if (input.nhan_vien_id && !daChot.length) {
      throw new ProblemError(
        409,
        'khong_chot_duoc',
        'Không chốt được: bảng của chính bạn, hoặc đã được xác nhận / đã chi.',
      );
    }
    return { ky: input.ky, da_chot: daChot, bo_qua: boQua };
  }

  /** Khóa người, nạp lại, trả dòng đã chốt của (người, tháng). */
  private async moKhoa(tx: DbOrTx, actor: UserActor, nvId: string, ky: string) {
    await khoaNguoi(tx, [nvId]);
    const { data, u } = await this.nap(tx, actor);
    const nv = nguoiDuocXem(u, data.nguoi, nvId);
    const cl = await this.dong(tx, nv.uuid, ky);
    return { data, u, nv, cl };
  }

  /** `kpi_adjust_`: thay danh sách điều chỉnh rồi tính lại bản chụp. */
  async adjust(
    tx: DbOrTx,
    actor: UserActor,
    nvId: string,
    ky: string,
    input: z.infer<typeof AdjustBody>,
    ctx: RequestContext,
  ) {
    const { data, u, nv, cl } = await this.moKhoa(tx, actor, nvId, ky);
    kiemQuanLyLuong(u, data.nguoi, nv.uuid);
    const dong = kiem_dieu_chinh(u, {
      nguoi: nv.id,
      ky,
      da_chot: trangThai(cl),
      dong: input.dong,
      luc: new Date().toISOString(),
    });
    await tx.update(bangLuong).set({ dieuChinh: dong }).where(eq(bangLuong.id, cl!.id));
    const moi = await napLuong(tx, data.dl.hom_nay);
    await this.ghiChot(
      tx,
      actor,
      moi,
      nv,
      ky,
      { ...cl!, dieuChinh: dong },
      ctx,
      'bang_luong.dieu_chinh',
    );
    return this.xem(tx, moi, u, nv, ky);
  }

  async recalculate(tx: DbOrTx, actor: UserActor, nvId: string, ky: string, ctx: RequestContext) {
    const { data, u, nv, cl } = await this.moKhoa(tx, actor, nvId, ky);
    kiemQuanLyLuong(u, data.nguoi, nv.uuid);
    if (!cl) throw loiCanChot();
    if (cl.trangThai !== 'da_chot') {
      throw new ProblemError(
        409,
        'da_xac_nhan',
        'Bảng đã được nhân viên xác nhận / đã chi, không tính lại được. Admin mở chốt nếu cần.',
      );
    }
    await this.ghiChot(tx, actor, data, nv, ky, cl, ctx, 'bang_luong.tinh_lai');
    return this.xem(tx, data, u, nv, ky);
  }

  /** Tính lại bảng đang "Đã chốt" sau khi chấm công hoặc phụ cấp riêng đổi. Người gọi đã giữ khóa. */
  async tinhLaiNeuDaChot(
    tx: DbOrTx,
    actor: UserActor,
    nvIds: readonly string[],
    ky: string,
    ctx: RequestContext,
  ) {
    if (!nvIds.length) return;
    const data = await napLuong(tx, ngay_viet_nam());
    const chot = await this.dongCuaKy(tx, ky);
    for (const id of nvIds) {
      const cl = chot.get(id);
      const nv = data.nguoi.theoUuid.get(id);
      if (cl?.trangThai !== 'da_chot' || !nv) continue;
      await this.ghiChot(tx, actor, data, nv, ky, cl, ctx, 'bang_luong.tinh_lai');
    }
  }

  async confirm(
    tx: DbOrTx,
    actor: UserActor,
    nvId: string,
    ky: string,
    input: z.infer<typeof ConfirmBody>,
    ctx: RequestContext,
  ) {
    if (nvId !== actor.id) throw khongThay();
    const { data, u, nv, cl } = await this.moKhoa(tx, actor, nvId, ky);
    const tt = kiem_xac_nhan(u, { nguoi: nv.id, da_chot: trangThai(cl) });
    const [row] = await tx
      .update(bangLuong)
      .set({
        trangThai: tt,
        ngayXacNhan: new Date(),
        ghiChu: input.ghi_chu ?? null,
        version: cl!.version + 1,
        updatedBy: actor.id,
        updatedAt: new Date(),
      })
      .where(eq(bangLuong.id, cl!.id))
      .returning();
    await this.audit.record(
      {
        actor,
        action: 'bang_luong.xac_nhan',
        entity: 'hr.bang_luong',
        entityId: row!.id,
        after: banGhiGon(row!),
        ctx,
      },
      tx,
    );
    await guiThongBao(tx, {
      den: [cl!.nguoiChot],
      nguoiGui: actor.id,
      loai: 'kpi',
      tieuDe: `${actor.hoTen} đã xác nhận bảng KPI tháng ${thangVn(ky)}`,
      link: `/pay-sheets?ky=${ky}`,
    });
    return this.xem(tx, data, u, nv, ky);
  }

  /** `kpi_reopen_`: xóa mềm, giữ bản cũ trong nhật ký. */
  async reopen(tx: DbOrTx, actor: UserActor, nvId: string, ky: string, ctx: RequestContext) {
    const { data, u, nv, cl } = await this.moKhoa(tx, actor, nvId, ky);
    if (!u.la_admin) throw khongCoQuyen('Chỉ Admin mở lại bảng đã chốt.');
    kiem_mo_chot(u, { da_chot: trangThai(cl), phieu_chi: cl ? [cl.maTt1, cl.maTt2] : [] });
    await tx
      .update(bangLuong)
      .set({ deletedAt: new Date(), updatedBy: actor.id, updatedAt: new Date() })
      .where(eq(bangLuong.id, cl!.id));
    await this.audit.record(
      {
        actor,
        action: 'bang_luong.mo_chot',
        entity: 'hr.bang_luong',
        entityId: cl!.id,
        before: cl,
        ctx,
      },
      tx,
    );
    return this.xem(tx, await napLuong(tx, data.dl.hom_nay), u, nv, ky);
  }

  /** `kpi_pay_`. */
  async pay(
    tx: DbOrTx,
    actor: UserActor,
    nvId: string,
    ky: string,
    input: z.infer<typeof PayBody>,
    ctx: RequestContext,
  ) {
    const { data, u, nv, cl } = await this.moKhoa(tx, actor, nvId, ky);
    kiemQuanLyLuong(u, data.nguoi, nv.uuid);
    const kq = chi_luong(u, {
      bang: cl
        ? {
            trang_thai: cl.trangThai as TrangThaiChotLuong,
            dot1: so(cl.dot1),
            dot2: so(cl.dot2),
            phieu_chi_1: cl.maTt1,
            phieu_chi_2: cl.maTt2,
          }
        : null,
      dot: input.dot,
      ghi_so_quy: input.ghi_so_quy,
      ky,
      ten_nguoi: nv.ho_ten,
    });
    const ngayTt = input.ngay ?? data.dl.hom_nay;
    if (ngayTt > data.dl.hom_nay) throw invalid('Ngày chi không được sau hôm nay.');
    let maTt = '—';
    if (kq.ghi_phieu) {
      const [phieu] = await tx
        .insert(thanhToan)
        .values({
          code: await nextCode(tx, 'fin.thanh_toan'),
          loai: 'chi',
          doiTuong: 'nhan_vien',
          maDoiTuong: nv.id,
          ngayTt,
          soTien: String(kq.so_tien),
          hinhThuc: input.hinh_thuc,
          nguoiThu: actor.id,
          ghiChu: kq.dien_giai,
          nguonCu: 'kpi',
          createdBy: actor.id,
          updatedBy: actor.id,
        })
        .returning();
      maTt = phieu!.code;
      await this.audit.record(
        {
          actor,
          action: 'thanh_toan.chi_luong',
          entity: 'fin.thanh_toan',
          entityId: phieu!.id,
          after: phieu,
          ctx,
        },
        tx,
      );
    }
    const [row] = await tx
      .update(bangLuong)
      .set({
        ...(kq.dot === 1 ? { maTt1: maTt } : { maTt2: maTt }),
        trangThai: kq.trang_thai,
        version: cl!.version + 1,
        updatedBy: actor.id,
        updatedAt: new Date(),
      })
      .where(eq(bangLuong.id, cl!.id))
      .returning();
    await this.audit.record(
      {
        actor,
        action: 'bang_luong.chi',
        entity: 'hr.bang_luong',
        entityId: row!.id,
        before: banGhiGon(cl!),
        after: banGhiGon(row!),
        ctx,
      },
      tx,
    );
    await guiThongBao(tx, {
      den: [nv.uuid],
      nguoiGui: actor.id,
      loai: 'kpi',
      tieuDe: `Đã chi lương & thù lao đợt ${kq.dot} tháng ${thangVn(ky)}`,
      link: `/pay-sheets?ky=${ky}`,
    });
    return this.xem(tx, data, u, nv, ky);
  }
}

const thangVn = (ky: string) => `${ky.slice(5)}/${ky.slice(0, 4)}`;

/** Trạng thái và số tổng cho nhật ký; bản đầy đủ nằm ở bảng (và ở `before` khi mở chốt). */
const banGhiGon = (r: BangLuong) => ({
  ky: r.ky,
  nhanVienId: r.nhanVienId,
  trangThai: r.trangThai,
  thucLinh: r.thucLinh,
  dot1: r.dot1,
  dot2: r.dot2,
  maTt1: r.maTt1,
  maTt2: r.maTt2,
  dieuChinh: r.dieuChinh,
});

/** `scopeUsers_` của người có phiếu (dùng cho % doanh số nhóm): mình và cấp dưới, Admin là mọi người. */
function phamViCua(data: DuLieuLuong, nv: NguoiDung): Set<string> {
  if (nv.vai_tro === 'AD') return new Set(data.nguoi.ds.map((u) => u.id));
  const ids = new Set([nv.uuid]);
  for (let them = true; them;) {
    them = false;
    for (const x of data.nguoi.ds) {
      if (!ids.has(x.uuid) && x.quan_ly_truc_tiep && ids.has(x.quan_ly_truc_tiep)) {
        ids.add(x.uuid);
        them = true;
      }
    }
  }
  return new Set(data.nguoi.ds.filter((u) => ids.has(u.uuid)).map((u) => u.id));
}

const tenTheoId = (data: DuLieuLuong, id: string | null) =>
  (id ? data.nguoi.theoUuid.get(id)?.ho_ten : null) ?? null;

function tenTrongPhieu(data: DuLieuLuong, p: PhieuLuong): Record<string, string> {
  const ma = new Set<string>();
  for (const x of p.dieu_chinh) if (x.boi) ma.add(x.boi);
  const bangBaP = p.phuong_phap === '3p' ? p : p.thu_3p;
  for (const x of bangBaP?.p3 ?? []) for (const n of x.nguoi_khac) ma.add(n);
  return Object.fromEntries([...ma].map((m) => [m, data.nguoi.theoMa.get(m)?.ho_ten ?? m]));
}

function tomTatPhieu(nv: NguoiDung, p: PhieuLuong, cl: BangLuong | undefined) {
  const chung = {
    nhan_vien: tomTatNguoi(nv),
    trang_thai: cl?.trangThai ?? 'chua_chot',
    phuong_phap: p.phuong_phap,
    co_che_do: p.che_do.co_che_do,
    cap_bac: p.che_do.cap_bac,
    so_hs: p.so_hs,
    gross: p.tong.gross,
    net: p.tong.net,
    dot1: p.tong.dot1,
    dot2: p.tong.dot2,
  };
  if (p.phuong_phap === '3p') {
    return {
      ...chung,
      dinh_muc: null,
      vuot: null,
      cong: p.cong,
      so_treo: p.treo.length,
      thu_3p: null,
    };
  }
  const t = p.thu_3p?.tong;
  return {
    ...chung,
    dinh_muc: p.che_do.dinh_muc,
    vuot: p.vuot,
    cong: null,
    so_treo: null,
    thu_3p: t ? { net: t.net, gross: t.gross, p3: t.p3, treo: t.treo } : null,
  };
}
