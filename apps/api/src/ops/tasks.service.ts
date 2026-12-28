/**
 * Công việc, viết lại `Tasks.js:task_save_`, `task_check_`, `Workflow.js:cv_assertUnlocked_`,
 * `wf_onTaskDone_`, `Projects.js:da_onTaskAdd_`.
 * Việc sự vụ từ mẫu kèm phiếu báo cáo (`task_save_`), chuyển giao (`task_transfer_`).
 * Việc cần quản lý xác nhận và khóa sổ nhập liệu đi qua `DuyetViecService` (S7-M2-d, `BangViec.js`).
 * Ngoài phạm vi v1: việc nối tiếp tự động.
 */
import {
  chi_thuoc_mang,
  cong_ngay,
  cong_viec_da_dong,
  doan_danh_muc_cv,
  duoc_duyet_viec,
  type DongBoViec,
  kiem_bot_buoc_checklist,
  kiem_roi_cho_duyet,
  kiem_sua_checklist,
  ENUM_NGHIEP_VU,
  kiem_buoc_truoc,
  kiem_hoan_thanh,
  khoang_han,
  la_ky_viec,
  LOC_HAN,
  lich_buoc_vua_mo,
  ngay_dau_ky_viec,
  ngay_lam_viec_ke_tiep,
  ngay_viet_nam,
  tach_checklist,
  tien_do_checklist,
  trang_thai_sau_tick,
} from '@dnl/domain';
import { Inject, Injectable } from '@nestjs/common';
import {
  and,
  asc,
  between,
  eq,
  gte,
  ilike,
  inArray,
  isNull,
  lt,
  lte,
  notInArray,
  or,
  sql,
} from 'drizzle-orm';
import { z } from 'zod';
import { KhachTtQuery, locKhachTt } from '../common/khach-tt.js';
import { AuditService, type RequestContext } from '../audit/audit.service.js';
import {
  ConfirmBody,
  DuyetViecService,
  type NguCanhViec,
  ReconcileBody,
  ReturnBody,
} from '../bang-viec/duyet-viec.service.js';
import { taoPhieu } from '../bao-cao/tao-phieu.js';
import { can, type UserActor } from '../auth/actor.js';
import { chiKeToan } from '../ho-so/chung.js';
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
import { kiemThamChieuTep } from '../tep/tham-chieu.js';
import { versionConflict } from '../common/version.js';
import { DB, type Db, type DbOrTx } from '../db/client.js';
import {
  baoCao,
  congViec,
  congViecChecklist,
  congViecKhoanNo,
  duAn,
  khachHang,
  mauCongViec,
  noBaoHiem,
  noThue,
  users,
} from '../db/schema/index.js';
import { mangCongViec } from '../scope/mang-sql.js';
import { ScopeService } from '../scope/scope.service.js';
import { nguoiDuAn, ProjectsService } from './projects.service.js';

const E = ENUM_NGHIEP_VU;
const SO = ['tien_do'];
const TT_CV = E.TT_CV.ma as [string, ...string[]];

const chung = {
  danh_muc: text(100),
  uu_tien: maEnum(E.UU_TIEN.ma),
  han_xu_ly: ngay,
  nguoi_thuc_hien: uuidRef,
  nguoi_phoi_hop: z.array(z.uuid()).max(20).optional(),
  nguoi_giam_sat: uuidRef,
  ghi_chu: text(4000),
  checklist: z.array(z.string().trim().min(1).max(300)).max(100).optional(),
  /** Khoản nợ thuế, BHXH đưa vào thông báo nộp; thay cả danh sách (`CongViec.MaNo`). */
  khoan_no: z
    .array(z.strictObject({ loai: z.enum(['thue', 'bao_hiem']), id: z.uuid() }))
    .max(300)
    .optional(),
};
export const TaskCreateBody = z.strictObject({
  ...chung,
  /** Bỏ trống được khi chọn mẫu. */
  tieu_de: z.string().trim().min(1).max(300).optional(),
  khach_hang_id: uuidRef,
  du_an_id: uuidRef,
  /** Mẫu việc sự vụ điền sẵn tiêu đề, danh mục, ưu tiên, checklist, hạn, loại phiếu. */
  mau_id: z.uuid().optional(),
  /** Bỏ trống thì theo mẫu; `null` là không lập phiếu báo cáo. */
  loai_bc: z.string().trim().min(1).max(200).nullable().optional(),
  ky: z
    .string()
    .trim()
    .refine(la_ky_viec, 'Kỳ phải dạng YYYY-MM, YYYY-Qn, YYYY hoặc yyyy-MM-dd.')
    .optional(),
});
export const TaskTransferBody = z.strictObject({
  tu_nguoi_id: z.uuid(),
  den_nguoi_id: z.uuid(),
  /** Chuyển cả khách đang phụ trách và phiếu báo cáo còn nháp hoặc trả về. */
  kem_khach: z.boolean().default(false),
});
export const TaskPatchBody = z.strictObject({
  ...chung,
  tieu_de: z.string().trim().min(1).max(300).optional(),
  file_dinh_kem: text(1000),
});
export const TaskStatusBody = z.strictObject({ trang_thai: z.enum(TT_CV) });
export const CheckBody = z.strictObject({ xong: z.boolean() });
export const TaskQuery = z.object({
  q: z.string().trim().max(100).optional(),
  trang_thai: z.enum(TT_CV).optional(),
  /** Chỉ việc chưa đóng (mặc định khi không lọc trạng thái). */
  mo: z.enum(['true', 'false']).optional(),
  qua_han: z.enum(['true', 'false']).optional(),
  /** Hạn hôm nay hoặc trong 7 ngày tới, chỉ việc chưa đóng. */
  han: z.enum(LOC_HAN).optional(),
  cua_toi: z.enum(['true', 'false']).optional(),
  nguoi_thuc_hien: z.uuid().optional(),
  khach_hang_id: z.uuid().optional(),
  du_an_id: z.uuid().optional(),
  /** Hạn xử lý từ ngày … đến ngày …, tính cả hai đầu, chỉ việc chưa đóng (thẻ Tổng quan). */
  han_tu: z.iso.date().optional(),
  han_den: z.iso.date().optional(),
  /** Chỉ việc của khách có trạng thái đang tính (như Tổng quan); không gửi thì không lọc. */
  khach_tt: KhachTtQuery.optional(),
  ...pageQuery,
});

type CongViec = typeof congViec.$inferSelect;
type DuAn = typeof duAn.$inferSelect;

const CON_MO = or(
  isNull(congViec.trangThai),
  notInArray(congViec.trangThai, ['hoan_thanh', 'huy']),
);

@Injectable()
export class TasksService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly scope: ScopeService,
    private readonly audit: AuditService,
    private readonly projects: ProjectsService,
    private readonly duyet: DuyetViecService,
  ) {}

  /** Điều kiện "việc người gọi được thấy" (phạm vi và mảng). */
  trongPhamVi(actor: UserActor) {
    chiNhanVien(actor);
    return and(
      isNull(congViec.deletedAt),
      this.scope.taskCondition(actor),
      mangCongViec(mangCuaActor(actor), actor.id),
    )!;
  }

  /** Việc trong phạm vi của người gọi; ngoài phạm vi: 404. */
  async find(actor: UserActor, id: string, tx: DbOrTx = this.db, lock = false): Promise<CongViec> {
    // Thứ tự khóa: advisory khóa sổ (khách, tháng) trước dòng việc, như lệnh khóa sổ (tránh deadlock).
    if (lock) await this.duyet.khoaSoTruoc(tx, id);
    const query = tx
      .select()
      .from(congViec)
      .where(and(eq(congViec.id, id), this.trongPhamVi(actor)));
    const [row] = await (lock ? query.for('update') : query);
    if (!row) throw notFound('Không tìm thấy công việc hoặc bạn không có quyền.');
    return row;
  }

  private async khoa(actor: UserActor, id: string, version: number, tx: DbOrTx) {
    const cur = await this.find(actor, id, tx, true);
    if (cur.version !== version) throw versionConflict();
    return cur;
  }

  private async rows(tx: DbOrTx, ds: CongViec[]) {
    const ten = await tenNguoiDung(
      tx,
      ds.map((v) => v.nguoiThucHien),
    );
    const khIds = [...new Set(ds.map((v) => v.khachHangId).filter((x): x is string => !!x))];
    const kh = khIds.length
      ? await tx
          .select({ id: khachHang.id, code: khachHang.code, ten: khachHang.tenDn })
          .from(khachHang)
          .where(inArray(khachHang.id, khIds))
      : [];
    const dauMuc = ds.length
      ? await tx
          .select({ id: congViecChecklist.congViecId, xong: congViecChecklist.xong })
          .from(congViecChecklist)
          .where(
            inArray(
              congViecChecklist.congViecId,
              ds.map((v) => v.id),
            ),
          )
      : [];
    const homNay = ngay_viet_nam();
    return ds.map((v) => {
      const muc = dauMuc.filter((d) => d.id === v.id);
      const k = kh.find((x) => x.id === v.khachHangId);
      return {
        id: v.id,
        code: v.code,
        version: v.version,
        tieu_de: v.tieuDe,
        danh_muc: v.danhMuc,
        loai: v.loai,
        uu_tien: v.uuTien,
        trang_thai: v.trangThai,
        tien_do: v.tienDo === null ? null : Number(v.tienDo),
        han_xu_ly: v.hanXuLy,
        qua_han: !cong_viec_da_dong(v.trangThai) && !!v.hanXuLy && v.hanXuLy < homNay,
        nguoi_thuc_hien: v.nguoiThucHien,
        ten_nguoi_thuc_hien: ten(v.nguoiThucHien),
        khach_hang_id: v.khachHangId,
        ma_khach_hang: k?.code ?? null,
        ten_khach_hang: k?.ten ?? null,
        du_an_id: v.duAnId,
        bat_dau: v.batDau,
        cho_viec: v.choViec ?? [],
        checklist_xong: muc.filter((d) => d.xong).length,
        checklist_tong: muc.length,
      };
    });
  }

  async list(actor: UserActor, query: z.infer<typeof TaskQuery>) {
    const q = query.q ? like(query.q) : undefined;
    const chiMo = query.mo ? query.mo === 'true' : !query.trang_thai;
    const han = query.han ? khoang_han(query.han, ngay_viet_nam()) : undefined;
    const ds = await this.db
      .select()
      .from(congViec)
      .where(
        and(
          this.trongPhamVi(actor),
          eq(congViec.luuTru, false),
          q ? or(ilike(congViec.code, q), ilike(congViec.tieuDe, q)) : undefined,
          query.trang_thai ? eq(congViec.trangThai, query.trang_thai) : undefined,
          chiMo || query.qua_han === 'true' || han || query.han_tu || query.han_den
            ? CON_MO
            : undefined,
          query.han_tu ? gte(congViec.hanXuLy, query.han_tu) : undefined,
          query.han_den ? lte(congViec.hanXuLy, query.han_den) : undefined,
          locKhachTt(congViec.khachHangId, query.khach_tt),
          han ? between(congViec.hanXuLy, han.tu, han.den) : undefined,
          query.qua_han === 'true' ? lt(congViec.hanXuLy, ngay_viet_nam()) : undefined,
          query.cua_toi === 'true' ? eq(congViec.nguoiThucHien, actor.id) : undefined,
          query.nguoi_thuc_hien ? eq(congViec.nguoiThucHien, query.nguoi_thuc_hien) : undefined,
          query.khach_hang_id ? eq(congViec.khachHangId, query.khach_hang_id) : undefined,
          query.du_an_id ? eq(congViec.duAnId, query.du_an_id) : undefined,
          truocCursor(congViec.code, query.cursor),
        ),
      )
      .orderBy(...moiNhatTruoc(congViec.code))
      .limit(query.limit + 1);
    const page = paginate(ds, query.limit);
    return { rows: await this.rows(this.db, page.rows), next_cursor: page.next_cursor };
  }

  private checklist(tx: DbOrTx, id: string) {
    return tx
      .select()
      .from(congViecChecklist)
      .where(eq(congViecChecklist.congViecId, id))
      .orderBy(asc(congViecChecklist.stt));
  }

  private async buoc(tx: DbOrTx, ids: readonly string[]) {
    return ids.length
      ? tx
          .select({
            id: congViec.id,
            code: congViec.code,
            tieu_de: congViec.tieuDe,
            trang_thai: congViec.trangThai,
          })
          .from(congViec)
          .where(and(inArray(congViec.id, [...ids]), isNull(congViec.deletedAt)))
          .orderBy(asc(congViec.code))
      : [];
  }

  /**
   * `bs_noCheck_`: khoản gắn thêm phải còn, đúng khách của việc và khách trong phạm vi người gọi. Khác hệ cũ:
   * sai thì báo lỗi, không âm thầm bỏ. Khoản đã gắn từ trước được giữ lại mà không kiểm lại.
   */
  private async datKhoanNo(
    tx: DbOrTx,
    actor: UserActor,
    viec: CongViec,
    khoan: NonNullable<z.infer<typeof TaskPatchBody>['khoan_no']>,
    ctx: RequestContext,
  ): Promise<void> {
    chiKeToan(actor);
    const khoa = (k: { loai: string; id: string }) => `${k.loai}:${k.id}`;
    const cu = await this.khoanNo(tx, viec.id);
    const moi = [...new Map(khoan.map((k) => [khoa(k), k])).values()];
    if (cu.map(khoa).join() === moi.map(khoa).join()) return;
    const daCo = new Set(cu.map(khoa));
    for (const [loai, bang] of [
      ['thue', noThue],
      ['bao_hiem', noBaoHiem],
    ] as const) {
      const ids = moi.filter((k) => k.loai === loai && !daCo.has(khoa(k))).map((k) => k.id);
      if (!ids.length) continue;
      if (!viec.khachHangId) throw invalid('Công việc chưa gắn khách hàng.');
      const rows = await tx
        .select({ id: bang.id })
        .from(bang)
        .where(
          and(
            isNull(bang.deletedAt),
            inArray(bang.id, ids),
            eq(bang.khachHangId, viec.khachHangId),
            this.scope.khachCondition(actor, sql`${bang.khachHangId}`),
          ),
        );
      if (rows.length !== ids.length) {
        throw invalid('Có khoản nợ không còn hoặc không thuộc khách hàng của công việc.');
      }
    }
    await tx.delete(congViecKhoanNo).where(eq(congViecKhoanNo.congViecId, viec.id));
    if (moi.length) {
      await tx
        .insert(congViecKhoanNo)
        .values(
          moi.map((k, i) => ({ congViecId: viec.id, stt: i + 1, loai: k.loai, khoanNoId: k.id })),
        );
    }
    await this.audit.record(
      {
        actor,
        action: 'cong_viec.gan_khoan_no',
        entity: 'ops.cong_viec',
        entityId: viec.id,
        before: { khoan_no: cu },
        after: { khoan_no: moi },
        ctx,
      },
      tx,
    );
  }

  private async khoanNo(tx: DbOrTx, congViecId: string) {
    const rows = await tx
      .select({ loai: congViecKhoanNo.loai, id: congViecKhoanNo.khoanNoId })
      .from(congViecKhoanNo)
      .where(eq(congViecKhoanNo.congViecId, congViecId))
      .orderBy(asc(congViecKhoanNo.stt));
    return rows as { loai: 'thue' | 'bao_hiem'; id: string }[];
  }

  private async view(tx: DbOrTx, row: CongViec) {
    const [tom] = await this.rows(tx, [row]);
    const dauMuc = await this.checklist(tx, row.id);
    const sau = await tx
      .select({ id: congViec.id })
      .from(congViec)
      .where(and(sql`${row.id}::uuid = any(${congViec.choViec})`, isNull(congViec.deletedAt)));
    const ten = await tenNguoiDung(tx, [
      row.nguoiGiao,
      row.nguoiGiamSat,
      ...(row.nguoiPhoiHop ?? []),
      ...dauMuc.map((d) => d.nguoiTick),
    ]);
    const truoc = await this.buoc(tx, row.choViec ?? []);
    const api = raApi(row, SO);
    const [bc] = row.baoCaoId
      ? await tx.select().from(baoCao).where(eq(baoCao.id, row.baoCaoId))
      : [];
    return {
      ...tom!,
      ky: api.ky,
      ngay_tao: ngay_viet_nam(row.createdAt),
      mau_cong_viec_id: row.mauCongViecId,
      mau_cong_viec_code: row.mauCongViecCode,
      phieu_bao_cao: bc
        ? {
            id: bc.id,
            code: bc.code,
            loai_bc: bc.loaiBc,
            ky: bc.ky,
            trang_thai: bc.trangThai,
          }
        : null,
      ngay_hoan_thanh: api.ngay_hoan_thanh,
      ghi_chu: api.ghi_chu,
      file_dinh_kem: api.file_dinh_kem,
      nguoi_giao: row.nguoiGiao,
      ten_nguoi_giao: ten(row.nguoiGiao),
      nguoi_giam_sat: row.nguoiGiamSat,
      ten_nguoi_giam_sat: ten(row.nguoiGiamSat),
      nguoi_phoi_hop: row.nguoiPhoiHop ?? [],
      ten_nguoi_phoi_hop: (row.nguoiPhoiHop ?? []).map((u) => ten(u) ?? ''),
      checklist: dauMuc.map((d) => ({
        id: d.id,
        stt: d.stt,
        noi_dung: d.noiDung,
        xong: d.xong,
        nguoi_tick: d.nguoiTick,
        ten_nguoi_tick: ten(d.nguoiTick),
        luc: d.luc?.toISOString() ?? null,
      })),
      buoc_truoc: truoc,
      buoc_sau: await this.buoc(
        tx,
        sau.map((s) => s.id),
      ),
      bi_khoa: truoc.some((t) => !cong_viec_da_dong(t.trang_thai)),
      khoan_no: await this.khoanNo(tx, row.id),
    };
  }

  async get(actor: UserActor, id: string) {
    return this.view(this.db, await this.find(actor, id, this.db));
  }

  private async nhanVienHoatDong(tx: DbOrTx, ids: readonly (string | null | undefined)[]) {
    for (const id of new Set(ids.filter((x): x is string => !!x))) {
      const [u] = await tx.select({ status: users.status }).from(users).where(eq(users.id, id));
      if (u?.status !== 'hoat_dong' || !(await timNhanVien(tx, id))) {
        throw invalid('Người được chọn không hợp lệ.');
      }
    }
  }

  /**
   * Giao việc hoặc đổi hạn: CV_GIAO, hoặc quản lý dự án của việc đó. `nguoi` là người được giao
   * mới (null khi chỉ đổi hạn): phải trong nhóm, hoặc là người của dự án mình quản lý.
   */
  private async kiemGiao(
    tx: DbOrTx,
    actor: UserActor,
    nguoi: string | null,
    duAnRow: DuAn | undefined,
  ) {
    if (duAnRow && (await this.projects.duocSua(tx, actor, duAnRow))) {
      if (nguoi && nguoiDuAn(duAnRow).includes(nguoi)) return;
    } else if (!can(actor, 'CV_GIAO')) {
      throw new ProblemError(403, 'forbidden', 'Bạn không có quyền giao việc hoặc đổi hạn.');
    }
    if (
      nguoi &&
      nguoi !== actor.id &&
      !(await this.scope.userIdsInScope(actor, tx)).includes(nguoi)
    ) {
      throw outOfScope('Chỉ giao việc cho nhân viên trong nhóm của bạn.');
    }
  }

  /** Việc thêm vào dự án: phải là người của dự án; dự án đã hoàn thành thì chỉ quản lý, và mở lại. */
  private async duAnNhanViec(tx: DbOrTx, actor: UserActor, id: string, ctx: RequestContext) {
    const d = await this.projects.find(actor, id, tx, true);
    const sua = await this.projects.duocSua(tx, actor, d);
    if (!sua && !nguoiDuAn(d).includes(actor.id)) {
      throw new ProblemError(403, 'forbidden', 'Bạn không phải thành viên dự án.');
    }
    if (d.trangThai === 'huy') throw invalid('Dự án đã hủy.');
    if (d.trangThai !== 'hoan_thanh') return d;
    if (!sua) throw invalid('Dự án đã hoàn thành, nhờ quản lý dự án thêm việc.');
    const [row] = await tx
      .update(duAn)
      .set({
        trangThai: 'dang_thuc_hien',
        ngayKetThuc: null,
        version: d.version + 1,
        updatedAt: new Date(),
        updatedBy: actor.id,
      })
      .where(eq(duAn.id, d.id))
      .returning();
    await this.audit.record(
      {
        actor,
        action: 'du_an.mo_lai',
        entity: 'ops.du_an',
        entityId: d.id,
        before: d,
        after: row,
        ctx,
      },
      tx,
    );
    await this.projects.ghiTraoDoi(tx, actor, d.id, 'Mở lại dự án do thêm việc bổ sung.');
    return row!;
  }

  private async baoGiaoViec(
    tx: DbOrTx,
    actor: UserActor,
    v: CongViec,
    den: readonly (string | null)[],
  ) {
    await guiThongBao(tx, {
      den,
      nguoiGui: actor.id,
      loai: 'cv',
      tieuDe: `Công việc ${v.code}: ${v.tieuDe ?? ''}`,
      noiDung: v.hanXuLy ? `Hạn ${v.hanXuLy.split('-').reverse().join('/')}` : null,
      link: `tasks/${v.id}`,
    });
  }

  /** Phần tạo của `task_save_`. */
  async create(
    tx: DbOrTx,
    actor: UserActor,
    input: z.infer<typeof TaskCreateBody>,
    ctx: RequestContext,
  ) {
    chiNhanVien(actor);
    const { checklist, du_an_id, khach_hang_id, mau_id, loai_bc, ky, khoan_no, ...rest } = input;
    const mau = mau_id ? await this.mauSuVu(tx, mau_id) : undefined;
    const tieuDe = rest.tieu_de ?? mau?.tenViec;
    if (!tieuDe) throw invalid('Nhập tiêu đề công việc.');
    const loaiBc = loai_bc === undefined ? (mau?.loaiBc ?? null) : loai_bc;
    if (loaiBc && !ky) throw invalid(`Chọn kỳ báo cáo để tạo phiếu "${loaiBc}".`);
    if (loaiBc && !can(actor, 'BC_LAP')) {
      throw new ProblemError(403, 'forbidden', 'Bạn không có quyền lập phiếu báo cáo.');
    }

    const d = du_an_id ? await this.duAnNhanViec(tx, actor, du_an_id, ctx) : undefined;
    let khachId = d?.khachHangId ?? null;
    if (d) {
      if (khach_hang_id && khach_hang_id !== d.khachHangId) {
        throw invalid('Khách hàng không khớp với dự án.');
      }
    } else {
      if (!khach_hang_id) throw invalid('Chọn khách hàng hoặc dự án.');
      const [kh] = await tx
        .select({ id: khachHang.id })
        .from(khachHang)
        .where(and(eq(khachHang.id, khach_hang_id), khachTrongPhamVi(this.scope, actor)));
      if (!kh) throw outOfScope('Bạn không có quyền với khách hàng này.');
      khachId = kh.id;
    }
    const danhMuc =
      rest.danh_muc || mau?.danhMuc || doan_danh_muc_cv(tieuDe, mau?.code ?? null) || 'Khác';
    const nguoi =
      rest.nguoi_thuc_hien ??
      (await this.nvPhapLyCuaKhach(tx, actor, khachId, danhMuc)) ??
      actor.id;
    await this.nhanVienHoatDong(tx, [nguoi, rest.nguoi_giam_sat, ...(rest.nguoi_phoi_hop ?? [])]);
    if (nguoi !== actor.id) await this.kiemGiao(tx, actor, nguoi, d);

    const han =
      rest.han_xu_ly ??
      (mau?.hanNgay
        ? ngay_lam_viec_ke_tiep(cong_ngay(ngay_viet_nam(), mau.hanNgay), await ngayLe(tx))
        : null);
    const dauMuc = checklist ?? tach_checklist(mau?.checklist ?? []);
    let [row] = await tx
      .insert(congViec)
      .values({
        ...vaoCot<typeof congViec.$inferInsert>(rest),
        tieuDe,
        danhMuc,
        hanXuLy: han,
        mauCongViecId: mau?.id ?? null,
        mauCongViecCode: mau?.code ?? null,
        ky: ky ?? null,
        ngayDauKy: (ky && ngay_dau_ky_viec(ky)) || null,
        code: await nextCode(tx, 'ops.cong_viec'),
        khachHangId: khachId,
        duAnId: d?.id ?? null,
        loai: 'su_vu',
        nguoiThucHien: nguoi,
        nguoiGiao: actor.id,
        uuTien: rest.uu_tien ?? mau?.uuTien ?? 'trung_binh',
        trangThai: 'chua_bat_dau',
        tienDo: '0',
        createdBy: actor.id,
        updatedBy: actor.id,
      })
      .returning();
    if (dauMuc.length) {
      await tx
        .insert(congViecChecklist)
        .values(dauMuc.map((noiDung, i) => ({ congViecId: row!.id, stt: i + 1, noiDung })));
    }
    if (khoan_no?.length) await this.datKhoanNo(tx, actor, row!, khoan_no, ctx);
    if (loaiBc) {
      if (!khachId) throw invalid('Công việc chưa gắn khách hàng, không lập được phiếu báo cáo.');
      const bc = await taoPhieu(
        tx,
        this.audit,
        actor,
        {
          khachHangId: khachId,
          loaiBc,
          ky: ky!,
          tinhTrangPs: 'co_phat_sinh',
          nguoiLap: nguoi,
          hanNop: han,
          congViecId: row!.id,
          ghiChuLichSu: `Tạo phiếu từ việc sự vụ ${row!.code}`,
        },
        ctx,
      );
      [row] = await tx
        .update(congViec)
        .set({ baoCaoId: bc.id, baoCaoCode: bc.code })
        .where(eq(congViec.id, row!.id))
        .returning();
    }
    await this.audit.record(
      {
        actor,
        action: 'cong_viec.tao',
        entity: 'ops.cong_viec',
        entityId: row!.id,
        after: row,
        ctx,
      },
      tx,
    );
    await this.baoGiaoViec(tx, actor, row!, [
      row!.nguoiThucHien,
      row!.nguoiGiamSat,
      ...(row!.nguoiPhoiHop ?? []),
    ]);
    return this.view(tx, row!);
  }

  private async mauSuVu(tx: DbOrTx, id: string) {
    const [mau] = await tx
      .select()
      .from(mauCongViec)
      .where(
        and(
          eq(mauCongViec.id, id),
          isNull(mauCongViec.deletedAt),
          eq(mauCongViec.kichHoat, true),
          eq(mauCongViec.chuKy, 'su_vu'),
        ),
      );
    if (!mau) throw invalid('Mẫu việc sự vụ không tồn tại hoặc đã tắt.');
    return mau;
  }

  /**
   * `task_save_`: việc thuộc riêng mảng Pháp lý mà không chọn người thì giao NV pháp lý của khách, khi
   * người tạo không làm pháp lý và NV đó trong phạm vi của họ.
   */
  private async nvPhapLyCuaKhach(
    tx: DbOrTx,
    actor: UserActor,
    khachId: string | null,
    danhMuc: string,
  ): Promise<string | null> {
    if (!khachId || chi_thuoc_mang('DanhMucCV', danhMuc) !== 'phap_ly') return null;
    if (mangCuaActor(actor) === 'phap_ly') return null;
    const [kh] = await tx
      .select({ id: khachHang.nvPhapLy, status: users.status })
      .from(khachHang)
      .innerJoin(users, eq(users.id, khachHang.nvPhapLy))
      .where(eq(khachHang.id, khachId));
    if (kh?.status !== 'hoat_dong' || !(await timNhanVien(tx, kh.id!))) return null;
    return (await this.scope.userIdsInScope(actor, tx)).includes(kh.id!) ? kh.id : null;
  }

  /**
   * `task_transfer_`: chuyển mọi việc chưa đóng (và tùy chọn khách phụ trách, phiếu nháp) từ người này
   * sang người khác. Như hệ cũ: không đổi phối hợp, giám sát; không chặn vì khóa sổ.
   */
  async transfer(
    tx: DbOrTx,
    actor: UserActor,
    input: z.infer<typeof TaskTransferBody>,
    ctx: RequestContext,
  ) {
    chiNhanVien(actor);
    const { tu_nguoi_id: tu, den_nguoi_id: den, kem_khach } = input;
    if (tu === den) throw invalid('Người nhận phải khác người giao.');
    if (!(await timNhanVien(tx, tu))) throw invalid('Người giao không hợp lệ.');
    await this.nhanVienHoatDong(tx, [den]);
    if (actor.roleCode !== 'AD') {
      const nhom = await this.scope.userIdsInScope(actor, tx);
      if (!nhom.includes(tu) || !nhom.includes(den)) {
        throw outOfScope('Chỉ chuyển giao trong nhóm của bạn.');
      }
    }

    const viec = await tx
      .select()
      .from(congViec)
      .where(
        and(
          eq(congViec.nguoiThucHien, tu),
          isNull(congViec.deletedAt),
          eq(congViec.luuTru, false),
          CON_MO,
        ),
      )
      .orderBy(asc(congViec.code))
      .for('update');
    for (const v of viec) {
      await this.ghi(tx, actor, v, { nguoiThucHien: den }, 'cong_viec.chuyen_giao', ctx);
    }

    let soKhach = 0;
    let soPhieu = 0;
    if (kem_khach) {
      const nguoiNhan = (await timNhanVien(tx, den))!;
      const laNv = nguoiNhan.vai_tro === 'NV';
      const ds = await tx
        .select()
        .from(khachHang)
        .where(and(eq(khachHang.nvPhuTrach, tu), isNull(khachHang.deletedAt)))
        .orderBy(asc(khachHang.code))
        .for('update');
      for (const kh of ds) {
        const [row] = await tx
          .update(khachHang)
          .set({
            nvPhuTrach: den,
            truongNhom: laNv ? nguoiNhan.quan_ly : kh.truongNhom,
            version: kh.version + 1,
            updatedAt: new Date(),
            updatedBy: actor.id,
          })
          .where(eq(khachHang.id, kh.id))
          .returning();
        await this.audit.record(
          {
            actor,
            action: 'khach_hang.chuyen_giao',
            entity: 'crm.khach_hang',
            entityId: kh.id,
            before: kh,
            after: row,
            ctx,
          },
          tx,
        );
      }
      soKhach = ds.length;

      const phieu = await tx
        .select()
        .from(baoCao)
        .where(
          and(
            eq(baoCao.nguoiLap, tu),
            isNull(baoCao.deletedAt),
            eq(baoCao.luuTru, false),
            inArray(baoCao.trangThai, ['nhap', 'tra_ve']),
          ),
        )
        .orderBy(asc(baoCao.code))
        .for('update');
      for (const bc of phieu) {
        const [row] = await tx
          .update(baoCao)
          .set({
            nguoiLap: den,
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
      soPhieu = phieu.length;
    }

    const ketQua = { cong_viec: viec.length, khach_hang: soKhach, bao_cao: soPhieu };
    if (viec.length || soKhach || soPhieu) {
      await guiThongBao(tx, {
        den: [den],
        nguoiGui: actor.id,
        loai: 'cv',
        tieuDe: 'Bạn được chuyển giao công việc',
        noiDung: `${viec.length} việc, ${soKhach} khách hàng, ${soPhieu} phiếu báo cáo`,
        link: 'tasks',
      });
    }
    return ketQua;
  }

  private async ghi(
    tx: DbOrTx,
    actor: UserActor | null,
    cur: CongViec,
    patch: Partial<typeof congViec.$inferInsert>,
    action: string,
    ctx: RequestContext,
  ): Promise<CongViec> {
    const [row] = await tx
      .update(congViec)
      .set({
        ...patch,
        version: cur.version + 1,
        updatedAt: new Date(),
        updatedBy: actor?.id ?? null,
      })
      .where(eq(congViec.id, cur.id))
      .returning();
    await this.audit.record(
      { actor, action, entity: 'ops.cong_viec', entityId: cur.id, before: cur, after: row, ctx },
      tx,
    );
    return row!;
  }

  /**
   * Luồng báo cáo đổi trạng thái việc gắn phiếu (`Reports.js:bc_submit_`, `bc_reject_`, `bc_complete_`…),
   * patch đã qua `dong_bo_viec_tu_phieu`. Người gọi đã khóa dòng việc (sau advisory khóa sổ). Việc nhập liệu
   * của tháng đã khóa sổ thì từ chối như mọi đường sửa việc. `actor` null: khách quyết qua link công khai.
   */
  async dongBoTuBaoCao(
    tx: DbOrTx,
    actor: UserActor | null,
    cur: CongViec,
    patch: DongBoViec,
    n: NguCanhViec,
    ctx: RequestContext,
  ): Promise<CongViec> {
    await this.duyet.kiemChuaKhoa(tx, cur, n);
    const dong = patch.trang_thai === 'hoan_thanh';
    const row = await this.ghi(
      tx,
      actor,
      cur,
      {
        trangThai: patch.trang_thai,
        ...(patch.tien_do !== undefined ? { tienDo: String(patch.tien_do) } : {}),
        ngayHoanThanh: dong ? (patch.ngay_hoan_thanh ?? ngay_viet_nam()) : null,
      },
      'cong_viec.dong_bo_bao_cao',
      ctx,
    );
    if (dong) await this.moBuocSau(tx, actor, row, ctx);
    return row;
  }

  /** `cl_merge_`: giữ dấu tick của đầu mục trùng nội dung. */
  private async thayChecklist(tx: DbOrTx, id: string, noiDung: readonly string[]) {
    const cu = await this.checklist(tx, id);
    await tx.delete(congViecChecklist).where(eq(congViecChecklist.congViecId, id));
    if (!noiDung.length) return;
    await tx.insert(congViecChecklist).values(
      noiDung.map((nd, i) => {
        const o = cu.find((c) => c.noiDung === nd);
        return {
          congViecId: id,
          stt: i + 1,
          noiDung: nd,
          xong: o?.xong ?? false,
          nguoiTick: o?.nguoiTick ?? null,
          luc: o?.luc ?? null,
        };
      }),
    );
  }

  async update(
    actor: UserActor,
    id: string,
    version: number,
    input: z.infer<typeof TaskPatchBody>,
    ctx: RequestContext,
  ) {
    return this.db.transaction(async (tx) => {
      const cur = await this.khoa(actor, id, version, tx);
      const n = await this.duyet.kiemChuaKhoa(tx, cur);
      const { checklist, khoan_no, ...rest } = input;
      if (checklist) {
        kiem_sua_checklist({ trang_thai: cur.trangThai, can_xac_nhan: n.can_xac_nhan });
        // Chủ dự án chốt 2026-12-10: việc cần xác nhận thì chỉ người duyệt hợp lệ được bớt bước.
        kiem_bot_buoc_checklist({
          can_xac_nhan: n.can_xac_nhan,
          cu: n.checklist.map((c) => c.noiDung),
          moi: checklist,
          la_nguoi_duyet:
            n.can_xac_nhan &&
            duoc_duyet_viec({
              nguoi_xem: actor.id,
              nguoi_thuc_hien: cur.nguoiThucHien,
              nguoi_da_lam: n.nguoi_da_lam,
              co_quyen: can(actor, 'BV_DUYET'),
              trong_pham_vi: await this.duyet.trongPhamVi(
                tx,
                actor,
                cur.nguoiThucHien,
                n.truong_nhom,
              ),
            }),
        });
      }
      if (rest.nguoi_thuc_hien === null) throw invalid('Công việc phải có người thực hiện.');
      const doiNguoi = !!rest.nguoi_thuc_hien && rest.nguoi_thuc_hien !== cur.nguoiThucHien;
      const doiHan = rest.han_xu_ly !== undefined && rest.han_xu_ly !== cur.hanXuLy;
      await this.nhanVienHoatDong(tx, [
        doiNguoi ? rest.nguoi_thuc_hien : null,
        rest.nguoi_giam_sat === cur.nguoiGiamSat ? null : rest.nguoi_giam_sat,
        ...(rest.nguoi_phoi_hop ?? []).filter((u) => !(cur.nguoiPhoiHop ?? []).includes(u)),
      ]);
      if (doiNguoi || doiHan) {
        const [d] = cur.duAnId ? await tx.select().from(duAn).where(eq(duAn.id, cur.duAnId)) : [];
        await this.kiemGiao(tx, actor, doiNguoi ? rest.nguoi_thuc_hien! : null, d);
      }
      await kiemThamChieuTep(tx, 'cong_viec', id, [rest.file_dinh_kem]);
      const patch = vaoCot<typeof congViec.$inferInsert>(rest);
      if (checklist) {
        await this.thayChecklist(tx, id, checklist);
        const pt = tien_do_checklist(await this.checklist(tx, id));
        if (pt !== null && cur.trangThai !== 'hoan_thanh') patch.tienDo = String(pt);
      }
      if (khoan_no) await this.datKhoanNo(tx, actor, cur, khoan_no, ctx);
      const row = await this.ghi(tx, actor, cur, patch, 'cong_viec.sua', ctx);
      const nhanMoi = [
        ...(doiNguoi || doiHan ? [row.nguoiThucHien] : []),
        ...(rest.nguoi_phoi_hop ?? []).filter((u) => !(cur.nguoiPhoiHop ?? []).includes(u)),
        ...(row.nguoiGiamSat !== cur.nguoiGiamSat ? [row.nguoiGiamSat] : []),
      ];
      await this.baoGiaoViec(tx, actor, row, nhanMoi);
      return this.view(tx, row);
    });
  }

  /** `wf_onTaskDone_`: mở các bước chờ việc vừa đóng, khi mọi bước trước của chúng đã đóng. */
  private async moBuocSau(tx: DbOrTx, actor: UserActor | null, v: CongViec, ctx: RequestContext) {
    if (!v.duAnId) return;
    const sau = await tx
      .select()
      .from(congViec)
      .where(
        and(
          eq(congViec.duAnId, v.duAnId),
          isNull(congViec.deletedAt),
          sql`${v.id}::uuid = any(${congViec.choViec})`,
          CON_MO,
        ),
      )
      .orderBy(asc(congViec.code))
      .for('update');
    if (!sau.length) return;
    const [d] = await tx.select().from(duAn).where(eq(duAn.id, v.duAnId));
    const le = await ngayLe(tx);
    for (const x of sau) {
      const truoc = await this.buoc(tx, x.choViec ?? []);
      if (truoc.some((t) => !cong_viec_da_dong(t.trang_thai))) continue;
      const lich = lich_buoc_vua_mo({
        so_ngay_buoc: x.soNgayBuoc,
        han_du_an: d?.hanHoanThanh ?? null,
        hom_nay: ngay_viet_nam(),
        ngay_le: le,
      });
      await this.ghi(
        tx,
        actor,
        x,
        { batDau: lich.bat_dau, ...(lich.han_xu_ly ? { hanXuLy: lich.han_xu_ly } : {}) },
        'cong_viec.den_luot',
        ctx,
      );
      await guiThongBao(tx, {
        den: [x.nguoiThucHien],
        nguoiGui: actor?.id ?? null,
        loai: 'buoc',
        tieuDe: `Đến lượt bạn: ${x.tieuDe ?? x.code}`,
        noiDung: `Bước trước "${v.tieuDe ?? v.code}" đã ${v.trangThai === 'huy' ? 'hủy' : 'xong'}.`,
        link: `tasks/${x.id}`,
      });
    }
  }

  async moveStatus(
    tx: DbOrTx,
    actor: UserActor,
    id: string,
    version: number,
    input: z.infer<typeof TaskStatusBody>,
    ctx: RequestContext,
  ) {
    const cur = await this.khoa(actor, id, version, tx);
    const moi = input.trang_thai;
    if (moi === cur.trangThai) return this.view(tx, cur);
    kiem_buoc_truoc(moi, await this.buoc(tx, cur.choViec ?? []));
    if (moi === 'hoan_thanh' || moi === 'cho_duyet') {
      // Việc cần quản lý xác nhận: như `bv_onStatus_` (Chờ duyệt, hoặc người duyệt hợp lệ xác nhận luôn).
      const kq = await this.duyet.doiTrangThai(tx, actor, cur, moi, ctx);
      if (kq) {
        if (kq.dong) await this.moBuocSau(tx, actor, kq.row, ctx);
        return this.view(tx, kq.row);
      }
    } else {
      const n = await this.duyet.kiemChuaKhoa(tx, cur);
      kiem_roi_cho_duyet({ trang_thai: cur.trangThai, can_xac_nhan: n.can_xac_nhan });
    }
    const patch: Partial<typeof congViec.$inferInsert> = { trangThai: moi, ngayHoanThanh: null };
    if (moi === 'hoan_thanh') {
      kiem_hoan_thanh(await this.checklist(tx, id));
      patch.ngayHoanThanh = ngay_viet_nam();
      patch.tienDo = '100';
    }
    const row = await this.ghi(tx, actor, cur, patch, 'cong_viec.doi_trang_thai', ctx);
    if (cong_viec_da_dong(moi)) await this.moBuocSau(tx, actor, row, ctx);
    return this.view(tx, row);
  }

  /** `task_check_`. Không cần If-Match: hai người tick hai đầu mục khác nhau không đè nhau. */
  async check(
    tx: DbOrTx,
    actor: UserActor,
    id: string,
    itemId: string,
    input: z.infer<typeof CheckBody>,
    ctx: RequestContext,
  ) {
    const cur = await this.find(actor, id, tx, true);
    const n = await this.duyet.kiemChuaKhoa(tx, cur);
    kiem_sua_checklist({ trang_thai: cur.trangThai, can_xac_nhan: n.can_xac_nhan });
    const moi = trang_thai_sau_tick(cur.trangThai, input.xong);
    if (moi) kiem_buoc_truoc(moi, await this.buoc(tx, cur.choViec ?? []));
    const [muc] = await tx
      .update(congViecChecklist)
      .set({
        xong: input.xong,
        nguoiTick: input.xong ? actor.id : null,
        luc: input.xong ? new Date() : null,
        updatedAt: new Date(),
      })
      .where(and(eq(congViecChecklist.id, itemId), eq(congViecChecklist.congViecId, id)))
      .returning({ id: congViecChecklist.id });
    if (!muc) throw notFound('Đầu mục không tồn tại.');
    const pt = tien_do_checklist(await this.checklist(tx, id));
    const row = await this.ghi(
      tx,
      actor,
      cur,
      { ...(pt === null ? {} : { tienDo: String(pt) }), ...(moi ? { trangThai: moi } : {}) },
      'cong_viec.tick',
      ctx,
    );
    return this.view(tx, row);
  }
  /** `bv_submit_`: gửi quản lý duyệt (việc cần xác nhận). */
  async submit(tx: DbOrTx, actor: UserActor, id: string, version: number, ctx: RequestContext) {
    const cur = await this.khoa(actor, id, version, tx);
    kiem_buoc_truoc('cho_duyet', await this.buoc(tx, cur.choViec ?? []));
    return this.view(tx, await this.duyet.guiDuyet(tx, actor, cur, ctx));
  }

  /** `bv_review_` xác nhận: việc đóng, mở các bước sau. */
  async confirm(
    tx: DbOrTx,
    actor: UserActor,
    id: string,
    version: number,
    input: z.infer<typeof ConfirmBody>,
    ctx: RequestContext,
  ) {
    const cur = await this.khoa(actor, id, version, tx);
    const row = await this.duyet.xacNhan(tx, actor, cur, input, ctx);
    await this.moBuocSau(tx, actor, row, ctx);
    return this.view(tx, row);
  }

  /** `bv_review_` trả lại. */
  async returnTask(
    tx: DbOrTx,
    actor: UserActor,
    id: string,
    version: number,
    input: z.infer<typeof ReturnBody>,
    ctx: RequestContext,
  ) {
    const cur = await this.khoa(actor, id, version, tx);
    return this.view(tx, await this.duyet.traLai(tx, actor, cur, input, ctx));
  }

  /** `pm_tick_`. Không cần If-Match, như tick checklist. */
  async reconcile(
    tx: DbOrTx,
    actor: UserActor,
    id: string,
    input: z.infer<typeof ReconcileBody>,
    ctx: RequestContext,
  ) {
    const cur = await this.find(actor, id, tx, true);
    return this.view(tx, await this.duyet.doiChieuTaiKhoan(tx, actor, cur, input, ctx));
  }

  /** Cho file công việc (`tep`): khách của việc, đã kiểm phạm vi. */
  async choTep(tx: DbOrTx, actor: UserActor, id: string) {
    const v = await this.find(actor, id, tx);
    return {
      khach_hang_id: v.khachHangId,
      khong_tai: v.luuTru ? 'Công việc đã lưu trữ, không tải thêm file.' : null,
    };
  }

  /** Mục kiểm tra, đối chiếu tài khoản, lịch sử duyệt của một việc. */
  async review(actor: UserActor, id: string) {
    return this.duyet.chiTiet(this.db, actor, await this.find(actor, id, this.db));
  }
}
