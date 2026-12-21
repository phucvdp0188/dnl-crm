/**
 * Phần mềm kế toán và phân quyền của khách (`BangViec.js:pm_soft_`, `pm_softRow_`, `pm_softSave_`,
 * `pm_tkCheck_`, bản 3.16.26, chưa đối chiếu 3.16.28/29). Đọc `KH_XEM`, ghi `HS_SUA`
 * (`TABLE_ACL.PMKT_ThongTin`); một dòng mỗi khách. Không lưu tài khoản đăng nhập, mật khẩu (C15).
 */
import {
  canh_bao_phan_mem,
  ENUM_NGHIEP_VU,
  kiem_tai_khoan,
  ky_nhap_lieu_mac_dinh,
  ma_enum,
  ngay_viet_nam,
} from '@dnl/domain';
import { Inject, Injectable } from '@nestjs/common';
import { and, asc, eq, inArray, isNull, ne, or } from 'drizzle-orm';
import { z } from 'zod';
import { AuditService, type RequestContext } from '../audit/audit.service.js';
import type { UserActor } from '../auth/actor.js';
import {
  invalid,
  maEnum,
  mangCuaActor,
  ngay,
  notFound,
  outOfScope,
  tenNguoiDung,
  text,
} from '../common/chung.js';
import { nextCode } from '../common/code-sequence.js';
import { vaoCot } from '../common/cot.js';
import { ProblemError } from '../common/problem.js';
import { versionConflict } from '../common/version.js';
import { DB, type Db, type DbOrTx } from '../db/client.js';
import { dichVuCoHan, heThongTk, khachHang, mauTk, pmktThongTin } from '../db/schema/index.js';
import { ScopeService } from '../scope/scope.service.js';
import { khachKeToan, khachTrongPham, type KhachPmkt } from './pmkt-du-lieu.js';

const E = ENUM_NGHIEP_VU;
const pq = maEnum(E.TT_PQ.ma);
const soHieu = z.array(z.string().trim().min(1).max(20)).max(500);

const truong = {
  phan_mem: maEnum(E.PHAN_MEM_KT.ma),
  hinh_thuc: maEnum(E.HINH_THUC_PM.ma),
  ten_csdl: text(200),
  han_ban_quyen: ngay,
  pq_tai_khoan_rieng: pq,
  pq_quan_ly_khoa_so: pq,
  pq_doi_mk_quan_tri: pq,
  pq_khach_chi_xem: pq,
  pq_khoa_nv_nghi: pq,
  ngay_sao_luu: ngay,
  che_do_kt: maEnum(E.CHE_DO_KT.ma),
  tai_khoan: soHieu.optional(),
  tk_chi_tiet: z
    .record(z.string().max(20), z.string().max(200))
    .refine((v) => Object.keys(v).length <= 500)
    .optional(),
  tk_doi_chieu: soHieu.optional(),
  ghi_chu: text(4000),
};
export const SoftwareCreateBody = z.strictObject({
  ...truong,
  khach_hang_id: z.uuid(),
  phan_mem: z.enum(E.PHAN_MEM_KT.ma as [string, ...string[]]),
});
export const SoftwarePatchBody = z.strictObject(truong);
export const SoftwareQuery = z.object({ nv: z.uuid().optional() });
export const AccountsQuery = z.object({
  che_do_kt: z.enum(E.CHE_DO_KT.ma as [string, ...string[]]),
});

type Row = typeof pmktThongTin.$inferSelect;
type PatchInput = z.infer<typeof SoftwarePatchBody>;

/** Tên dịch vụ có hạn được coi là bản quyền phần mềm kế toán. */
const BAN_QUYEN = /phần mềm|misa|fast|smart|bravo/i;

/** Khách theo TT 200 (cũ) đối chiếu danh mục TT 99 (`pm_tkDm_`). */
const heThongCua = (cheDo: string) =>
  cheDo === ma_enum('CHE_DO_KT', 'TT 133')
    ? ma_enum('HE_THONG_TK', 'TT 133')!
    : ma_enum('HE_THONG_TK', 'TT 99')!;

@Injectable()
export class AccountingSoftwareService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly scope: ScopeService,
    private readonly audit: AuditService,
  ) {}

  /** Số hiệu đang dùng của hệ thống tài khoản theo chế độ; null khi chưa chọn chế độ. */
  private async danhMucTk(tx: DbOrTx) {
    const ds = await tx
      .select({ cheDo: heThongTk.cheDo, so: heThongTk.soHieu })
      .from(heThongTk)
      .where(and(eq(heThongTk.kichHoat, true), isNull(heThongTk.deletedAt)));
    return (cheDo: string | null): Set<string> | null =>
      cheDo ? new Set(ds.filter((d) => d.cheDo === heThongCua(cheDo)).map((d) => d.so)) : null;
  }

  /** Dòng phần mềm của khách (dùng cả ở Tổng quan để đếm cảnh báo). */
  async views(tx: DbOrTx, khach: readonly KhachPmkt[]) {
    const ids = khach.map((k) => k.id);
    const info = ids.length
      ? await tx
          .select()
          .from(pmktThongTin)
          .where(and(inArray(pmktThongTin.khachHangId, ids), isNull(pmktThongTin.deletedAt)))
      : [];
    const coHan = ids.length
      ? await tx
          .select()
          .from(dichVuCoHan)
          .where(
            and(
              inArray(dichVuCoHan.khachHangId, ids),
              isNull(dichVuCoHan.deletedAt),
              or(isNull(dichVuCoHan.trangThai), ne(dichVuCoHan.trangThai, 'ngung')),
            ),
          )
      : [];
    const banQuyen = new Map<string, string>();
    for (const d of coHan) {
      if (!d.denNgay || !BAN_QUYEN.test(`${d.tenDv ?? ''} ${d.maDv ?? ''}`)) continue;
      if (d.denNgay > (banQuyen.get(d.khachHangId) ?? '')) banQuyen.set(d.khachHangId, d.denNgay);
    }
    const dm = await this.danhMucTk(tx);
    const homNay = ngay_viet_nam();
    const ten = await tenNguoiDung(tx, [
      ...khach.map((k) => k.nv_phu_trach),
      ...info.map((i) => i.updatedBy),
    ]);
    return khach.map((k) => {
      const x = info.find((i) => i.khachHangId === k.id);
      const han = x?.hanBanQuyen ?? banQuyen.get(k.id) ?? null;
      const tk = x?.taiKhoan ?? [];
      const he = dm(x?.cheDoKt ?? null);
      const { canh_bao, so_quyen_thieu } = canh_bao_phan_mem(
        x
          ? {
              che_do_kt: x.cheDoKt,
              tai_khoan: tk,
              phan_quyen: [
                x.pqTaiKhoanRieng,
                x.pqQuanLyKhoaSo,
                x.pqDoiMkQuanTri,
                x.pqKhachChiXem,
                x.pqKhoaNvNghi,
              ],
              ngay_sao_luu: x.ngaySaoLuu,
            }
          : null,
        { hom_nay: homNay, han_ban_quyen: han, tk_sai: he ? tk.filter((t) => !he.has(t)) : [] },
      );
      return {
        khach_hang_id: k.id,
        ma_khach_hang: k.code,
        ten_khach_hang: k.ten,
        mst: k.mst,
        linh_vuc: k.linh_vuc,
        nv_phu_trach: k.nv_phu_trach,
        ten_nv_phu_trach: ten(k.nv_phu_trach),
        han_ban_quyen_hieu_luc: han,
        nguon_han_ban_quyen: x?.hanBanQuyen
          ? ('khai_bao' as const)
          : han
            ? ('dich_vu_co_han' as const)
            : null,
        canh_bao,
        so_quyen_thieu,
        thong_tin: x
          ? {
              id: x.id,
              version: x.version,
              phan_mem: x.phanMem,
              hinh_thuc: x.hinhThuc,
              ten_csdl: x.tenCsdl,
              han_ban_quyen: x.hanBanQuyen,
              pq_tai_khoan_rieng: x.pqTaiKhoanRieng,
              pq_quan_ly_khoa_so: x.pqQuanLyKhoaSo,
              pq_doi_mk_quan_tri: x.pqDoiMkQuanTri,
              pq_khach_chi_xem: x.pqKhachChiXem,
              pq_khoa_nv_nghi: x.pqKhoaNvNghi,
              ngay_sao_luu: x.ngaySaoLuu,
              che_do_kt: x.cheDoKt,
              tai_khoan: tk,
              tk_chi_tiet: (x.tkChiTiet ?? {}) as Record<string, string>,
              tk_doi_chieu: x.tkDoiChieu ?? [],
              ghi_chu: x.ghiChu,
              cap_nhat_luc: x.capNhatLuc?.toISOString() ?? null,
              ten_nguoi_cap_nhat: ten(x.updatedBy),
            }
          : null,
      };
    });
  }

  async list(actor: UserActor, q: z.infer<typeof SoftwareQuery>) {
    const ky = ky_nhap_lieu_mac_dinh(ngay_viet_nam());
    const { khach } = await khachKeToan(this.db, this.scope, actor, [ky], q.nv);
    return { rows: await this.views(this.db, khach) };
  }

  /** Danh mục tài khoản và mẫu theo lĩnh vực của một chế độ, cho form khai báo. */
  async accounts(q: z.infer<typeof AccountsQuery>) {
    const cheDo = heThongCua(q.che_do_kt);
    const tk = await this.db
      .select()
      .from(heThongTk)
      .where(
        and(eq(heThongTk.cheDo, cheDo), eq(heThongTk.kichHoat, true), isNull(heThongTk.deletedAt)),
      )
      .orderBy(asc(heThongTk.thuTu), asc(heThongTk.soHieu));
    const mau = await this.db
      .select()
      .from(mauTk)
      .where(and(eq(mauTk.cheDo, cheDo), isNull(mauTk.deletedAt)))
      .orderBy(asc(mauTk.code));
    return {
      rows: tk.map((t) => ({
        so_hieu: t.soHieu,
        ten: t.ten,
        cap: t.cap,
        tk_cha: t.tkCha,
        nhom: t.nhom,
      })),
      mau: mau.map((m) => ({
        linh_vuc: m.linhVuc,
        tai_khoan: m.danhSach ?? [],
        tk_doi_chieu: m.doiChieu ?? [],
      })),
    };
  }

  /** Khách đích của lệnh ghi; ngoài phạm vi thì null. */
  private async khachDich(tx: DbOrTx, actor: UserActor, id: string) {
    if (mangCuaActor(actor) === 'phap_ly') {
      throw new ProblemError(403, 'forbidden', 'Thông tin phần mềm kế toán thuộc mảng Kế toán.');
    }
    const [kh] = await khachTrongPham(tx, this.scope, actor, eq(khachHang.id, id));
    return kh ?? null;
  }

  private async giaTri(tx: DbOrTx, input: PatchInput, cur: Row | null) {
    const patch = vaoCot<Row>(input);
    const { tai_khoan, tk_chi_tiet, tk_doi_chieu } = input;
    if (tai_khoan === undefined && tk_chi_tiet === undefined && tk_doi_chieu === undefined) {
      return patch;
    }
    const cheDo = input.che_do_kt !== undefined ? input.che_do_kt : (cur?.cheDoKt ?? null);
    // Tài khoản không gửi thì không kiểm lại theo danh mục (`pm_tkCheck_`).
    const dm =
      tai_khoan !== undefined ? (await this.danhMucTk(tx))(cheDo) : new Set(cur?.taiKhoan ?? []);
    const kq = kiem_tai_khoan(
      {
        tai_khoan: [...(tai_khoan ?? cur?.taiKhoan ?? [])],
        tk_doi_chieu: tk_doi_chieu ?? [],
        tk_chi_tiet: tk_chi_tiet ?? {},
      },
      dm,
    );
    if (tai_khoan !== undefined) patch.taiKhoan = [...kq.tai_khoan];
    if (tk_chi_tiet !== undefined) patch.tkChiTiet = kq.tk_chi_tiet;
    if (tk_doi_chieu !== undefined) patch.tkDoiChieu = [...kq.tk_doi_chieu];
    return patch;
  }

  private async view(tx: DbOrTx, actor: UserActor, khachHangId: string) {
    const [kh] = await khachTrongPham(tx, this.scope, actor, eq(khachHang.id, khachHangId));
    return (await this.views(tx, [kh!]))[0]!;
  }

  async create(
    tx: DbOrTx,
    actor: UserActor,
    input: z.infer<typeof SoftwareCreateBody>,
    ctx: RequestContext,
  ) {
    const { khach_hang_id, ...con_lai } = input;
    if (!(await this.khachDich(tx, actor, khach_hang_id))) {
      throw outOfScope('Bạn không có quyền với khách hàng này.');
    }
    const patch = await this.giaTri(tx, con_lai, null);
    const [row] = await tx
      .insert(pmktThongTin)
      .values({
        ...patch,
        khachHangId: khach_hang_id,
        code: await nextCode(tx, 'ops.pmkt_thong_tin'),
        capNhatLuc: new Date(),
        createdBy: actor.id,
        updatedBy: actor.id,
      })
      .onConflictDoNothing()
      .returning();
    if (!row) {
      throw new ProblemError(409, 'duplicate', 'Khách đã có thông tin phần mềm, hãy sửa dòng cũ.');
    }
    await this.audit.record(
      {
        actor,
        action: 'pmkt_thong_tin.tao',
        entity: 'ops.pmkt_thong_tin',
        entityId: row.id,
        after: row,
        ctx,
      },
      tx,
    );
    return this.view(tx, actor, khach_hang_id);
  }

  async update(
    actor: UserActor,
    id: string,
    version: number,
    input: PatchInput,
    ctx: RequestContext,
  ) {
    return this.db.transaction(async (tx) => {
      const [cur] = await tx
        .select()
        .from(pmktThongTin)
        .where(and(eq(pmktThongTin.id, id), isNull(pmktThongTin.deletedAt)))
        .for('update');
      if (!cur || !(await this.khachDich(tx, actor, cur.khachHangId))) {
        throw notFound('Không tìm thấy thông tin phần mềm hoặc bạn không có quyền.');
      }
      if (cur.version !== version) throw versionConflict();
      if (input.phan_mem === null) throw invalid('Chọn phần mềm kế toán.');
      const patch = await this.giaTri(tx, input, cur);
      const now = new Date();
      const [row] = await tx
        .update(pmktThongTin)
        .set({
          ...patch,
          capNhatLuc: now,
          version: cur.version + 1,
          updatedAt: now,
          updatedBy: actor.id,
        })
        .where(eq(pmktThongTin.id, id))
        .returning();
      await this.audit.record(
        {
          actor,
          action: 'pmkt_thong_tin.sua',
          entity: 'ops.pmkt_thong_tin',
          entityId: id,
          before: cur,
          after: row,
          ctx,
        },
        tx,
      );
      return this.view(tx, actor, cur.khachHangId);
    });
  }
}
