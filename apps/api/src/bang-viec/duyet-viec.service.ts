/**
 * Duyệt việc trên Bảng việc, viết lại `BangViec.js:bv_onStatus_`, `bv_review_`, `bv_submit_`, `bv_myQueue_`,
 * `pm_tick_`, `pm_assertOpen_`. Quy tắc ở `@dnl/domain` (`bang-viec.ts`, `khoa-so.ts`); ở đây dựng ngữ cảnh
 * từ DB và ghi. `TasksService` gọi vào đây để mọi đường đổi trạng thái việc cần xác nhận đi chung một logic.
 *
 * Khác hệ cũ có chủ đích (2026-12-10, ADR-008): không đóng phiếu báo cáo dở dang; người đã làm hoặc đã gửi
 * duyệt không xác nhận; xem `phieu_khi_dong_viec`, `nguoi_da_lam_viec`.
 */
import { randomUUID } from 'node:crypto';
import {
  can_quan_ly_xac_nhan,
  chon_quy_trinh,
  cong_viec_da_dong,
  ENUM_VIEC_DINH_KY,
  duoc_duyet_viec,
  gui_duyet_viec,
  han_duyet,
  kiem_chua_khoa_so,
  LoiNghiepVu,
  ngay_viet_nam,
  nguoi_da_lam_viec,
  nguoi_duyet_mac_dinh,
  phieu_khi_dong_viec,
  tai_khoan_chua_doi_chieu,
  tai_khoan_doi_chieu,
  tick_doi_chieu,
  tien_do_checklist,
  tra_lai_viec,
  xac_nhan_viec,
  type BanGhiKhoa,
  type CauHinhBangViec,
  type DoiChieuTk,
  type MucLichSuDuyet,
  type PhieuCuaViec,
  type TrangThaiBaoCao,
} from '@dnl/domain';
import { Inject, Injectable } from '@nestjs/common';
import { and, asc, eq, inArray, isNull, sql } from 'drizzle-orm';
import { z } from 'zod';
import { AuditService, type RequestContext } from '../audit/audit.service.js';
import { can, type UserActor } from '../auth/actor.js';
import { khoaGhi, mangCuaActor, notFound, tenNguoiDung } from '../common/chung.js';
import { ngayLe } from '../common/du-lieu.js';
import { guiThongBao } from '../common/thong-bao.js';
import { DB, type Db, type DbOrTx } from '../db/client.js';
import {
  auditLog,
  baoCao,
  baoCaoLichSu,
  congViec,
  congViecChecklist,
  khachHang,
  khoaSo,
  mauCongViec,
  pmktThongTin,
  quyTrinhDuyet,
  users,
} from '../db/schema/index.js';
import { mangCongViec } from '../scope/mang-sql.js';
import { ScopeService } from '../scope/scope.service.js';
import { cauHinhCuaKy, gioVn, mauChoBang } from './du-lieu-thang.js';

/** Hành động trong nhật ký kiểm toán cho thấy một người đã làm việc (điểm kiểm soát 2). */
const NHAT_KY_DA_LAM: readonly string[] = [
  'cong_viec.tick',
  'cong_viec.doi_chieu',
  'cong_viec.gui_duyet',
];

export type CongViec = typeof congViec.$inferSelect;
type BaoCaoRow = typeof baoCao.$inferSelect;

export const ConfirmBody = z.strictObject({
  /** Chỉ số các mục kiểm tra đã tick (`duyet_muc` của cấu hình). */
  muc: z.array(z.number().int().min(0).max(49)).max(50).default([]),
  ghi_chu: z.string().trim().max(500).optional(),
});
export const ReturnBody = z.strictObject({
  ly_do: z.string().trim().min(1).max(500),
  /** Chỉ số (từ 0, theo thứ tự) các bước checklist làm sai: bỏ tick. */
  buoc: z.array(z.number().int().min(0).max(199)).max(200).default([]),
  /** Tài khoản đối chiếu sai: bỏ tick. */
  tai_khoan: z.array(z.string().trim().min(1).max(20)).max(50).default([]),
});
export const ReconcileBody = z.strictObject({
  tai_khoan: z.string().trim().min(1).max(20),
  xong: z.boolean(),
});

const RE_KY_THANG = /^\d{4}-(0[1-9]|1[0-2])$/;
const bayGio = () => gioVn(new Date().toISOString())!;
const lichSu = (x: unknown): MucLichSuDuyet[] => (Array.isArray(x) ? (x as MucLichSuDuyet[]) : []);
const doiChieu = (x: unknown): DoiChieuTk =>
  x && typeof x === 'object' && !Array.isArray(x) ? (x as DoiChieuTk) : {};

/** Ngữ cảnh duyệt của một việc. */
export interface NguCanhViec {
  cfg: CauHinhBangViec;
  ma_mau: string | null;
  can_xac_nhan: boolean;
  /** Việc nhập liệu PMKT của một tháng (`pm_assertOpen_`): mới chịu khóa sổ và đối chiếu tài khoản. */
  ky_nhap_lieu: string | null;
  checklist: (typeof congViecChecklist.$inferSelect)[];
  tk_can: string[];
  doi_chieu: DoiChieuTk;
  lich_su: MucLichSuDuyet[];
  nguoi_da_lam: string[];
  truong_nhom: string | null;
  bao_cao: BaoCaoRow | null;
}

@Injectable()
export class DuyetViecService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly scope: ScopeService,
    private readonly audit: AuditService,
  ) {}

  /** Cấu hình của tháng của việc (việc không theo tháng: tháng hiện tại). */
  private async cauHinhViec(tx: DbOrTx, ky: string | null) {
    const thang = ky && RE_KY_THANG.test(ky) ? ky : ngay_viet_nam().slice(0, 7);
    return (await cauHinhCuaKy(tx, thang, await mauChoBang(tx))).cfg;
  }

  /** Cấu hình, mã mẫu và kỳ nhập liệu (nếu là việc nhập liệu PMKT) của một việc. */
  private async loaiViec(
    tx: DbOrTx,
    v: Pick<CongViec, 'loai' | 'ky' | 'mauCongViecId' | 'khachHangId'>,
  ) {
    const cfg = await this.cauHinhViec(tx, v.ky);
    const [m] = v.mauCongViecId
      ? await tx
          .execute<{ code: string }>(
            sql`select code from ops.mau_cong_viec where id = ${v.mauCongViecId}`,
          )
          .then((r) => r.rows)
      : [];
    const ma_mau = m?.code ?? null;
    const ky_nhap_lieu =
      v.loai === 'dinh_ky' &&
      !!ma_mau &&
      ma_mau === cfg.pmkt_mau &&
      !!v.khachHangId &&
      RE_KY_THANG.test(v.ky ?? '')
        ? v.ky!
        : null;
    return { cfg, ma_mau, ky_nhap_lieu };
  }

  /**
   * Thứ tự khóa duy nhất: advisory (khách, tháng) → dòng việc → dòng phiếu báo cáo. Mọi đường ghi việc gọi hàm
   * này **trước** `SELECT … FOR UPDATE` dòng việc (khóa sổ lấy advisory trước rồi mới ghi việc), nên hai bên không
   * chờ nhau ngược chiều. Khách, kỳ, mẫu của việc không đổi qua API nên đọc không khóa là đủ.
   */
  async khoaSoTruoc(tx: DbOrTx, id: string): Promise<void> {
    const [v] = await tx
      .select({
        loai: congViec.loai,
        ky: congViec.ky,
        mauCongViecId: congViec.mauCongViecId,
        khachHangId: congViec.khachHangId,
      })
      .from(congViec)
      .where(eq(congViec.id, id));
    if (!v || v.loai !== 'dinh_ky' || !v.mauCongViecId) return;
    const { ky_nhap_lieu } = await this.loaiViec(tx, v);
    if (ky_nhap_lieu) await khoaGhi(tx, `khoa_so.${v.khachHangId}|${ky_nhap_lieu}`);
  }

  /**
   * Ngữ cảnh duyệt. `ghi`: gọi trong transaction ghi, khóa dòng phiếu báo cáo (sau dòng việc) để xét và hoàn
   * tất phiếu trên dữ liệu mới nhất.
   */
  async nguCanh(tx: DbOrTx, cur: CongViec, ghi = false): Promise<NguCanhViec> {
    const { cfg, ma_mau, ky_nhap_lieu } = await this.loaiViec(tx, cur);
    const checklist = await tx
      .select()
      .from(congViecChecklist)
      .where(eq(congViecChecklist.congViecId, cur.id))
      .orderBy(asc(congViecChecklist.stt));
    let tk_can: string[] = [];
    if (ky_nhap_lieu) {
      const [pm] = await tx
        .select({ tk: pmktThongTin.taiKhoan, dc: pmktThongTin.tkDoiChieu })
        .from(pmktThongTin)
        .where(and(eq(pmktThongTin.khachHangId, cur.khachHangId!), isNull(pmktThongTin.deletedAt)));
      tk_can = pm ? tai_khoan_doi_chieu((pm.tk ?? []).join(','), (pm.dc ?? []).join(',')) : [];
    }
    const [kh] = cur.khachHangId
      ? await tx
          .select({ truong_nhom: khachHang.truongNhom })
          .from(khachHang)
          .where(eq(khachHang.id, cur.khachHangId))
      : [];
    const qBc = cur.baoCaoId ? tx.select().from(baoCao).where(eq(baoCao.id, cur.baoCaoId)) : null;
    const [bc] = qBc ? await (ghi ? qBc.for('update') : qBc) : [];
    const lich_su = lichSu(cur.lichSuDuyet);
    const doi_chieu = doiChieu(cur.doiChieuTk);
    // Điểm kiểm soát 2: nhật ký kiểm toán là nguồn bền của "người đã làm" (không mất khi bỏ tick, trả lại).
    const nhatKy = await tx
      .selectDistinct({ u: auditLog.actorId })
      .from(auditLog)
      .where(
        and(
          eq(auditLog.entity, 'ops.cong_viec'),
          eq(auditLog.entityId, cur.id),
          inArray(auditLog.action, [...NHAT_KY_DA_LAM]),
        ),
      );
    // Mọi người từng là người thực hiện (đổi người qua PATCH): làm xong rồi giao cho cấp dưới cũng không tự duyệt.
    const nguoiCu = await tx
      .selectDistinct({ u: sql<string | null>`${auditLog.before} ->> 'nguoiThucHien'` })
      .from(auditLog)
      .where(and(eq(auditLog.entity, 'ops.cong_viec'), eq(auditLog.entityId, cur.id)));
    return {
      cfg,
      ma_mau,
      can_xac_nhan: can_quan_ly_xac_nhan(ma_mau, cfg),
      ky_nhap_lieu,
      checklist,
      tk_can,
      doi_chieu,
      lich_su,
      nguoi_da_lam: nguoi_da_lam_viec({
        nguoi_thuc_hien: cur.nguoiThucHien,
        lich_su_duyet: lich_su,
        checklist: checklist.map((c) => ({ nguoi_tick: c.nguoiTick })),
        doi_chieu,
        tu_nhat_ky: [...nhatKy.map((r) => r.u), ...nguoiCu.map((r) => r.u)],
      }),
      truong_nhom: kh?.truong_nhom ?? null,
      bao_cao: bc ?? null,
    };
  }

  /** Phiếu báo cáo gắn việc, nhìn từ người xem (quyền duyệt cấp 1). */
  private async phieu(
    tx: DbOrTx,
    actor: UserActor,
    bc: BaoCaoRow | null,
  ): Promise<PhieuCuaViec | null> {
    if (!bc) return null;
    const dong = bc.loaiBc
      ? await tx
          .select()
          .from(quyTrinhDuyet)
          .where(and(eq(quyTrinhDuyet.loaiBc, bc.loaiBc), isNull(quyTrinhDuyet.deletedAt)))
      : [];
    return {
      trang_thai: (bc.trangThai ?? 'nhap') as TrangThaiBaoCao,
      co: {
        can_duyet_gd: bc.canDuyetGd,
        can_duyet_kh: bc.canDuyetKh,
        can_xac_nhan: bc.canXacNhan,
        can_nop_cq: bc.canNopCq,
        can_chap_nhan: bc.canChapNhan,
      },
      quy_trinh: chon_quy_trinh(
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
        bc.loaiBc ?? '',
        bc.tinhTrangPs,
      ),
      nguoi_lap: bc.nguoiLap,
      co_quyen_duyet_c1: can(actor, 'BC_DUYET1'),
    };
  }

  /**
   * `bv_canReview_` phần phạm vi: phạm vi toàn công ty, là trưởng nhóm của khách, hoặc người làm là cấp
   * dưới (cây quản lý). Không so tên vai trò.
   */
  async trongPhamVi(
    tx: DbOrTx,
    actor: UserActor,
    nguoiThucHien: string | null,
    truongNhom: string | null,
  ): Promise<boolean> {
    if (actor.phamVi === 'tat_ca') return true;
    if (truongNhom && truongNhom === actor.id) return true;
    if (!nguoiThucHien || nguoiThucHien === actor.id) return false;
    return (await this.scope.userIdsInScope(actor, tx)).includes(nguoiThucHien);
  }

  private async banGhiKhoa(
    tx: DbOrTx,
    khachHangId: string,
    ky: string,
  ): Promise<BanGhiKhoa | null> {
    const [k] = await tx
      .select({ trang_thai: khoaSo.trangThai, ngay_khoa: khoaSo.ngayKhoa })
      .from(khoaSo)
      .where(and(eq(khoaSo.khachHangId, khachHangId), eq(khoaSo.ky, ky), isNull(khoaSo.deletedAt)));
    return k
      ? {
          trang_thai: k.trang_thai === 'da_khoa' ? 'da_khoa' : 'da_mo_khoa',
          ngay_khoa: k.ngay_khoa?.toISOString() ?? null,
        }
      : null;
  }

  /**
   * `pm_assertOpen_`: việc nhập liệu của tháng đã khóa sổ thì không sửa. Giữ advisory lock của (khách, tháng)
   * đến hết transaction, cùng khóa với lệnh khóa sổ, nên hai việc không chen nhau.
   */
  async kiemChuaKhoa(tx: DbOrTx, cur: CongViec, nc?: NguCanhViec): Promise<NguCanhViec> {
    const n = nc ?? (await this.nguCanh(tx, cur, true));
    if (!n.ky_nhap_lieu) return n;
    await khoaGhi(tx, `khoa_so.${cur.khachHangId}|${n.ky_nhap_lieu}`);
    kiem_chua_khoa_so({
      la_viec_nhap_lieu: true,
      ky: n.ky_nhap_lieu,
      khoa: await this.banGhiKhoa(tx, cur.khachHangId!, n.ky_nhap_lieu),
    });
    return n;
  }

  private async ghi(
    tx: DbOrTx,
    actor: UserActor,
    cur: CongViec,
    patch: Partial<typeof congViec.$inferInsert>,
    action: string,
    ctx: RequestContext,
  ): Promise<CongViec> {
    const [row] = await tx
      .update(congViec)
      .set({ ...patch, version: cur.version + 1, updatedAt: new Date(), updatedBy: actor.id })
      .where(eq(congViec.id, cur.id))
      .returning();
    await this.audit.record(
      { actor, action, entity: 'ops.cong_viec', entityId: cur.id, before: cur, after: row, ctx },
      tx,
    );
    return row!;
  }

  /** Phiếu hoàn tất cùng việc khi quản lý xác nhận (`bv_review_`), có ghi lịch sử phiếu. */
  private async hoanTatPhieu(
    tx: DbOrTx,
    actor: UserActor,
    bc: BaoCaoRow,
    viec: CongViec,
    ctx: RequestContext,
  ) {
    const homNay = ngay_viet_nam();
    const [row] = await tx
      .update(baoCao)
      .set({
        trangThai: 'hoan_tat',
        nguoiDuyetC1: bc.nguoiDuyetC1 ?? actor.id,
        ngayDuyetC1: bc.ngayDuyetC1 ?? homNay,
        nguoiXacNhan: actor.id,
        ngayXacNhan: homNay,
        version: bc.version + 1,
        updatedAt: new Date(),
        updatedBy: actor.id,
      })
      .where(eq(baoCao.id, bc.id))
      .returning();
    await tx.insert(baoCaoLichSu).values({
      code: randomUUID(),
      baoCaoId: bc.id,
      luc: new Date(),
      nguoiThaoTac: actor.id,
      hanhDong: 'ql_xac_nhan_bang_viec',
      noiDung: `Quản lý xác nhận qua Bảng việc tháng (việc ${viec.code})`,
      createdBy: actor.id,
      updatedBy: actor.id,
    });
    await this.audit.record(
      {
        actor,
        action: 'bao_cao.hoan_tat_qua_bang_viec',
        entity: 'ops.bao_cao',
        entityId: bc.id,
        before: bc,
        after: row,
        ctx,
      },
      tx,
    );
  }

  private async nguoiDuyetMacDinh(tx: DbOrTx, cur: CongViec, truongNhom: string | null) {
    const [u] = cur.nguoiThucHien
      ? await tx
          .select({ ql: users.quanLyTrucTiep })
          .from(users)
          .where(eq(users.id, cur.nguoiThucHien))
      : [];
    return nguoi_duyet_mac_dinh(cur.nguoiThucHien, truongNhom, u?.ql ?? null);
  }

  /**
   * `bv_onStatus_` + `bv_submit_`: đổi trạng thái việc cần xác nhận sang Hoàn thành hoặc Chờ duyệt.
   * Trả null khi việc không cần xác nhận (người gọi đổi trạng thái như thường).
   * `dong` = việc vừa đóng (người gọi mở bước sau).
   */
  async doiTrangThai(
    tx: DbOrTx,
    actor: UserActor,
    cur: CongViec,
    muon: 'hoan_thanh' | 'cho_duyet',
    ctx: RequestContext,
  ): Promise<{ row: CongViec; dong: boolean } | null> {
    const n = await this.kiemChuaKhoa(tx, cur);
    if (!n.can_xac_nhan) {
      // `Tasks.js:task_save_`: việc không qua quản lý xác nhận mà phiếu chưa hoàn tất thì chưa đóng được.
      if (muon === 'hoan_thanh' && n.bao_cao && n.bao_cao.trangThai !== 'hoan_tat') {
        const tt = n.bao_cao.trangThai ?? '';
        throw new LoiNghiepVu(
          'bao_cao_chua_hoan_tat',
          `Việc này gắn với báo cáo ${n.bao_cao.code} chưa hoàn tất (trạng thái: ${ENUM_VIEC_DINH_KY.TT_BC.nhan_cua_ma[tt] ?? tt}).`,
        );
      }
      return null;
    }
    const kq = gui_duyet_viec({
      trang_thai: cur.trangThai ?? '',
      trang_thai_muon: muon,
      checklist: n.checklist,
      tk_chua_doi_chieu: tai_khoan_chua_doi_chieu(n.tk_can, n.doi_chieu),
      nguoi_xem: actor.id,
      nguoi_thuc_hien: cur.nguoiThucHien,
      nguoi_da_lam: n.nguoi_da_lam,
      co_quyen: can(actor, 'BV_DUYET'),
      trong_pham_vi: await this.trongPhamVi(tx, actor, cur.nguoiThucHien, n.truong_nhom),
      bao_cao: await this.phieu(tx, actor, n.bao_cao),
    });
    if (kq === 'giu_nguyen') return { row: cur, dong: false };
    const luc = bayGio();
    if (kq === 'gui_duyet') {
      const row = await this.ghi(
        tx,
        actor,
        cur,
        {
          trangThai: 'cho_duyet',
          ngayGuiDuyet: new Date(),
          ngayHoanThanh: null,
          tienDo: '100',
          lichSuDuyet: [...n.lich_su, { at: luc, u: actor.id, hd: 'gui' }].slice(-60),
        },
        'cong_viec.gui_duyet',
        ctx,
      );
      const rv = await this.nguoiDuyetMacDinh(tx, cur, n.truong_nhom);
      const le = await ngayLe(tx);
      const han = han_duyet(luc, cur.hanXuLy, n.cfg.so, le);
      const ten = await tenNguoiDung(tx, [cur.nguoiThucHien]);
      await guiThongBao(tx, {
        den: [rv],
        nguoiGui: actor.id,
        loai: 'cv',
        tieuDe: `Chờ bạn duyệt: ${cur.tieuDe ?? cur.code}`,
        noiDung: `${ten(cur.nguoiThucHien) ?? ''} gửi duyệt – hạn duyệt ${han.split('-').reverse().join('/')}`,
        link: `tasks/${cur.id}`,
      });
      return { row, dong: false };
    }
    // Người duyệt hợp lệ tự bấm Hoàn thành: xác nhận luôn, phiếu (nếu được) hoàn tất cùng việc.
    const phieu = await this.phieu(tx, actor, n.bao_cao);
    const hoanTatPhieu = phieu_khi_dong_viec(phieu, actor.id);
    const row = await this.ghi(
      tx,
      actor,
      cur,
      {
        trangThai: 'hoan_thanh',
        ngayHoanThanh: ngay_viet_nam(),
        tienDo: '100',
        nguoiDuyet: actor.id,
        ngayDuyet: new Date(),
        ...(cur.ngayGuiDuyet ? {} : { ngayGuiDuyet: new Date() }),
        lichSuDuyet: [
          ...n.lich_su,
          { at: luc, u: actor.id, hd: 'xn', ly: 'Hoàn thành trực tiếp' },
        ].slice(-60),
      },
      'cong_viec.xac_nhan',
      ctx,
    );
    if (hoanTatPhieu && n.bao_cao) await this.hoanTatPhieu(tx, actor, n.bao_cao, row, ctx);
    return { row, dong: true };
  }

  /** `bv_submit_`: nhân viên gửi quản lý duyệt. */
  async guiDuyet(tx: DbOrTx, actor: UserActor, cur: CongViec, ctx: RequestContext) {
    if (cong_viec_da_dong(cur.trangThai)) {
      throw new LoiNghiepVu('cong_viec_da_dong', 'Công việc đã đóng, không gửi duyệt được.');
    }
    const kq = await this.doiTrangThai(tx, actor, cur, 'cho_duyet', ctx);
    if (!kq) {
      throw new LoiNghiepVu(
        'khong_can_duyet',
        'Việc này không cần quản lý xác nhận – bấm Hoàn thành.',
      );
    }
    return kq.row;
  }

  /** `bv_review_` nhánh xác nhận. */
  async xacNhan(
    tx: DbOrTx,
    actor: UserActor,
    cur: CongViec,
    input: z.infer<typeof ConfirmBody>,
    ctx: RequestContext,
  ): Promise<CongViec> {
    const n = await this.kiemChuaKhoa(tx, cur);
    const phieu = await this.phieu(tx, actor, n.bao_cao);
    const kq = xac_nhan_viec({
      trang_thai: cur.trangThai ?? '',
      nguoi_xem: actor.id,
      nguoi_thuc_hien: cur.nguoiThucHien,
      nguoi_da_lam: n.nguoi_da_lam,
      co_quyen: can(actor, 'BV_DUYET'),
      trong_pham_vi: await this.trongPhamVi(tx, actor, cur.nguoiThucHien, n.truong_nhom),
      checklist: n.checklist,
      tk_chua_doi_chieu: tai_khoan_chua_doi_chieu(n.tk_can, n.doi_chieu),
      so_muc: n.cfg.duyet_muc.length,
      muc_da_tick: input.muc,
      ngay_gui_duyet: cur.ngayGuiDuyet ? gioVn(cur.ngayGuiDuyet.toISOString()) : null,
      luc: bayGio(),
      bao_cao: phieu,
    });
    const row = await this.ghi(
      tx,
      actor,
      cur,
      {
        trangThai: kq.trang_thai,
        ngayHoanThanh: kq.ngay_hoan_thanh,
        tienDo: String(kq.tien_do),
        nguoiDuyet: actor.id,
        ngayDuyet: new Date(),
        lichSuDuyet: [
          ...n.lich_su,
          {
            at: bayGio(),
            u: actor.id,
            hd: 'xn',
            muc: [...new Set(input.muc)].sort((a, b) => a - b),
            ly: input.ghi_chu ?? '',
          },
        ].slice(-60),
      },
      'cong_viec.xac_nhan',
      ctx,
    );
    if (kq.hoan_tat_bao_cao && n.bao_cao) await this.hoanTatPhieu(tx, actor, n.bao_cao, row, ctx);
    const ten = await tenNguoiDung(tx, [actor.id]);
    await guiThongBao(tx, {
      den: [cur.nguoiThucHien],
      nguoiGui: actor.id,
      loai: 'cv',
      tieuDe: `Đã xác nhận: ${cur.tieuDe ?? cur.code}`,
      noiDung: `${ten(actor.id) ?? ''} đã kiểm tra & xác nhận`,
      link: `tasks/${cur.id}`,
    });
    return row;
  }

  /** `bv_review_` nhánh trả lại. */
  async traLai(
    tx: DbOrTx,
    actor: UserActor,
    cur: CongViec,
    input: z.infer<typeof ReturnBody>,
    ctx: RequestContext,
  ): Promise<CongViec> {
    const n = await this.kiemChuaKhoa(tx, cur);
    const sai = [...new Set(input.buoc)]
      .filter((i) => i < n.checklist.length)
      .sort((a, b) => a - b);
    const kq = tra_lai_viec({
      trang_thai: cur.trangThai ?? '',
      nguoi_xem: actor.id,
      nguoi_thuc_hien: cur.nguoiThucHien,
      co_quyen: can(actor, 'BV_DUYET'),
      trong_pham_vi: await this.trongPhamVi(tx, actor, cur.nguoiThucHien, n.truong_nhom),
      ly_do: input.ly_do,
      checklist: n.checklist.map((c) => ({
        id: c.id,
        noi_dung: c.noiDung,
        xong: c.xong,
        nguoi_tick: c.nguoiTick,
        luc: c.luc?.toISOString() ?? null,
      })),
      buoc_sai: sai,
      doi_chieu: n.doi_chieu,
      tk_sai: input.tai_khoan,
      so_lan_tra_lai: cur.soLanTraLai ?? 0,
    });
    for (const i of sai) {
      await tx
        .update(congViecChecklist)
        .set({ xong: false, nguoiTick: null, luc: null, updatedAt: new Date() })
        .where(eq(congViecChecklist.id, n.checklist[i]!.id));
    }
    const ly = input.ly_do.slice(0, 500);
    const row = await this.ghi(
      tx,
      actor,
      cur,
      {
        trangThai: kq.trang_thai,
        soLanTraLai: kq.so_lan_tra_lai,
        ...(kq.tien_do === null ? {} : { tienDo: String(kq.tien_do) }),
        doiChieuTk: kq.doi_chieu,
        nguoiDuyet: actor.id,
        ngayDuyet: new Date(),
        lichSuDuyet: [
          ...n.lich_su,
          {
            at: bayGio(),
            u: actor.id,
            hd: 'tl',
            ly,
            buoc: sai.map((i) => n.checklist[i]!.noiDung),
            tk: input.tai_khoan,
          },
        ].slice(-60),
      },
      'cong_viec.tra_lai',
      ctx,
    );
    const chiTiet = [
      ly,
      sai.length ? `bước: ${sai.map((i) => n.checklist[i]!.noiDung).join(', ')}` : '',
      input.tai_khoan.length ? `TK: ${input.tai_khoan.join(', ')}` : '',
    ].filter(Boolean);
    await guiThongBao(tx, {
      den: [cur.nguoiThucHien],
      nguoiGui: actor.id,
      loai: 'cv',
      tieuDe: `Trả lại: ${cur.tieuDe ?? cur.code}`,
      noiDung: chiTiet.join(' · '),
      link: `tasks/${cur.id}`,
    });
    return row;
  }

  /** `pm_tick_`: tick / bỏ tick một tài khoản đã đối chiếu. Việc đã qua `find` theo phạm vi. */
  async doiChieuTaiKhoan(
    tx: DbOrTx,
    actor: UserActor,
    cur: CongViec,
    input: z.infer<typeof ReconcileBody>,
    ctx: RequestContext,
  ): Promise<CongViec> {
    const n = await this.nguCanh(tx, cur, true);
    if (!n.ky_nhap_lieu) {
      throw new LoiNghiepVu('khong_phai_viec_nhap_lieu', 'Việc này không có đối chiếu tài khoản.');
    }
    await khoaGhi(tx, `khoa_so.${cur.khachHangId}|${n.ky_nhap_lieu}`);
    const moi = tick_doi_chieu({
      duoc_sua: true,
      ky: n.ky_nhap_lieu,
      khoa: await this.banGhiKhoa(tx, cur.khachHangId!, n.ky_nhap_lieu),
      trang_thai_viec: cur.trangThai ?? '',
      can: n.tk_can,
      hien_tai: n.doi_chieu,
      tai_khoan: input.tai_khoan,
      xong: input.xong,
      nguoi: actor.id,
      luc: bayGio(),
    });
    return this.ghi(tx, actor, cur, { doiChieuTk: moi }, 'cong_viec.doi_chieu', ctx);
  }

  /** Chi tiết kiểm tra của một việc cho màn duyệt (`pm_dcInfo_`, phần duyệt của `task_view_`). */
  async chiTiet(tx: DbOrTx, actor: UserActor, cur: CongViec) {
    const n = await this.nguCanh(tx, cur);
    const trong = await this.trongPhamVi(tx, actor, cur.nguoiThucHien, n.truong_nhom);
    const khoa =
      n.ky_nhap_lieu && cur.khachHangId
        ? await this.banGhiKhoa(tx, cur.khachHangId, n.ky_nhap_lieu)
        : null;
    const rv = await this.nguoiDuyetMacDinh(tx, cur, n.truong_nhom);
    const gui = cur.ngayGuiDuyet ? gioVn(cur.ngayGuiDuyet.toISOString()) : null;
    const ten = await tenNguoiDung(tx, [
      rv,
      ...n.lich_su.map((e) => e.u),
      ...Object.values(n.doi_chieu).map((t) => t.u ?? null),
    ]);
    const tick = (tk: string) => n.doi_chieu[tk];
    return {
      id: cur.id,
      code: cur.code,
      version: cur.version,
      trang_thai: cur.trangThai,
      can_xac_nhan: n.can_xac_nhan,
      duoc_xac_nhan:
        n.can_xac_nhan &&
        cur.trangThai === 'cho_duyet' &&
        duoc_duyet_viec({
          nguoi_xem: actor.id,
          nguoi_thuc_hien: cur.nguoiThucHien,
          nguoi_da_lam: n.nguoi_da_lam,
          co_quyen: can(actor, 'BV_DUYET'),
          trong_pham_vi: trong,
        }),
      nguoi_duyet_mac_dinh: rv,
      ten_nguoi_duyet_mac_dinh: ten(rv),
      ngay_gui_duyet: gui,
      han_duyet: gui ? han_duyet(gui, cur.hanXuLy, n.cfg.so, await ngayLe(tx)) : null,
      so_lan_tra_lai: cur.soLanTraLai ?? 0,
      muc_kiem_tra: n.cfg.duyet_muc,
      la_viec_nhap_lieu: !!n.ky_nhap_lieu,
      ky_nhap_lieu: n.ky_nhap_lieu,
      da_khoa_so: khoa?.trang_thai === 'da_khoa',
      doi_chieu: n.tk_can.map((tk) => ({
        tai_khoan: tk,
        xong: !!tick(tk)?.x,
        nguoi: tick(tk)?.u ?? null,
        ten_nguoi: ten(tick(tk)?.u ?? null),
        luc: tick(tk)?.at ?? null,
      })),
      lich_su: n.lich_su.map((e) => ({
        hanh_dong: e.hd,
        luc: e.at,
        nguoi: e.u ?? null,
        ten_nguoi: ten(e.u ?? null),
        ly_do: e.ly ?? null,
      })),
      bao_cao: n.bao_cao
        ? { id: n.bao_cao.id, code: n.bao_cao.code, trang_thai: n.bao_cao.trangThai }
        : null,
    };
  }

  /** `bv_myQueue_`: việc đang chờ người gọi xác nhận, hạn duyệt sớm trước. */
  async hangCho(actor: UserActor) {
    const ds = await this.db
      .select()
      .from(congViec)
      .where(
        and(
          isNull(congViec.deletedAt),
          eq(congViec.trangThai, 'cho_duyet'),
          this.scope.taskCondition(actor),
          mangCongViec(mangCuaActor(actor), actor.id),
        ),
      )
      .orderBy(asc(congViec.code));
    if (!ds.length) return [];
    // Nạp theo lô (cấu hình, mẫu, checklist, nhật ký, phạm vi, ngày lễ), không gọi `nguCanh` từng việc.
    const ids = ds.map((v) => v.id);
    const khIds = [...new Set(ds.map((v) => v.khachHangId).filter((x): x is string => !!x))];
    const kh = new Map(
      (khIds.length
        ? await this.db
            .select({
              id: khachHang.id,
              code: khachHang.code,
              ten: khachHang.tenDn,
              truong_nhom: khachHang.truongNhom,
            })
            .from(khachHang)
            .where(inArray(khachHang.id, khIds))
        : []
      ).map((k) => [k.id, k]),
    );
    const mauIds = [...new Set(ds.map((v) => v.mauCongViecId).filter((x): x is string => !!x))];
    const maMau = new Map(
      (mauIds.length
        ? await this.db
            .select({ id: mauCongViec.id, code: mauCongViec.code })
            .from(mauCongViec)
            .where(inArray(mauCongViec.id, mauIds))
        : []
      ).map((m) => [m.id, m.code]),
    );
    const mau = await mauChoBang(this.db);
    const cfgTheoThang = new Map<string, Awaited<ReturnType<typeof cauHinhCuaKy>>['cfg']>();
    const cfgCua = async (ky: string | null) => {
      const thang = ky && RE_KY_THANG.test(ky) ? ky : ngay_viet_nam().slice(0, 7);
      let c = cfgTheoThang.get(thang);
      if (!c) {
        c = (await cauHinhCuaKy(this.db, thang, mau)).cfg;
        cfgTheoThang.set(thang, c);
      }
      return c;
    };
    const checklist = new Map<string, { xong: boolean; nguoiTick: string | null }[]>();
    for (const c of await this.db
      .select({
        id: congViecChecklist.congViecId,
        xong: congViecChecklist.xong,
        nguoiTick: congViecChecklist.nguoiTick,
      })
      .from(congViecChecklist)
      .where(inArray(congViecChecklist.congViecId, ids))
      .orderBy(asc(congViecChecklist.stt))) {
      checklist.set(c.id, [...(checklist.get(c.id) ?? []), c]);
    }
    const nhatKy = new Map<string, (string | null)[]>();
    for (const r of await this.db
      .select({
        id: auditLog.entityId,
        action: auditLog.action,
        u: auditLog.actorId,
        cu: sql<string | null>`${auditLog.before} ->> 'nguoiThucHien'`,
      })
      .from(auditLog)
      .where(and(eq(auditLog.entity, 'ops.cong_viec'), inArray(auditLog.entityId, ids)))) {
      if (!r.id) continue;
      const a = nhatKy.get(r.id) ?? [];
      if (NHAT_KY_DA_LAM.includes(r.action)) a.push(r.u);
      a.push(r.cu);
      nhatKy.set(r.id, a);
    }
    const phamVi =
      actor.phamVi === 'tat_ca' ? null : new Set(await this.scope.userIdsInScope(actor, this.db));
    const le = await ngayLe(this.db);
    const ten = await tenNguoiDung(
      this.db,
      ds.map((v) => v.nguoiThucHien),
    );
    const out = [];
    for (const v of ds) {
      const cfg = await cfgCua(v.ky);
      if (!can_quan_ly_xac_nhan(v.mauCongViecId ? (maMau.get(v.mauCongViecId) ?? null) : null, cfg))
        continue;
      const k = v.khachHangId ? kh.get(v.khachHangId) : undefined;
      const truong_nhom = k?.truong_nhom ?? null;
      // Như `trongPhamVi`, với phạm vi đã nạp một lần.
      const trong =
        !phamVi ||
        (!!truong_nhom && truong_nhom === actor.id) ||
        (!!v.nguoiThucHien && v.nguoiThucHien !== actor.id && phamVi.has(v.nguoiThucHien));
      const cl = checklist.get(v.id) ?? [];
      const duoc = duoc_duyet_viec({
        nguoi_xem: actor.id,
        nguoi_thuc_hien: v.nguoiThucHien,
        nguoi_da_lam: nguoi_da_lam_viec({
          nguoi_thuc_hien: v.nguoiThucHien,
          lich_su_duyet: lichSu(v.lichSuDuyet),
          checklist: cl.map((c) => ({ nguoi_tick: c.nguoiTick })),
          doi_chieu: doiChieu(v.doiChieuTk),
          tu_nhat_ky: nhatKy.get(v.id) ?? [],
        }),
        co_quyen: can(actor, 'BV_DUYET'),
        trong_pham_vi: trong,
      });
      if (!duoc) continue;
      const gui = v.ngayGuiDuyet ? gioVn(v.ngayGuiDuyet.toISOString()) : null;
      out.push({
        id: v.id,
        code: v.code,
        version: v.version,
        tieu_de: v.tieuDe,
        khach_hang_id: v.khachHangId,
        ma_khach_hang: k?.code ?? null,
        ten_khach_hang: k?.ten ?? null,
        nguoi_thuc_hien: v.nguoiThucHien,
        ten_nguoi_thuc_hien: ten(v.nguoiThucHien),
        ngay_gui_duyet: gui,
        han_duyet: gui ? han_duyet(gui, v.hanXuLy, cfg.so, le) : null,
        checklist_xong: cl.filter((c) => c.xong).length,
        checklist_tong: cl.length,
        tien_do: tien_do_checklist(cl),
      });
    }
    return out.sort((a, b) => (a.han_duyet ?? '').localeCompare(b.han_duyet ?? ''));
  }

  /** Việc theo id trong phạm vi việc của người gọi (scope `cv` + mảng nghiệp vụ). */
  async timViec(tx: DbOrTx, actor: UserActor, id: string, lock = false): Promise<CongViec> {
    const q = tx
      .select()
      .from(congViec)
      .where(
        and(
          eq(congViec.id, id),
          isNull(congViec.deletedAt),
          this.scope.taskCondition(actor),
          mangCongViec(mangCuaActor(actor), actor.id),
        ),
      );
    const [row] = await (lock ? q.for('update') : q);
    if (!row) throw notFound('Không tìm thấy công việc hoặc bạn không có quyền.');
    return row;
  }
}
