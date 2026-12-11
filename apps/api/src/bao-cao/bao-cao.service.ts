/**
 * Báo cáo thuế (S7-M2 lát e, ADR-008 mục 3.4), viết lại `Reports.js:bc_submit_`, `bc_approve_`, `bc_reject_`,
 * `bc_resolve_`, `bc_sendKH_`, `bc_khManual_`, `bc_filed_`, `bc_accepted_`, `bc_confirm_`, `bc_complete_`,
 * `bc_sendResult_`, `bc_detail_`, `bc_actions_`. Quy tắc chuyển trạng thái ở `@dnl/domain` (`bao-cao-thue.ts`);
 * ở đây nạp, khóa, ghi phiếu + lịch sử + yêu cầu bổ sung, đồng bộ công việc gắn phiếu, thông báo, link khách.
 *
 * Thứ tự khóa (quyết định 8 của lát d): advisory khóa sổ (việc nhập liệu) → dòng việc → dòng phiếu, giống
 * Xác nhận trên Bảng việc (khóa việc rồi mới khóa phiếu), nên hai đường không chờ nhau ngược chiều.
 *
 * Khác hệ cũ có chủ đích:
 * - `cho_tu_duyet` luôn tắt: hệ cũ cho Admin tự duyệt / tự xác nhận phiếu mình lập (so tên vai trò, ADR-004 cấm).
 * - Việc cần quản lý xác nhận trên Bảng việc không bị luồng báo cáo đóng (`dong_bo_viec_tu_phieu`).
 * - Không gửi email: `:send-customer`, `:send-result` trả nội dung để nhân viên tự gửi (kênh S7-M3 nối sau).
 */
import { randomUUID } from 'node:crypto';
import {
  chon_quy_trinh,
  chot_co_quy_trinh,
  dong_bo_viec_tu_phieu,
  duyet_bao_cao,
  ENUM_VIEC_DINH_KY,
  gui_duyet_bao_cao,
  hanh_dong_lich_su,
  ket_qua_co_quan,
  khach_quyet_bao_cao,
  kiem_xu_ly_yeu_cau,
  la_ky_thu,
  LoiNghiepVu,
  muc_xac_nhan,
  ngay_dau_ky,
  ngay_viet_nam,
  nguoi_duyet_cap_1,
  nop_co_quan,
  thao_tac_cho_phep,
  THAM_CHIEU_TEP,
  tra_ve_bao_cao,
  xac_nhan_bao_cao,
  type ChuyenBaoCao,
  type CoQuyTrinh,
  type QuyTrinhDuyet,
  type TrangThaiBaoCao,
  type YeuCauBoSung,
} from '@dnl/domain';
import { Inject, Injectable } from '@nestjs/common';
import { and, asc, eq, ilike, inArray, isNull, sql, type SQL } from 'drizzle-orm';
import { z } from 'zod';
import { AuditService, type RequestContext } from '../audit/audit.service.js';
import { can, type Actor, type UserActor } from '../auth/actor.js';
import { DuyetViecService } from '../bang-viec/duyet-viec.service.js';
import { nguoiCoQuyen } from '../cong-no/cau-hinh-cn.js';
import { invalid, KH_COLS, like, ngay, notFound, tenNguoiDung, text } from '../common/chung.js';
import { nextCode } from '../common/code-sequence.js';
import { raApi } from '../common/cot.js';
import { moiNhatTruoc, truocCursor } from '../common/cursor-ma.js';
import { pageQuery, paginate } from '../common/cursor.js';
import { caiDatChu, chiNhanVien } from '../common/du-lieu.js';
import { ProblemError } from '../common/problem.js';
import { guiThongBao } from '../common/thong-bao.js';
import { versionConflict } from '../common/version.js';
import { ENV, type Env } from '../config/env.js';
import { DB, type Db, type DbOrTx } from '../db/client.js';
import {
  baoCao,
  baoCaoLichSu,
  baoCaoYeuCau,
  congViec,
  khachHang,
  publicLink,
  quyTrinhDuyet,
  users,
} from '../db/schema/index.js';
import { TasksService } from '../ops/tasks.service.js';
import { thamGiaPhieu } from './nguoi-tham-gia.js';
import { taoLink, tokenCuaLink } from '../sales/public-link.js';
import { sanitize } from '../serialize/sanitize.js';
import { ScopeService } from '../scope/scope.service.js';
import { kiemThamChieuTep } from '../tep/tham-chieu.js';

export const MUC_DICH_DUYET_BAO_CAO = 'duyet_bao_cao';

const TT_BC = ENUM_VIEC_DINH_KY.TT_BC.ma as [TrangThaiBaoCao, ...TrangThaiBaoCao[]];
const TINH_TRANG_PS = ENUM_VIEC_DINH_KY.TINH_TRANG_PS.ma as [string, ...string[]];
const NHAN_TT = ENUM_VIEC_DINH_KY.TT_BC.nhan_cua_ma;

/**
 * Link file: http(s) (Drive cũ) hoặc `tep:<id>` của file đã tải lên cho chính phiếu (ADR-003). Không nhận
 * `javascript:` hay đường dẫn tương đối.
 */
const link = z.union([z.url({ protocol: /^https?$/ }).max(1000), z.string().regex(THAM_CHIEU_TEP)]);
const dsLink = z.array(link).max(30);
const chu = (max: number) => z.string().trim().min(1).max(max);

export const ReportQuery = z.object({
  q: z.string().trim().max(100).optional(),
  khach_hang_id: z.uuid().optional(),
  trang_thai: z.enum(TT_BC).optional(),
  ky: z.string().trim().max(10).optional(),
  loai_bc: z.string().trim().max(200).optional(),
  nguoi_lap: z.uuid().optional(),
  ...pageQuery,
});
export const ReportCreateBody = z.strictObject({
  khach_hang_id: z.uuid(),
  loai_bc: chu(200),
  ky: z.string().trim().refine(la_ky_thu, 'Kỳ phải dạng YYYY-MM, YYYY-Qn hoặc YYYY.'),
  tinh_trang_ps: z.enum(TINH_TRANG_PS).default('co_phat_sinh'),
  han_nop: ngay,
  file_dinh_kem: dsLink.optional(),
  ghi_chu: text(4000),
});
export const ReportPatchBody = z.strictObject({
  tinh_trang_ps: z.enum(TINH_TRANG_PS).optional(),
  han_nop: ngay,
  file_dinh_kem: dsLink.optional(),
  ghi_chu: text(4000),
});
export const ReportSubmitBody = z.strictObject({
  /** File chọn lúc gửi được nối vào `file_dinh_kem` (`bc_submit_` nối vào bộ hồ sơ). */
  file: dsLink.default([]),
  ghi_chu: text(2000),
});
export const ReportApproveBody = z.strictObject({ ghi_chu: text(2000) });
export const ReportReturnBody = z.strictObject({
  muc: z
    .array(z.strictObject({ noi_dung: z.string().trim().max(2000), han_xu_ly: ngay }))
    .min(1)
    .max(30),
});
export const ReportResolveBody = z.strictObject({ ghi_chu: chu(2000) });
export const ReportCustomerDecisionBody = z.strictObject({
  dong_y: z.boolean(),
  /** Bắt buộc khi khách yêu cầu sửa. */
  noi_dung: text(4000),
  /** `bc_khManual_`: kênh khách xác nhận, người xác nhận và bằng chứng là bắt buộc. */
  kenh: chu(100),
  nguoi_xac_nhan: chu(200),
  file_bang_chung: link,
});
export const ReportFileBody = z.strictObject({
  ma_giao_dich: text(100),
  so_tiep_nhan: text(100),
  ngay_nop: ngay,
  file_da_ky: dsLink.default([]),
  file_tiep_nhan: dsLink.default([]),
});
export const ReportAuthorityResultBody = z.strictObject({
  ket_qua: z.enum(['chap_nhan', 'khong_chap_nhan']),
  ngay_chap_nhan: ngay,
  file_chap_nhan: dsLink.default([]),
  ghi_chu: text(2000),
});
export const ReportConfirmBody = z.strictObject({
  /** Mục kiểm tra đã đánh dấu (`muc_xac_nhan`). */
  muc: z
    .array(z.enum(['ket_qua', 'ky', 'mst', 'ma_gd', 'chap_nhan', 'han_nop']))
    .max(6)
    .default([]),
  kiem_tra_lai: z.boolean().default(false),
  ghi_chu: text(2000),
});
export const ReportSendResultBody = z.strictObject({
  /** Nơi đã gửi (email, Zalo…), như cột `GuiKetQuaToi` cũ. */
  gui_toi: chu(300),
});

type BaoCao = typeof baoCao.$inferSelect;
type CongViec = typeof congViec.$inferSelect;
interface DaKhoa {
  bc: BaoCao;
  viec: CongViec | null;
}

const tt = (bc: BaoCao) => (bc.trangThai ?? 'nhap') as TrangThaiBaoCao;
const coCua = (bc: BaoCao): CoQuyTrinh => ({
  can_duyet_gd: bc.canDuyetGd,
  can_duyet_kh: bc.canDuyetKh,
  can_xac_nhan: bc.canXacNhan,
  can_nop_cq: bc.canNopCq,
  can_chap_nhan: bc.canChapNhan,
});
const ngayVn = (s: string) => s.split('-').reverse().join('/');

@Injectable()
export class BaoCaoService {
  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(ENV) private readonly env: Env,
    private readonly scope: ScopeService,
    private readonly audit: AuditService,
    private readonly duyet: DuyetViecService,
    private readonly tasks: TasksService,
  ) {}

  /** Scope `kh` (`TABLE_ACL.BaoCao`); v1 chỉ nhân viên (khách duyệt trong app ở lát f). */
  private trongPhamVi(actor: UserActor): SQL {
    chiNhanVien(actor);
    return and(
      isNull(baoCao.deletedAt),
      this.scope.khachCondition(actor, sql`${baoCao.khachHangId}`),
    )!;
  }

  /* ───────────────────────────── Đọc ───────────────────────────── */

  async list(actor: UserActor, query: z.infer<typeof ReportQuery>) {
    const q = query.q ? like(query.q) : undefined;
    const ds = await this.db
      .select()
      .from(baoCao)
      .where(
        and(
          this.trongPhamVi(actor),
          eq(baoCao.luuTru, false),
          q ? ilike(baoCao.code, q) : undefined,
          query.khach_hang_id ? eq(baoCao.khachHangId, query.khach_hang_id) : undefined,
          query.trang_thai ? eq(baoCao.trangThai, query.trang_thai) : undefined,
          query.ky ? eq(baoCao.ky, query.ky) : undefined,
          query.loai_bc ? eq(baoCao.loaiBc, query.loai_bc) : undefined,
          query.nguoi_lap ? eq(baoCao.nguoiLap, query.nguoi_lap) : undefined,
          truocCursor(baoCao.code, query.cursor),
        ),
      )
      .orderBy(...moiNhatTruoc(baoCao.code))
      .limit(query.limit + 1);
    const page = paginate(ds, query.limit);
    return { rows: await this.rows(actor, this.db, page.rows), next_cursor: page.next_cursor };
  }

  private async rows(actor: Actor, tx: DbOrTx, ds: BaoCao[]) {
    const khIds = [...new Set(ds.map((b) => b.khachHangId).filter((x): x is string => !!x))];
    const kh = new Map(
      (khIds.length
        ? await tx
            .select({ id: khachHang.id, code: khachHang.code, ten: khachHang.tenDn })
            .from(khachHang)
            .where(inArray(khachHang.id, khIds))
        : []
      ).map((k) => [k.id, k]),
    );
    const ten = await tenNguoiDung(
      tx,
      ds.map((b) => b.nguoiLap),
    );
    return ds.map((b) =>
      sanitize(actor, 'bao_cao', {
        ...raApi(b),
        ma_khach: b.khachHangId ? (kh.get(b.khachHangId)?.code ?? null) : null,
        ten_khach: b.khachHangId ? (kh.get(b.khachHangId)?.ten ?? null) : null,
        ten_nguoi_lap: ten(b.nguoiLap),
      }),
    );
  }

  async get(actor: UserActor, id: string) {
    const [bc] = await this.db
      .select()
      .from(baoCao)
      .where(and(eq(baoCao.id, id), this.trongPhamVi(actor)));
    if (!bc) throw notFound('Không tìm thấy báo cáo hoặc bạn không có quyền.');
    return this.view(actor, this.db, bc);
  }

  /** Cho module file (ADR-003): phiếu trong phạm vi và khách của nó. */
  async choTep(tx: DbOrTx, actor: UserActor, id: string) {
    const [bc] = await tx
      .select({ khachHangId: baoCao.khachHangId, luuTru: baoCao.luuTru })
      .from(baoCao)
      .where(and(eq(baoCao.id, id), this.trongPhamVi(actor)));
    if (!bc) throw notFound('Không tìm thấy báo cáo hoặc bạn không có quyền.');
    return {
      khach_hang_id: bc.khachHangId,
      khong_tai: bc.luuTru ? 'Báo cáo đã lưu trữ, không tải thêm file.' : null,
    };
  }

  /** `bc_detail_` + `bc_actions_` + `bc_checklist_`. */
  private async view(actor: UserActor, tx: DbOrTx, bc: BaoCao) {
    const [row] = await this.rows(actor, tx, [bc]);
    const lich = await tx
      .select()
      .from(baoCaoLichSu)
      .where(and(eq(baoCaoLichSu.baoCaoId, bc.id), isNull(baoCaoLichSu.deletedAt)))
      .orderBy(asc(baoCaoLichSu.luc), asc(baoCaoLichSu.createdAt));
    const yc = await tx
      .select()
      .from(baoCaoYeuCau)
      .where(and(eq(baoCaoYeuCau.baoCaoId, bc.id), isNull(baoCaoYeuCau.deletedAt)))
      .orderBy(asc(baoCaoYeuCau.createdAt));
    const ten = await tenNguoiDung(tx, [
      ...lich.map((l) => l.nguoiThaoTac),
      ...yc.map((y) => y.nguoiYeuCau),
    ]);
    const tham_gia = await thamGiaPhieu(tx, bc.id);
    return {
      ...row,
      id: bc.id,
      code: bc.code,
      version: bc.version,
      loai_bc: bc.loaiBc,
      ky: bc.ky,
      lich_su: lich.map((l) => ({
        luc: l.luc?.toISOString() ?? null,
        nguoi_thao_tac: l.nguoiThaoTac,
        ten_nguoi_thao_tac: ten(l.nguoiThaoTac),
        hanh_dong: l.hanhDong,
        noi_dung: l.noiDung,
        file: l.file,
      })),
      yeu_cau: yc.map((y) => ({
        id: y.id,
        cap: y.cap,
        noi_dung: y.noiDung,
        han_xu_ly: y.hanXuLy,
        nguoi_yeu_cau: y.nguoiYeuCau,
        ten_nguoi_yeu_cau: ten(y.nguoiYeuCau),
        trang_thai: y.trangThai,
        ghi_chu_xu_ly: y.ghiChuXuLy,
        ngay_xu_ly: y.ngayXuLy,
      })),
      thao_tac: thao_tac_cho_phep({
        trang_thai: tt(bc),
        can_nop_cq: bc.canNopCq,
        la_khach: false,
        la_nguoi_lap: bc.nguoiLap === actor.id,
        cho_tu_duyet: false,
        da_duyet_cap_1: !!bc.nguoiDuyetC1 && bc.nguoiDuyetC1 === actor.id,
        da_gui_hoac_sua: tham_gia.gui_hoac_sua.has(actor.id),
        da_nop: tham_gia.nop.has(actor.id),
        quyen: {
          lap: can(actor, 'BC_LAP'),
          duyet_1: can(actor, 'BC_DUYET1'),
          duyet_2: can(actor, 'BC_DUYET2'),
          xac_nhan: can(actor, 'BC_XACNHAN'),
          khach_duyet: false,
        },
      }),
      muc_xac_nhan: muc_xac_nhan(coCua(bc)),
    };
  }

  /* ───────────────────────────── Khóa, ghi ───────────────────────────── */

  /**
   * Khóa theo thứ tự advisory → việc → phiếu. Việc gắn phiếu đọc không khóa trước để biết khóa gì; `cong_viec_id`
   * không đổi qua API báo cáo, nên kiểm lại sau khi đã giữ khóa phiếu là đủ.
   */
  private async khoa(
    tx: DbOrTx,
    actor: UserActor,
    id: string,
    version: number | null,
  ): Promise<DaKhoa> {
    const [s] = await tx
      .select({ congViecId: baoCao.congViecId })
      .from(baoCao)
      .where(and(eq(baoCao.id, id), this.trongPhamVi(actor)));
    if (!s) throw notFound('Không tìm thấy báo cáo hoặc bạn không có quyền.');
    return this.khoaPhieu(tx, id, s.congViecId, version);
  }

  /** Phần khóa dùng chung với trang công khai (đã biết phiếu qua link). */
  async khoaPhieu(
    tx: DbOrTx,
    id: string,
    congViecId: string | null,
    version: number | null,
  ): Promise<DaKhoa> {
    let viec: CongViec | null = null;
    if (congViecId) {
      await this.duyet.khoaSoTruoc(tx, congViecId);
      [viec = null] = await tx
        .select()
        .from(congViec)
        .where(eq(congViec.id, congViecId))
        .for('update');
    }
    const [bc] = await tx.select().from(baoCao).where(eq(baoCao.id, id)).for('update');
    if (!bc || bc.deletedAt) throw notFound('Không tìm thấy báo cáo hoặc bạn không có quyền.');
    if (bc.congViecId !== congViecId) throw versionConflict();
    if (version !== null && bc.version !== version) throw versionConflict();
    return { bc, viec };
  }

  private async ghiPhieu(
    tx: DbOrTx,
    actor: UserActor | null,
    cur: BaoCao,
    patch: Partial<typeof baoCao.$inferInsert>,
    action: string,
    ctx: RequestContext,
  ): Promise<BaoCao> {
    const [row] = await tx
      .update(baoCao)
      .set({
        ...patch,
        version: cur.version + 1,
        updatedAt: new Date(),
        updatedBy: actor?.id ?? null,
      })
      .where(eq(baoCao.id, cur.id))
      .returning();
    await this.audit.record(
      { actor, action, entity: 'ops.bao_cao', entityId: cur.id, before: cur, after: row, ctx },
      tx,
    );
    return row!;
  }

  async lichSu(
    tx: DbOrTx,
    bcId: string,
    nguoi: string | null,
    hanhDong: readonly string[],
    noiDung: string | null,
    file: string | null = null,
  ): Promise<void> {
    if (!hanhDong.length) return;
    const luc = new Date();
    await tx.insert(baoCaoLichSu).values(
      hanhDong.map((hd, i) => ({
        code: randomUUID(),
        baoCaoId: bcId,
        // Cùng thao tác ghi nhiều dòng (vd. duyệt rồi hoàn tất): giữ đúng thứ tự khi sắp theo `luc`.
        luc: new Date(luc.getTime() + i),
        nguoiThaoTac: nguoi,
        hanhDong: hd,
        noiDung: i === 0 ? noiDung : null,
        file: i === 0 ? file : null,
        createdBy: nguoi,
        updatedBy: nguoi,
      })),
    );
  }

  private async themYeuCau(
    tx: DbOrTx,
    bcId: string,
    nguoi: string | null,
    yc: readonly YeuCauBoSung[],
  ) {
    if (!yc.length) return;
    await tx.insert(baoCaoYeuCau).values(
      yc.map((y) => ({
        code: randomUUID(),
        baoCaoId: bcId,
        cap: y.cap,
        noiDung: y.noi_dung,
        hanXuLy: y.han_xu_ly,
        nguoiYeuCau: nguoi,
        trangThai: 'chua_xu_ly',
        createdBy: nguoi,
        updatedBy: nguoi,
      })),
    );
  }

  /** Công việc gắn phiếu theo `dong_bo_viec_tu_phieu` (chốt 2026-12-11). */
  async dongBoViec(
    tx: DbOrTx,
    actor: UserActor | null,
    viec: CongViec | null,
    cv: ChuyenBaoCao['cong_viec'],
    ctx: RequestContext,
  ): Promise<void> {
    if (!viec || viec.deletedAt || !cv) return;
    const n = await this.duyet.nguCanh(tx, viec);
    const patch = dong_bo_viec_tu_phieu({
      can_xac_nhan: n.can_xac_nhan,
      trang_thai_viec: viec.trangThai,
      tien_do_viec: viec.tienDo === null ? null : Number(viec.tienDo),
      cong_viec: cv,
    });
    if (patch) await this.tasks.dongBoTuBaoCao(tx, actor, viec, patch, n, ctx);
  }

  /** Chuyển trạng thái chung: ghi phiếu, lịch sử, yêu cầu, đồng bộ việc. */
  async apDung(
    tx: DbOrTx,
    actor: UserActor | null,
    k: DaKhoa,
    p: {
      chuyen: ChuyenBaoCao & { yeu_cau?: YeuCauBoSung[] };
      patch?: Partial<typeof baoCao.$inferInsert>;
      hanhDong: readonly string[];
      noiDung?: string | null;
      file?: string | null;
      action: string;
      ctx: RequestContext;
    },
  ): Promise<BaoCao> {
    const row = await this.ghiPhieu(
      tx,
      actor,
      k.bc,
      { ...p.patch, trangThai: p.chuyen.trang_thai },
      p.action,
      p.ctx,
    );
    await this.lichSu(tx, row.id, actor?.id ?? null, p.hanhDong, p.noiDung ?? null, p.file);
    await this.themYeuCau(tx, row.id, actor?.id ?? null, p.chuyen.yeu_cau ?? []);
    await this.dongBoViec(tx, actor, k.viec, p.chuyen.cong_viec, p.ctx);
    await this.baoTin(tx, actor?.id ?? null, row);
    return row;
  }

  /** `bc_notify_`, `bc_notifyConfirmers_`: báo người cần làm bước kế tiếp. */
  private async baoTin(tx: DbOrTx, nguoiGui: string | null, bc: BaoCao): Promise<void> {
    const trang = tt(bc);
    const tieu = `${bc.loaiBc ?? 'Báo cáo'} ${bc.ky ?? ''} (${bc.code})`.replace(/\s+/g, ' ');
    let den: (string | null)[] = [];
    let tieuDe = '';
    if (trang === 'cho_tn_duyet') {
      den = [await this.nguoiDuyetCap1(tx, bc)];
      tieuDe = `Chờ bạn duyệt: ${tieu}`;
    } else if (trang === 'cho_gd_duyet') {
      const { gui_hoac_sua } = await thamGiaPhieu(tx, bc.id);
      den = (await nguoiCoQuyen(tx, 'BC_DUYET2')).filter(
        (u) => u !== bc.nguoiDuyetC1 && !gui_hoac_sua.has(u),
      );
      tieuDe = `Chờ duyệt cấp 2: ${tieu}`;
    } else if (trang === 'cho_ql_xac_nhan') {
      const { nop } = await thamGiaPhieu(tx, bc.id);
      den = (await nguoiCoQuyen(tx, 'BC_XACNHAN')).filter((u) => u !== bc.nguoiLap && !nop.has(u));
      tieuDe = `Chờ xác nhận đã nộp: ${tieu}`;
    } else if (['tra_ve', 'da_duyet', 'cho_kh_duyet', 'hoan_tat'].includes(trang)) {
      den = [bc.nguoiLap];
      tieuDe = `${NHAN_TT[trang] ?? trang}: ${tieu}`;
    }
    if (!den.length) return;
    await guiThongBao(tx, {
      den,
      nguoiGui,
      loai: 'bc',
      tieuDe,
      noiDung: bc.hanNop ? `Hạn nộp ${ngayVn(bc.hanNop)}` : null,
      link: `reports/${bc.id}`,
    });
  }

  /** `bc_approver1_`: quản lý trực tiếp của người lập, rồi trưởng nhóm của khách. */
  async nguoiDuyetCap1(tx: DbOrTx, bc: BaoCao): Promise<string | null> {
    const [u] = bc.nguoiLap
      ? await tx.select({ ql: users.quanLyTrucTiep }).from(users).where(eq(users.id, bc.nguoiLap))
      : [];
    const [kh] = bc.khachHangId
      ? await tx
          .select({ tn: khachHang.truongNhom })
          .from(khachHang)
          .where(eq(khachHang.id, bc.khachHangId))
      : [];
    return nguoi_duyet_cap_1(u?.ql ?? null, kh?.tn ?? null);
  }

  /** Quy trình hiện hành của loại báo cáo (`bc_rule_`, Q7: thiếu dòng thì mặc định chỉ TN duyệt). */
  private async quyTrinh(tx: DbOrTx, loaiBc: string, ps: string | null): Promise<QuyTrinhDuyet> {
    const dong = await tx
      .select()
      .from(quyTrinhDuyet)
      .where(and(eq(quyTrinhDuyet.loaiBc, loaiBc), isNull(quyTrinhDuyet.deletedAt)));
    return chon_quy_trinh(
      dong.map((r) => ({
        loai_bc: r.loaiBc,
        tinh_trang_ps: r.tinhTrangPs,
        duyet_tn: r.duyetTn,
        duyet_gd: r.duyetGd,
        duyet_kh: r.duyetKh,
        xac_nhan_sau_nop: r.xacNhanSauNop,
        nop_cq: r.nopCq,
        cho_chap_nhan: r.choChapNhan,
        bat_buoc_file: r.batBuocFile,
      })),
      loaiBc,
      ps,
    );
  }

  /* ───────────────────────────── Lập, sửa ───────────────────────────── */

  /** Lập phiếu tay (hệ cũ cho nhiều phiếu cùng loại, kỳ). Cờ quy trình chốt lại khi gửi duyệt. */
  async create(
    tx: DbOrTx,
    actor: UserActor,
    input: z.infer<typeof ReportCreateBody>,
    ctx: RequestContext,
  ) {
    chiNhanVien(actor);
    const [kh] = await tx
      .select({ id: khachHang.id })
      .from(khachHang)
      .where(
        and(
          eq(khachHang.id, input.khach_hang_id),
          isNull(khachHang.deletedAt),
          this.scope.customerCondition(actor, KH_COLS),
        ),
      );
    if (!kh) throw invalid('Khách hàng không tồn tại hoặc ngoài phạm vi của bạn.');
    await kiemThamChieuTep(tx, 'bao_cao', null, input.file_dinh_kem ?? []);
    const co = chot_co_quy_trinh(await this.quyTrinh(tx, input.loai_bc, input.tinh_trang_ps));
    const [row] = await tx
      .insert(baoCao)
      .values({
        code: await nextCode(tx, 'ops.bao_cao'),
        khachHangId: input.khach_hang_id,
        loaiBc: input.loai_bc,
        ky: input.ky,
        ngayDauKy: ngay_dau_ky(input.ky),
        tinhTrangPs: input.tinh_trang_ps,
        nguoiLap: actor.id,
        ngayLap: ngay_viet_nam(),
        hanNop: input.han_nop ?? null,
        fileDinhKem: input.file_dinh_kem ?? [],
        ghiChu: input.ghi_chu ?? null,
        trangThai: 'nhap',
        canDuyetGd: co.can_duyet_gd,
        canDuyetKh: co.can_duyet_kh,
        canXacNhan: co.can_xac_nhan,
        canNopCq: co.can_nop_cq,
        canChapNhan: co.can_chap_nhan,
        createdBy: actor.id,
        updatedBy: actor.id,
      })
      .returning();
    await this.audit.record(
      { actor, action: 'bao_cao.tao', entity: 'ops.bao_cao', entityId: row!.id, after: row, ctx },
      tx,
    );
    await this.lichSu(tx, row!.id, actor.id, ['tao'], null);
    return this.view(actor, tx, row!);
  }

  /** Chỉ sửa khi Nháp hoặc Trả về (`edit` của `bc_actions_`). */
  async update(
    actor: UserActor,
    id: string,
    version: number,
    input: z.infer<typeof ReportPatchBody>,
    ctx: RequestContext,
  ) {
    return this.db.transaction(async (tx) => {
      const k = await this.khoa(tx, actor, id, version);
      this.kiemQuyen(actor, 'BC_LAP');
      const trang = tt(k.bc);
      if (trang !== 'nhap' && trang !== 'tra_ve') {
        throw new LoiNghiepVu(
          'sai_trang_thai',
          `Báo cáo đang "${NHAN_TT[trang] ?? trang}" – chỉ sửa khi Nháp hoặc Trả về.`,
        );
      }
      await kiemThamChieuTep(tx, 'bao_cao', id, input.file_dinh_kem ?? []);
      const patch: Partial<typeof baoCao.$inferInsert> = {};
      if (input.tinh_trang_ps !== undefined) patch.tinhTrangPs = input.tinh_trang_ps;
      if (input.han_nop !== undefined) patch.hanNop = input.han_nop;
      if (input.file_dinh_kem !== undefined) patch.fileDinhKem = input.file_dinh_kem;
      if (input.ghi_chu !== undefined) patch.ghiChu = input.ghi_chu;
      const row = await this.ghiPhieu(tx, actor, k.bc, patch, 'bao_cao.sua', ctx);
      return this.view(actor, tx, row);
    });
  }

  private kiemQuyen(actor: UserActor, ma: Parameters<typeof can>[1]) {
    if (!can(actor, ma)) {
      throw new ProblemError(403, 'forbidden', 'Bạn không có quyền thực hiện thao tác này.');
    }
  }

  /* ───────────────────────────── Luồng duyệt ───────────────────────────── */

  /** `bc_submit_`: chốt cờ quy trình theo cấu hình hiện hành; gửi lại sau Trả về thì phải xử lý hết yêu cầu. */
  async submit(
    tx: DbOrTx,
    actor: UserActor,
    id: string,
    version: number,
    input: z.infer<typeof ReportSubmitBody>,
    ctx: RequestContext,
  ) {
    const k = await this.khoa(tx, actor, id, version);
    const bc = k.bc;
    await kiemThamChieuTep(tx, 'bao_cao', bc.id, input.file);
    const file = [...new Set([...(bc.fileDinhKem ?? []), ...input.file])];
    const mo = await tx
      .select({ id: baoCaoYeuCau.id })
      .from(baoCaoYeuCau)
      .where(
        and(
          eq(baoCaoYeuCau.baoCaoId, bc.id),
          isNull(baoCaoYeuCau.deletedAt),
          eq(baoCaoYeuCau.trangThai, 'chua_xu_ly'),
        ),
      );
    const kq = gui_duyet_bao_cao({
      co_quyen: can(actor, 'BC_LAP'),
      trang_thai: tt(bc),
      quy_trinh: await this.quyTrinh(tx, bc.loaiBc ?? '', bc.tinhTrangPs),
      so_yeu_cau_mo: mo.length,
      co_file: file.length > 0,
    });
    const row = await this.apDung(tx, actor, k, {
      chuyen: kq,
      patch: {
        fileDinhKem: file,
        canDuyetGd: kq.co.can_duyet_gd,
        canDuyetKh: kq.co.can_duyet_kh,
        canXacNhan: kq.co.can_xac_nhan,
        canNopCq: kq.co.can_nop_cq,
        canChapNhan: kq.co.can_chap_nhan,
      },
      hanhDong: [kq.hanh_dong],
      noiDung: input.ghi_chu ?? null,
      file: file.join('\n') || null,
      action: `bao_cao.${kq.hanh_dong}`,
      ctx,
    });
    return this.view(actor, tx, row);
  }

  /** `bc_approve_`: cấp theo trạng thái; cấp 2 không do người đã duyệt cấp 1 (điểm kiểm soát 3). */
  async approve(
    tx: DbOrTx,
    actor: UserActor,
    id: string,
    version: number,
    input: z.infer<typeof ReportApproveBody>,
    ctx: RequestContext,
  ) {
    const k = await this.khoa(tx, actor, id, version);
    const bc = k.bc;
    const hom_nay = ngay_viet_nam();
    const kq = duyet_bao_cao({
      trang_thai: tt(bc),
      co: coCua(bc),
      la_nguoi_lap: bc.nguoiLap === actor.id,
      cho_tu_duyet: false,
      co_quyen: (cap) => can(actor, cap === 1 ? 'BC_DUYET1' : 'BC_DUYET2'),
      nguoi_xem: actor.id,
      nguoi_duyet_c1: bc.nguoiDuyetC1,
      da_gui_hoac_sua: (await thamGiaPhieu(tx, bc.id)).gui_hoac_sua.has(actor.id),
      hom_nay,
    });
    const row = await this.apDung(tx, actor, k, {
      chuyen: kq,
      patch:
        kq.cap === 1
          ? { nguoiDuyetC1: actor.id, ngayDuyetC1: hom_nay }
          : { nguoiDuyetC2: actor.id, ngayDuyetC2: hom_nay },
      hanhDong: hanh_dong_lich_su({
        thao_tac: 'approve',
        cap: kq.cap,
        trang_thai_moi: kq.trang_thai,
      }),
      noiDung: input.ghi_chu ?? null,
      action: `bao_cao.duyet_cap_${kq.cap}`,
      ctx,
    });
    return this.view(actor, tx, row);
  }

  /** `bc_reject_`: trả về kèm mục yêu cầu bổ sung (cấp theo trạng thái đang chờ). */
  async returnReport(
    tx: DbOrTx,
    actor: UserActor,
    id: string,
    version: number,
    input: z.infer<typeof ReportReturnBody>,
    ctx: RequestContext,
  ) {
    const k = await this.khoa(tx, actor, id, version);
    const kq = tra_ve_bao_cao({
      trang_thai: tt(k.bc),
      co_quyen: (cap) => can(actor, cap === 1 ? 'BC_DUYET1' : 'BC_DUYET2'),
      muc: input.muc,
      hom_nay: ngay_viet_nam(),
    });
    const row = await this.apDung(tx, actor, k, {
      chuyen: kq,
      hanhDong: hanh_dong_lich_su({ thao_tac: 'reject', trang_thai_moi: kq.trang_thai }),
      noiDung: kq.yeu_cau.map((y) => y.noi_dung).join('; '),
      action: 'bao_cao.tra_ve',
      ctx,
    });
    return this.view(actor, tx, row);
  }

  /** `bc_resolve_`: ghi cách đã xử lý một mục yêu cầu (phiếu ở Trả về). */
  async resolve(
    tx: DbOrTx,
    actor: UserActor,
    id: string,
    yeuCauId: string,
    version: number,
    input: z.infer<typeof ReportResolveBody>,
    ctx: RequestContext,
  ) {
    const k = await this.khoa(tx, actor, id, version);
    kiem_xu_ly_yeu_cau(can(actor, 'BC_LAP'), tt(k.bc), input.ghi_chu);
    const [yc] = await tx
      .select()
      .from(baoCaoYeuCau)
      .where(
        and(
          eq(baoCaoYeuCau.id, yeuCauId),
          eq(baoCaoYeuCau.baoCaoId, k.bc.id),
          isNull(baoCaoYeuCau.deletedAt),
        ),
      )
      .for('update');
    if (!yc) throw notFound('Không tìm thấy mục yêu cầu.');
    if (yc.trangThai === 'da_xu_ly') {
      throw new LoiNghiepVu('da_xu_ly', 'Mục yêu cầu này đã được xử lý.');
    }
    await tx
      .update(baoCaoYeuCau)
      .set({
        trangThai: 'da_xu_ly',
        ghiChuXuLy: input.ghi_chu,
        ngayXuLy: ngay_viet_nam(),
        version: yc.version + 1,
        updatedAt: new Date(),
        updatedBy: actor.id,
      })
      .where(eq(baoCaoYeuCau.id, yc.id));
    // Phiếu tăng version: người khác đang xem phiếu thấy có thay đổi.
    const row = await this.ghiPhieu(tx, actor, k.bc, {}, 'bao_cao.xu_ly_yeu_cau', ctx);
    await this.lichSu(
      tx,
      row.id,
      actor.id,
      hanh_dong_lich_su({ thao_tac: 'resolve', trang_thai_moi: tt(row) }),
      `Xử lý yêu cầu: ${yc.noiDung ?? ''} → ${input.ghi_chu}`,
    );
    return this.view(actor, tx, row);
  }

  /**
   * `bc_sendKH_` phần link: thu hồi link cũ, cấp link mới (`sys.public_link`, ADR-009 mục 5), ghi ngày gửi.
   * Không gửi email: trả nội dung để nhân viên tự gửi. Token dựng lại từ id link (gửi lại cùng
   * Idempotency-Key ra đúng link cũ).
   */
  async sendCustomer(
    tx: DbOrTx,
    actor: UserActor,
    id: string,
    version: number,
    ctx: RequestContext,
  ) {
    const k = await this.khoa(tx, actor, id, version);
    this.kiemQuyen(actor, 'BC_LAP');
    if (tt(k.bc) !== 'cho_kh_duyet') {
      throw new LoiNghiepVu('sai_trang_thai', 'Báo cáo không ở bước chờ khách duyệt.');
    }
    const soNgay = Math.max(1, Number(await caiDatChu(tx, 'BC_HanLinkNgay', '14')) || 14);
    const het_han = new Date(Date.now() + soNgay * 86_400_000);
    const han = ngay_viet_nam(het_han);
    const linkId = await taoLink(tx, this.env.JWT_ACCESS_SECRET, {
      mucDich: MUC_DICH_DUYET_BAO_CAO,
      doiTuongId: k.bc.id,
      hetHan: han,
      nguoiTao: actor.id,
    });
    const row = await this.ghiPhieu(
      tx,
      actor,
      k.bc,
      { ngayGuiKh: new Date() },
      'bao_cao.gui_kh',
      ctx,
    );
    await this.lichSu(
      tx,
      row.id,
      actor.id,
      hanh_dong_lich_su({ thao_tac: 'sendKH', trang_thai_moi: tt(row) }),
      `Tạo link khách duyệt, hạn ${ngayVn(han)}`,
    );
    return {
      bao_cao: await this.view(actor, tx, row),
      link_id: linkId,
      het_han: han,
      cong_ty: await caiDatChu(tx, 'TenCongTy'),
      ten_khach: row.khachHangId
        ? ((
            await tx
              .select({ ten: khachHang.tenDn })
              .from(khachHang)
              .where(eq(khachHang.id, row.khachHangId))
          )[0]?.ten ?? null)
        : null,
    };
  }

  /** Dựng link và nội dung gửi khách (không lưu token). */
  noiDungGuiKhach(r: Awaited<ReturnType<BaoCaoService['sendCustomer']>>) {
    const { link_id, cong_ty, ten_khach, ...out } = r;
    const token = tokenCuaLink(this.env.JWT_ACCESS_SECRET, link_id);
    const url = `${this.env.WEB_BASE_URL.replace(/\/$/, '')}/duyet-bao-cao/${token}`;
    const bc = out.bao_cao;
    return {
      ...out,
      link: url,
      noi_dung_mau:
        `Kính gửi ${ten_khach ?? 'Quý khách'}, ${cong_ty || 'chúng tôi'} gửi Quý khách ${bc.loai_bc ?? 'báo cáo'} ` +
        `kỳ ${bc.ky ?? ''} (${bc.code}) để xem và duyệt trước khi nộp. Quý khách bấm Đồng ý hoặc ghi nội dung ` +
        `cần chỉnh sửa tại: ${url} (link dùng đến hết ngày ${ngayVn(out.het_han)}).`,
    };
  }

  /** `bc_khManual_`: nhân viên ghi nhận khách đã duyệt / yêu cầu sửa qua kênh khác; link đang mở bị thu hồi. */
  async customerDecision(
    tx: DbOrTx,
    actor: UserActor,
    id: string,
    version: number,
    input: z.infer<typeof ReportCustomerDecisionBody>,
    ctx: RequestContext,
  ) {
    const k = await this.khoa(tx, actor, id, version);
    const kq = khach_quyet_bao_cao({
      co_quyen: can(actor, 'BC_LAP'),
      trang_thai: tt(k.bc),
      co: coCua(k.bc),
      dong_y: input.dong_y,
      noi_dung: input.noi_dung,
      hom_nay: ngay_viet_nam(),
    });
    await kiemThamChieuTep(tx, 'bao_cao', k.bc.id, [input.file_bang_chung]);
    await this.thuHoiLink(tx, k.bc.id);
    const boi = `${input.nguoi_xac_nhan} (qua ${input.kenh}, NV ghi nhận)`;
    const row = await this.apDung(tx, actor, k, {
      chuyen: kq,
      patch: { khDuyetLuc: new Date(), khDuyetBoi: boi, khYKien: input.noi_dung ?? null },
      hanhDong: hanh_dong_lich_su({ thao_tac: 'khManual', trang_thai_moi: kq.trang_thai }),
      noiDung: [boi, input.noi_dung].filter(Boolean).join(': '),
      file: input.file_bang_chung,
      action: input.dong_y ? 'bao_cao.kh_duyet_ghi_thay' : 'bao_cao.kh_yeu_cau_sua_ghi_thay',
      ctx,
    });
    return this.view(actor, tx, row);
  }

  async thuHoiLink(tx: DbOrTx, bcId: string): Promise<void> {
    await tx
      .update(publicLink)
      .set({ thuHoiLuc: new Date() })
      .where(
        and(
          eq(publicLink.mucDich, MUC_DICH_DUYET_BAO_CAO),
          eq(publicLink.doiTuongId, bcId),
          isNull(publicLink.thuHoiLuc),
        ),
      );
  }

  /** `bc_filed_`: nộp cơ quan, lần nộp +1, xóa kết quả của lần trước. */
  async file(
    tx: DbOrTx,
    actor: UserActor,
    id: string,
    version: number,
    input: z.infer<typeof ReportFileBody>,
    ctx: RequestContext,
  ) {
    const k = await this.khoa(tx, actor, id, version);
    const bc = k.bc;
    const hom_nay = ngay_viet_nam();
    await kiemThamChieuTep(tx, 'bao_cao', bc.id, [...input.file_da_ky, ...input.file_tiep_nhan]);
    const fileDaKy = input.file_da_ky.length ? input.file_da_ky : (bc.fileDaKy ?? []);
    const kq = nop_co_quan({
      co_quyen: can(actor, 'BC_LAP'),
      trang_thai: tt(bc),
      co: coCua(bc),
      bat_buoc_file: (await this.quyTrinh(tx, bc.loaiBc ?? '', bc.tinhTrangPs)).bat_buoc_file,
      co_file_da_ky: fileDaKy.length > 0,
      ma_giao_dich: input.ma_giao_dich,
      so_tiep_nhan: input.so_tiep_nhan,
      hom_nay,
    });
    const lan = (bc.lanNop ?? 0) + 1;
    const row = await this.apDung(tx, actor, k, {
      chuyen: kq,
      patch: {
        lanNop: lan,
        ngayNopCq: input.ngay_nop ?? hom_nay,
        maGiaoDich: input.ma_giao_dich ?? null,
        soTiepNhan: input.so_tiep_nhan ?? null,
        fileDaKy,
        fileTiepNhan: input.file_tiep_nhan,
        ketQuaCq: null,
        ngayChapNhan: null,
        fileChapNhan: [],
      },
      hanhDong: hanh_dong_lich_su({ thao_tac: 'filed', trang_thai_moi: kq.trang_thai }),
      noiDung: `Lần ${lan}${input.ma_giao_dich ? ` – mã GD ${input.ma_giao_dich}` : ''}${
        input.so_tiep_nhan ? ` – số TN ${input.so_tiep_nhan}` : ''
      }`,
      file: [...fileDaKy, ...input.file_tiep_nhan].join('\n') || null,
      action: 'bao_cao.nop_cq',
      ctx,
    });
    return this.view(actor, tx, row);
  }

  /** `bc_accepted_` (không ghi giấy phép ĐKDN mới vào khách hàng: ngoài phạm vi lát e). */
  async authorityResult(
    tx: DbOrTx,
    actor: UserActor,
    id: string,
    version: number,
    input: z.infer<typeof ReportAuthorityResultBody>,
    ctx: RequestContext,
  ) {
    const k = await this.khoa(tx, actor, id, version);
    const hom_nay = ngay_viet_nam();
    const kq = ket_qua_co_quan({
      co_quyen: can(actor, 'BC_LAP'),
      trang_thai: tt(k.bc),
      co: coCua(k.bc),
      ket_qua: input.ket_qua,
      co_file: input.file_chap_nhan.length > 0,
      ghi_chu: input.ghi_chu,
      hom_nay,
    });
    await kiemThamChieuTep(tx, 'bao_cao', k.bc.id, input.file_chap_nhan);
    const chapNhan = input.ket_qua === 'chap_nhan';
    const row = await this.apDung(tx, actor, k, {
      chuyen: kq,
      patch: {
        ketQuaCq: input.ket_qua,
        // Không chấp nhận cũng giữ file thông báo của cơ quan (`bc_accepted_`).
        fileChapNhan: input.file_chap_nhan,
        ...(chapNhan ? { ngayChapNhan: input.ngay_chap_nhan ?? hom_nay } : {}),
      },
      hanhDong: hanh_dong_lich_su({ thao_tac: 'accepted', trang_thai_moi: kq.trang_thai }),
      noiDung: input.ghi_chu ?? null,
      file: input.file_chap_nhan.join('\n') || null,
      action: chapNhan ? 'bao_cao.cq_chap_nhan' : 'bao_cao.cq_tu_choi',
      ctx,
    });
    // `bc_accepted_` báo người duyệt cấp 1 khi cơ quan từ chối; người lập đã được báo qua `baoTin`.
    if (!chapNhan) {
      const c1 = await this.nguoiDuyetCap1(tx, row);
      if (c1 !== row.nguoiLap) {
        await guiThongBao(tx, {
          den: [c1],
          nguoiGui: actor.id,
          loai: 'bc',
          tieuDe: `Cơ quan không chấp nhận: ${row.loaiBc ?? 'Báo cáo'} ${row.ky ?? ''} (${row.code})`,
          noiDung: input.ghi_chu ?? null,
          link: `reports/${row.id}`,
        });
      }
    }
    return this.view(actor, tx, row);
  }

  /** `bc_confirm_`: người nộp không tự xác nhận (kể cả quản trị); kiểm tra lại thì về Đã nộp. */
  async confirm(
    tx: DbOrTx,
    actor: UserActor,
    id: string,
    version: number,
    input: z.infer<typeof ReportConfirmBody>,
    ctx: RequestContext,
  ) {
    const k = await this.khoa(tx, actor, id, version);
    const hom_nay = ngay_viet_nam();
    const kq = xac_nhan_bao_cao({
      trang_thai: tt(k.bc),
      co: coCua(k.bc),
      la_nguoi_lap: k.bc.nguoiLap === actor.id,
      cho_tu_duyet: false,
      co_quyen: can(actor, 'BC_XACNHAN'),
      da_danh_dau: input.muc,
      da_nop: (await thamGiaPhieu(tx, k.bc.id)).nop.has(actor.id),
      kiem_tra_lai: input.kiem_tra_lai,
      ghi_chu: input.ghi_chu,
      hom_nay,
    });
    const xong = kq.trang_thai === 'hoan_tat';
    const row = await this.apDung(tx, actor, k, {
      chuyen: kq,
      // Kiểm tra lại: bỏ kết quả đã ghi (`bc_confirm_` xóa `KetQuaCQ`).
      patch: xong
        ? { nguoiXacNhan: actor.id, ngayXacNhan: hom_nay }
        : { ketQuaCq: null, ngayChapNhan: null },
      hanhDong: hanh_dong_lich_su({ thao_tac: 'confirm', trang_thai_moi: kq.trang_thai }),
      noiDung: input.ghi_chu ?? null,
      action: xong ? 'bao_cao.ql_xac_nhan' : 'bao_cao.kiem_tra_lai',
      ctx,
    });
    if (!xong) {
      await guiThongBao(tx, {
        den: [row.nguoiLap],
        nguoiGui: actor.id,
        loai: 'bc',
        tieuDe: `Kiểm tra lại kết quả nộp: ${row.loaiBc ?? 'Báo cáo'} ${row.ky ?? ''} (${row.code})`,
        noiDung: input.ghi_chu ?? null,
        link: `reports/${row.id}`,
      });
    }
    return this.view(actor, tx, row);
  }

  /** `bc_sendResult_` phần ghi nhận: phiếu nộp cơ quan đã hoàn tất; trả nội dung để nhân viên gửi. */
  async sendResult(
    tx: DbOrTx,
    actor: UserActor,
    id: string,
    version: number,
    input: z.infer<typeof ReportSendResultBody>,
    ctx: RequestContext,
  ) {
    const k = await this.khoa(tx, actor, id, version);
    this.kiemQuyen(actor, 'BC_LAP');
    if (tt(k.bc) !== 'hoan_tat' || !k.bc.canNopCq) {
      throw new LoiNghiepVu(
        'sai_trang_thai',
        'Chỉ gửi kết quả khi báo cáo nộp cơ quan đã hoàn tất.',
      );
    }
    const row = await this.ghiPhieu(
      tx,
      actor,
      k.bc,
      { ngayGuiKetQua: new Date(), guiKetQuaToi: input.gui_toi },
      'bao_cao.gui_ket_qua',
      ctx,
    );
    await this.lichSu(
      tx,
      row.id,
      actor.id,
      hanh_dong_lich_su({ thao_tac: 'sendResult', trang_thai_moi: tt(row) }),
      `Gửi tới ${input.gui_toi}`,
    );
    const bc = await this.view(actor, tx, row);
    const tep = [...(row.fileDaKy ?? []), ...(row.fileTiepNhan ?? []), ...(row.fileChapNhan ?? [])];
    return {
      bao_cao: bc,
      noi_dung_mau:
        `${row.loaiBc ?? 'Báo cáo'} kỳ ${row.ky ?? ''} (${row.code}) đã nộp cơ quan` +
        `${row.ngayNopCq ? ` ngày ${ngayVn(row.ngayNopCq)}` : ''}` +
        `${row.maGiaoDich ? `, mã giao dịch ${row.maGiaoDich}` : ''}` +
        `${row.ngayChapNhan ? `, được chấp nhận ngày ${ngayVn(row.ngayChapNhan)}` : ''}.` +
        (tep.length ? ` Hồ sơ gửi kèm: ${tep.length} file.` : ''),
      file: tep,
    };
  }
}
