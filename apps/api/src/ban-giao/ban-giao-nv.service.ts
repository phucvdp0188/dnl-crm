/**
 * Bàn giao công việc khi nhân viên nghỉ (`StaffOps.js:bgnv_*`): Nháp → Đã chốt → Đã chuyển giao.
 * Số liệu tính lại mỗi lần lưu nháp, đóng băng khi chốt.
 */
import { ngay_viet_nam } from '@dnl/domain';
import { Inject, Injectable } from '@nestjs/common';
import { and, asc, eq, isNull, ne, notInArray, or, sql } from 'drizzle-orm';
import { z } from 'zod';
import { AuditService, type RequestContext } from '../audit/audit.service.js';
import { can, type UserActor } from '../auth/actor.js';
import { notFound, outOfScope, tenNguoiDung, text, timNhanVien, uuidRef } from '../common/chung.js';
import { nextCode } from '../common/code-sequence.js';
import { pageQuery, paginate } from '../common/cursor.js';
import { chiNhanVien } from '../common/du-lieu.js';
import { ProblemError } from '../common/problem.js';
import { guiThongBao } from '../common/thong-bao.js';
import { versionConflict } from '../common/version.js';
import { DB, type Db, type DbOrTx } from '../db/client.js';
import {
  banGiaoNv,
  baoCao,
  congViec,
  duAn,
  khachHang,
  type KetQuaChuyenGiao,
} from '../db/schema/index.js';
import { TasksService } from '../ops/tasks.service.js';
import { ScopeService } from '../scope/scope.service.js';
import { kiemThamChieuTep } from '../tep/tham-chieu.js';
import { UserAccountsService } from '../users/user-accounts.service.js';
import { canCoQuyen, dieuKienNv, nhanVienDangLam, sauCursor, thuTuMoi } from './chung.js';
import { soLieuBanGiao } from './du-lieu.js';

const noiDung = {
  nguoi_nhan: z.uuid().optional(),
  nguoi_xac_nhan: uuidRef,
  ly_do: text(200),
  ngay_ban_giao: z.iso.date().nullable().optional(),
  tu_ngay: z.iso.date().optional(),
  tinh_den_ngay: z.iso.date().optional(),
  noi_dung_khac: text(4000),
  khoa_tai_khoan: z.boolean().optional(),
};

export const StaffHandoverBody = z.strictObject({
  ...noiDung,
  nguoi_giao: z.uuid(),
  nguoi_nhan: z.uuid(),
});
export const StaffHandoverPatch = z.strictObject({ ...noiDung, file_ky: text(500) });
export const TransferBody = z.strictObject({ khoa_tai_khoan: z.boolean().optional() });
export const StaffHandoverQuery = z.object({
  nguoi_giao: z.uuid().optional(),
  nguoi_nhan: z.uuid().optional(),
  trang_thai: z.enum(['nhap', 'da_chot', 'da_chuyen_giao']).optional(),
  ...pageQuery,
});

type Row = typeof banGiaoNv.$inferSelect;

@Injectable()
export class BanGiaoNvService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly scope: ScopeService,
    private readonly audit: AuditService,
    private readonly tasks: TasksService,
    private readonly taiKhoan: UserAccountsService,
  ) {}

  private quyenXem(actor: UserActor): void {
    chiNhanVien(actor);
    canCoQuyen(actor, 'BG_NV');
  }

  private dieuKien(actor: UserActor) {
    return dieuKienNv(
      this.scope,
      actor,
      [banGiaoNv.nguoiGiao, banGiaoNv.nguoiNhan],
      [banGiaoNv.nguoiNhan, banGiaoNv.nguoiXacNhan, banGiaoNv.nguoiLap],
    );
  }

  async tim(tx: DbOrTx, actor: UserActor, id: string, khoa = false): Promise<Row> {
    this.quyenXem(actor);
    const q = tx
      .select()
      .from(banGiaoNv)
      .where(and(eq(banGiaoNv.id, id), isNull(banGiaoNv.deletedAt), this.dieuKien(actor)));
    const [row] = khoa ? await q.for('update') : await q;
    if (!row) throw notFound();
    return row;
  }

  private async views(tx: DbOrTx, ds: readonly Row[]) {
    const ten = await tenNguoiDung(
      tx,
      ds.flatMap((r) => [r.nguoiGiao, r.nguoiNhan, r.nguoiXacNhan, r.nguoiLap]),
    );
    return ds.map((r) => ({
      id: r.id,
      code: r.code,
      version: r.version,
      nguoi_giao: r.nguoiGiao,
      ten_nguoi_giao: ten(r.nguoiGiao),
      nguoi_nhan: r.nguoiNhan,
      ten_nguoi_nhan: ten(r.nguoiNhan),
      nguoi_xac_nhan: r.nguoiXacNhan,
      ten_nguoi_xac_nhan: ten(r.nguoiXacNhan),
      ly_do: r.lyDo,
      ngay_ban_giao: r.ngayBanGiao,
      tu_ngay: r.tuNgay,
      tinh_den_ngay: r.tinhDenNgay,
      so_lieu: r.soLieu,
      noi_dung_khac: r.noiDungKhac,
      trang_thai: r.trangThai!,
      ngay_chuyen_giao: r.ngayChuyenGiao?.toISOString() ?? null,
      khoa_tai_khoan: r.khoaTaiKhoan,
      ket_qua: r.ketQua,
      file_ky: r.fileKy,
      nguoi_lap: r.nguoiLap,
      ten_nguoi_lap: ten(r.nguoiLap),
      ngay_lap: r.ngayLap?.toISOString() ?? null,
    }));
  }

  private async view(tx: DbOrTx, r: Row) {
    return (await this.views(tx, [r]))[0]!;
  }

  async get(actor: UserActor, id: string) {
    return this.view(this.db, await this.tim(this.db, actor, id));
  }

  async choTep(tx: DbOrTx, actor: UserActor, id: string) {
    await this.tim(tx, actor, id);
    return { khach_hang_id: null, khong_tai: null };
  }

  async list(actor: UserActor, query: z.infer<typeof StaffHandoverQuery>) {
    this.quyenXem(actor);
    const rows = await this.db
      .select()
      .from(banGiaoNv)
      .where(
        and(
          isNull(banGiaoNv.deletedAt),
          this.dieuKien(actor),
          query.nguoi_giao ? eq(banGiaoNv.nguoiGiao, query.nguoi_giao) : undefined,
          query.nguoi_nhan ? eq(banGiaoNv.nguoiNhan, query.nguoi_nhan) : undefined,
          query.trang_thai ? eq(banGiaoNv.trangThai, query.trang_thai) : undefined,
          sauCursor(banGiaoNv.code, query.cursor),
        ),
      )
      .orderBy(...thuTuMoi(banGiaoNv.code))
      .limit(query.limit + 1);
    const page = paginate(rows, query.limit);
    return { rows: await this.views(this.db, page.rows), next_cursor: page.next_cursor };
  }

  /** `bgnv_save_`: người giao và người nhận hợp lệ, trong nhóm người làm (Admin: ai cũng được). */
  private async kiemCap(tx: DbOrTx, actor: UserActor, giao: string, nhan: string): Promise<void> {
    if (!(await timNhanVien(tx, giao))) {
      throw new ProblemError(400, 'validation', 'Chọn nhân viên bàn giao.');
    }
    await nhanVienDangLam(tx, nhan, 'Người nhận bàn giao');
    if (giao === nhan) {
      throw new ProblemError(400, 'validation', 'Người nhận phải khác người bàn giao.');
    }
    if (actor.roleCode !== 'AD') {
      const nhom = await this.scope.userIdsInScope(actor, tx);
      if (!nhom.includes(giao) || !nhom.includes(nhan)) {
        throw outOfScope('Chỉ bàn giao giữa nhân viên trong nhóm của bạn.');
      }
    }
  }

  private kiemKhoang(tu: string, den: string): void {
    if (tu > den) {
      throw new ProblemError(400, 'validation', '"Thống kê từ ngày" phải trước "Tính đến ngày".');
    }
  }

  private ghiNhatKy(
    tx: DbOrTx,
    actor: UserActor,
    action: string,
    before: Row | null,
    after: Row,
    ctx: RequestContext,
  ) {
    return this.audit.record(
      { actor, action, entity: 'ops.ban_giao_nv', entityId: after.id, before, after, ctx },
      tx,
    );
  }

  private async sua(
    tx: DbOrTx,
    actor: UserActor,
    cur: Row,
    patch: Partial<Row>,
    action: string,
    ctx: RequestContext,
  ): Promise<Row> {
    const [row] = await tx
      .update(banGiaoNv)
      .set({ ...patch, version: cur.version + 1, updatedAt: new Date(), updatedBy: actor.id })
      .where(eq(banGiaoNv.id, cur.id))
      .returning();
    await this.ghiNhatKy(tx, actor, action, cur, row!, ctx);
    return row!;
  }

  async create(
    tx: DbOrTx,
    actor: UserActor,
    input: z.infer<typeof StaffHandoverBody>,
    ctx: RequestContext,
  ) {
    this.quyenXem(actor);
    const { nguoi_giao: giao, nguoi_nhan: nhan } = input;
    await this.kiemCap(tx, actor, giao, nhan);
    const homNay = ngay_viet_nam();
    const tu = input.tu_ngay ?? `${homNay.slice(0, 4)}-01-01`;
    const den = input.tinh_den_ngay ?? homNay;
    this.kiemKhoang(tu, den);
    let xacNhan = input.nguoi_xac_nhan ?? null;
    if (!xacNhan) {
      xacNhan = actor.roleCode !== 'NV' ? actor.id : (await timNhanVien(tx, giao))!.quan_ly;
    } else await nhanVienDangLam(tx, xacNhan, 'Quản lý xác nhận');
    const [row] = await tx
      .insert(banGiaoNv)
      .values({
        code: await nextCode(tx, 'ops.ban_giao_nv'),
        nguoiGiao: giao,
        nguoiNhan: nhan,
        nguoiXacNhan: xacNhan,
        lyDo: input.ly_do ?? 'Nghỉ việc',
        ngayBanGiao: input.ngay_ban_giao ?? homNay,
        tuNgay: tu,
        tinhDenNgay: den,
        soLieu: await soLieuBanGiao(tx, giao, tu, den),
        noiDungKhac: input.noi_dung_khac ?? null,
        khoaTaiKhoan: input.khoa_tai_khoan ?? false,
        trangThai: 'nhap',
        nguoiLap: actor.id,
        ngayLap: new Date(),
        createdBy: actor.id,
        updatedBy: actor.id,
      })
      .returning();
    await this.ghiNhatKy(tx, actor, 'ban_giao_nv.tao', null, row!, ctx);
    return this.view(tx, row!);
  }

  async update(
    tx: DbOrTx,
    actor: UserActor,
    id: string,
    version: number,
    input: z.infer<typeof StaffHandoverPatch>,
    ctx: RequestContext,
  ) {
    const cur = await this.tim(tx, actor, id, true);
    if (cur.version !== version) throw versionConflict();
    if (input.file_ky) await kiemThamChieuTep(tx, 'ban_giao_nv', id, [input.file_ky]);
    if (cur.trangThai !== 'nhap') {
      const khac = Object.entries(input).some(([k, v]) => k !== 'file_ky' && v !== undefined);
      if (khac || input.file_ky === undefined) {
        throw new ProblemError(409, 'da_chot', 'Biên bản đã chốt, chỉ cập nhật được file đã ký.');
      }
      return this.view(
        tx,
        await this.sua(tx, actor, cur, { fileKy: input.file_ky }, 'ban_giao_nv.file_ky', ctx),
      );
    }
    const nhan = input.nguoi_nhan ?? cur.nguoiNhan!;
    await this.kiemCap(tx, actor, cur.nguoiGiao!, nhan);
    const tu = input.tu_ngay ?? cur.tuNgay;
    const den = input.tinh_den_ngay ?? cur.tinhDenNgay;
    this.kiemKhoang(tu, den);
    if (input.nguoi_xac_nhan) await nhanVienDangLam(tx, input.nguoi_xac_nhan, 'Quản lý xác nhận');
    const patch: Partial<Row> = {
      nguoiNhan: nhan,
      tuNgay: tu,
      tinhDenNgay: den,
      soLieu: await soLieuBanGiao(tx, cur.nguoiGiao!, tu, den),
    };
    if (input.nguoi_xac_nhan !== undefined) patch.nguoiXacNhan = input.nguoi_xac_nhan;
    if (input.ly_do !== undefined) patch.lyDo = input.ly_do;
    if (input.ngay_ban_giao !== undefined) patch.ngayBanGiao = input.ngay_ban_giao;
    if (input.noi_dung_khac !== undefined) patch.noiDungKhac = input.noi_dung_khac;
    if (input.khoa_tai_khoan !== undefined) patch.khoaTaiKhoan = input.khoa_tai_khoan;
    if (input.file_ky !== undefined) patch.fileKy = input.file_ky;
    return this.view(tx, await this.sua(tx, actor, cur, patch, 'ban_giao_nv.sua', ctx));
  }

  async lock(tx: DbOrTx, actor: UserActor, id: string, version: number, ctx: RequestContext) {
    const cur = await this.tim(tx, actor, id, true);
    if (cur.version !== version) throw versionConflict();
    if (cur.trangThai !== 'nhap') throw new ProblemError(409, 'da_chot', 'Biên bản đã chốt.');
    const soLieu = await soLieuBanGiao(tx, cur.nguoiGiao!, cur.tuNgay, cur.tinhDenNgay);
    return this.view(
      tx,
      await this.sua(tx, actor, cur, { trangThai: 'da_chot', soLieu }, 'ban_giao_nv.chot', ctx),
    );
  }

  remove(actor: UserActor, id: string, version: number, ctx: RequestContext) {
    return this.db.transaction(async (tx) => {
      const cur = await this.tim(tx, actor, id, true);
      if (cur.version !== version) throw versionConflict();
      if (cur.trangThai !== 'nhap') {
        throw new ProblemError(409, 'da_chot', 'Chỉ xóa được biên bản nháp.');
      }
      await this.sua(tx, actor, cur, { deletedAt: new Date() }, 'ban_giao_nv.xoa', ctx);
    });
  }

  /**
   * `bgnv_transfer_`: khách phụ trách, việc chưa đóng, phiếu báo cáo chưa hoàn tất, vai phối hợp và
   * giám sát, tùy chọn khóa tài khoản. Cùng một transaction: lỗi ở bước nào cũng không chuyển gì.
   */
  async transfer(
    tx: DbOrTx,
    actor: UserActor,
    id: string,
    version: number,
    input: z.infer<typeof TransferBody>,
    ctx: RequestContext,
  ) {
    canCoQuyen(actor, 'CV_GIAO');
    const cur = await this.tim(tx, actor, id, true);
    if (cur.version !== version) throw versionConflict();
    if (cur.trangThai === 'nhap') {
      throw new ProblemError(409, 'chua_chot', 'Chốt biên bản trước khi chuyển giao.');
    }
    if (cur.trangThai === 'da_chuyen_giao') {
      throw new ProblemError(409, 'da_chuyen_giao', 'Biên bản này đã chuyển giao.');
    }
    const khoa = input.khoa_tai_khoan ?? cur.khoaTaiKhoan;
    if (khoa && !can(actor, 'ND_QL')) {
      throw new ProblemError(403, 'forbidden', 'Cần quyền quản lý tài khoản để khóa người nghỉ.');
    }
    const giao = cur.nguoiGiao!;
    const nhan = cur.nguoiNhan!;
    const t = await this.tasks.transfer(
      tx,
      actor,
      { tu_nguoi_id: giao, den_nguoi_id: nhan, kem_khach: true },
      ctx,
    );
    const phieuConLai = await this.chuyenPhieu(tx, actor, giao, nhan, ctx);
    const vai = await this.chuyenVai(tx, actor, giao, nhan, ctx);
    const conGan = await this.conGan(tx, giao);
    if (khoa) await this.taiKhoan.lock(tx, actor, giao, ctx);
    const ketQua: KetQuaChuyenGiao = {
      cong_viec: t.cong_viec,
      khach_hang: t.khach_hang,
      bao_cao: t.bao_cao + phieuConLai,
      ...vai,
      con_gan: conGan,
    };
    const row = await this.sua(
      tx,
      actor,
      cur,
      { trangThai: 'da_chuyen_giao', ngayChuyenGiao: new Date(), khoaTaiKhoan: khoa, ketQua },
      'ban_giao_nv.chuyen_giao',
      ctx,
    );
    const out = await this.view(tx, row);
    await guiThongBao(tx, {
      den: [nhan],
      nguoiGui: actor.id,
      loai: 'cv',
      tieuDe: `Nhận bàn giao công việc từ ${out.ten_nguoi_giao ?? ''}`,
      noiDung: `${ketQua.khach_hang} khách hàng, ${ketQua.cong_viec} công việc chưa hoàn thành, ${ketQua.bao_cao} báo cáo đang xử lý theo biên bản ${row.code}.`,
      link: `/staff-handovers/${row.id}`,
    });
    return out;
  }

  /** Phiếu chưa hoàn tất mà `task_transfer_` chưa chuyển (đang duyệt, đã nộp…). */
  private async chuyenPhieu(
    tx: DbOrTx,
    actor: UserActor,
    giao: string,
    nhan: string,
    ctx: RequestContext,
  ): Promise<number> {
    const ds = await tx
      .select()
      .from(baoCao)
      .where(
        and(
          eq(baoCao.nguoiLap, giao),
          isNull(baoCao.deletedAt),
          eq(baoCao.luuTru, false),
          or(isNull(baoCao.trangThai), ne(baoCao.trangThai, 'hoan_tat')),
        ),
      )
      .orderBy(asc(baoCao.code))
      .for('update');
    for (const bc of ds) {
      const [row] = await tx
        .update(baoCao)
        .set({
          nguoiLap: nhan,
          version: bc.version + 1,
          updatedAt: new Date(),
          updatedBy: actor.id,
        })
        .where(eq(baoCao.id, bc.id))
        .returning();
      await this.audit.record(
        {
          actor,
          action: 'bao_cao.chuyen_giao',
          entity: 'ops.bao_cao',
          entityId: bc.id,
          before: bc,
          after: row,
          ctx,
        },
        tx,
      );
    }
    return ds.length;
  }

  /** Vai phối hợp và giám sát trên việc chưa đóng; người thực hiện không kiêm phối hợp. */
  private async chuyenVai(
    tx: DbOrTx,
    actor: UserActor,
    giao: string,
    nhan: string,
    ctx: RequestContext,
  ) {
    const ds = await tx
      .select()
      .from(congViec)
      .where(
        and(
          isNull(congViec.deletedAt),
          eq(congViec.luuTru, false),
          or(isNull(congViec.trangThai), notInArray(congViec.trangThai, ['hoan_thanh', 'huy'])),
          or(eq(congViec.nguoiGiamSat, giao), sql`${giao}::uuid = any(${congViec.nguoiPhoiHop})`),
        ),
      )
      .orderBy(asc(congViec.code))
      .for('update');
    let phoi_hop = 0;
    let giam_sat = 0;
    for (const v of ds) {
      const phoi = v.nguoiPhoiHop ?? [];
      const laPhoiHop = phoi.includes(giao);
      const laGiamSat = v.nguoiGiamSat === giao;
      const moi = [...new Set(phoi.map((x) => (x === giao ? nhan : x)))].filter(
        (x) => x !== v.nguoiThucHien,
      );
      const [row] = await tx
        .update(congViec)
        .set({
          nguoiPhoiHop: laPhoiHop ? moi : v.nguoiPhoiHop,
          nguoiGiamSat: laGiamSat ? nhan : v.nguoiGiamSat,
          version: v.version + 1,
          updatedAt: new Date(),
          updatedBy: actor.id,
        })
        .where(eq(congViec.id, v.id))
        .returning();
      await this.audit.record(
        {
          actor,
          action: 'cong_viec.chuyen_giao',
          entity: 'ops.cong_viec',
          entityId: v.id,
          before: v,
          after: row,
          ctx,
        },
        tx,
      );
      if (laPhoiHop) phoi_hop += 1;
      if (laGiamSat) giam_sat += 1;
    }
    return { phoi_hop, giam_sat };
  }

  /** Hệ cũ không đổi NV pháp lý, trưởng nhóm, dự án: liệt kê để quản lý sửa tay (Q4). */
  private async conGan(tx: DbOrTx, giao: string): Promise<KetQuaChuyenGiao['con_gan']> {
    const khach = await tx
      .select()
      .from(khachHang)
      .where(
        and(
          isNull(khachHang.deletedAt),
          or(eq(khachHang.nvPhapLy, giao), eq(khachHang.truongNhom, giao)),
        ),
      )
      .orderBy(asc(khachHang.code));
    const da = await tx
      .select()
      .from(duAn)
      .where(
        and(
          isNull(duAn.deletedAt),
          or(isNull(duAn.trangThai), notInArray(duAn.trangThai, ['hoan_thanh', 'huy'])),
          or(eq(duAn.quanLyDa, giao), sql`${giao}::uuid = any(${duAn.thanhVien})`),
        ),
      )
      .orderBy(asc(duAn.code));
    return [
      ...khach.flatMap((k) => [
        ...(k.nvPhapLy === giao ? [{ loai: 'nv_phap_ly' as const, ma: k.code, ten: k.tenDn }] : []),
        ...(k.truongNhom === giao
          ? [{ loai: 'truong_nhom' as const, ma: k.code, ten: k.tenDn }]
          : []),
      ]),
      ...da.map((d) => ({ loai: 'du_an' as const, ma: d.code, ten: d.tenDa })),
    ];
  }
}
