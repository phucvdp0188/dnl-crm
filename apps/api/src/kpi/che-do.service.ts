/**
 * Chế độ lương (`NV_CheDo`), phụ cấp riêng (`Kpi.js:l3p_pcSave_`), chấm công tháng (`l3p_cong_`,
 * `l3p_congSave_`). Chỉ người chốt lương, trong cây cấp dưới, không sửa của chính mình (Admin: tất cả).
 */
import { Inject, Injectable } from '@nestjs/common';
import {
  cau_hinh_3p,
  che_do_ap_dung,
  du_an_3p,
  duoc_xem_phieu,
  ENUM_NGHIEP_VU,
  ho_so_kpi,
  ngay_viet_nam,
  nguoi_huong_3p,
} from '@dnl/domain';
import { and, eq, isNull } from 'drizzle-orm';
import { z } from 'zod';
import { AuditService, type RequestContext } from '../audit/audit.service.js';
import type { UserActor } from '../auth/actor.js';
import { invalid, maEnum, ngay, notFound, text } from '../common/chung.js';
import { nextCode } from '../common/code-sequence.js';
import { ProblemError } from '../common/problem.js';
import { versionConflict } from '../common/version.js';
import { DB, type Db, type DbOrTx } from '../db/client.js';
import { bangLuong, cheDoLuong, congThang } from '../db/schema/index.js';
import { ScopeService } from '../scope/scope.service.js';
import { BangLuongService, KY } from './bang-luong.service.js';
import {
  duocQuanLyLuong,
  khoaNguoi,
  khongCoQuyen,
  kiemQuanLyLuong,
  nguoiDuocXem,
  nguoiGoi,
  theoTen,
  tomTatNguoi,
} from './chung.js';
import { napLuong, soHoacNull, type DuLieuLuong } from './du-lieu.js';

const tienLuong = z.number().int().min(0).max(999_999_999_999);
const phanTram = z.number().min(0).max(100).multipleOf(0.01);
const truong = {
  tu_thang: KY.nullable().optional(),
  cap_bac: text(100).nullable().optional(),
  luong_cb: tienLuong.nullable().optional(),
  luong_hq: tienLuong.nullable().optional(),
  dinh_muc: z.number().int().min(0).max(1000).nullable().optional(),
  bhxh_pt: phanTram.nullable().optional(),
  tru_khac: tienLuong.nullable().optional(),
  quy_tet_pt: phanTram.nullable().optional(),
  phan_tram_nhom: phanTram.nullable().optional(),
  ngay_vao_lam: ngay.nullable().optional(),
  ghi_chu: text(500).nullable().optional(),
  che_do_luong: maEnum(ENUM_NGHIEP_VU.CHE_DO_LUONG.ma as [string, ...string[]])
    .nullable()
    .optional(),
  bac_p2: text(60).nullable().optional(),
  thu_viec_den: ngay.nullable().optional(),
  dong_bhxh: z.boolean().nullable().optional(),
  so_npt: z.number().int().min(0).max(20).nullable().optional(),
  cach_thue: maEnum(ENUM_NGHIEP_VU.CACH_THUE.ma as [string, ...string[]])
    .nullable()
    .optional(),
};
export const ProfileBody = z.strictObject({ nhan_vien_id: z.uuid(), ...truong });
export const ProfilePatch = z.strictObject(truong);
export const ProfileQuery = z.object({ nhan_vien_id: z.uuid().optional() });
export const AllowanceBody = z.strictObject({
  nhan_vien_id: z.uuid(),
  ky: KY,
  /** Mã phụ cấp → mức riêng; `null` hoặc bằng mức chung = theo mức chung. */
  muc: z.record(z.string().min(1).max(60), tienLuong.nullable()),
});
const soCong = z.number().min(0).max(99).multipleOf(0.01);
export const AttendanceBody = z.strictObject({
  ky: KY,
  dong: z
    .array(
      z.strictObject({
        nhan_vien_id: z.uuid(),
        ngay_cong: soCong.max(31).nullable().default(null),
        di_tre: soCong.nullable().default(null),
        so_loi: soCong.nullable().default(null),
        ghi_chu: z.string().trim().max(300).nullable().default(null),
      }),
    )
    .min(1)
    .max(200),
});

type CheDo = typeof cheDoLuong.$inferSelect;
const chu = (v: number | null | undefined) =>
  v === undefined ? undefined : v === null ? null : String(v);

const cot = (i: z.infer<typeof ProfilePatch>) => ({
  tuThang: i.tu_thang,
  capBac: i.cap_bac,
  luongCb: chu(i.luong_cb),
  luongHq: chu(i.luong_hq),
  dinhMuc: i.dinh_muc,
  bhxhPt: chu(i.bhxh_pt),
  truKhac: chu(i.tru_khac),
  quyTetPt: chu(i.quy_tet_pt),
  phanTramNhom: chu(i.phan_tram_nhom),
  ngayVaoLam: i.ngay_vao_lam,
  ghiChu: i.ghi_chu,
  cheDoLuong: i.che_do_luong,
  bacP2: i.bac_p2,
  thuViecDen: i.thu_viec_den,
  dongBhxh: i.dong_bhxh,
  soNpt: i.so_npt,
  cachThue: i.cach_thue,
});

const raCheDo = (r: CheDo) => ({
  id: r.id,
  code: r.code,
  nhan_vien_id: r.nhanVienId,
  tu_thang: r.tuThang,
  cap_bac: r.capBac,
  luong_cb: soHoacNull(r.luongCb),
  luong_hq: soHoacNull(r.luongHq),
  dinh_muc: r.dinhMuc,
  bhxh_pt: soHoacNull(r.bhxhPt),
  tru_khac: soHoacNull(r.truKhac),
  quy_tet_pt: soHoacNull(r.quyTetPt),
  phan_tram_nhom: soHoacNull(r.phanTramNhom),
  ngay_vao_lam: r.ngayVaoLam,
  ghi_chu: r.ghiChu,
  che_do_luong: r.cheDoLuong,
  bac_p2: r.bacP2,
  thu_viec_den: r.thuViecDen,
  dong_bhxh: r.dongBhxh,
  so_npt: r.soNpt,
  cach_thue: r.cachThue,
  phu_cap_rieng: r.phuCapRieng,
  version: r.version,
});

@Injectable()
export class CheDoLuongService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly scope: ScopeService,
    private readonly audit: AuditService,
    private readonly bang: BangLuongService,
  ) {}

  private async nap(tx: DbOrTx, actor: UserActor) {
    const data = await napLuong(tx, ngay_viet_nam());
    const u = await nguoiGoi(this.scope, tx, actor, data.nguoi);
    if (!u.la_admin && !u.kpi_chot) throw khongCoQuyen('Bạn không có quyền xem chế độ lương.');
    return { data, u };
  }

  async list(actor: UserActor, q: z.infer<typeof ProfileQuery>) {
    const { data, u } = await this.nap(this.db, actor);
    if (q.nhan_vien_id) nguoiDuocXem(u, data.nguoi, q.nhan_vien_id);
    const rows = await this.db
      .select()
      .from(cheDoLuong)
      .where(
        and(
          isNull(cheDoLuong.deletedAt),
          q.nhan_vien_id ? eq(cheDoLuong.nhanVienId, q.nhan_vien_id) : undefined,
        ),
      )
      .orderBy(cheDoLuong.code);
    return {
      data: rows.flatMap((r) => {
        const nv = r.nhanVienId ? data.nguoi.theoUuid.get(r.nhanVienId) : undefined;
        if (!nv || !duoc_xem_phieu(u, nv.id)) return [];
        return { ...raCheDo(r), nhan_vien: tomTatNguoi(nv), duoc_sua: duocQuanLyLuong(u, nv.id) };
      }),
    };
  }

  private async nhatKy(
    tx: DbOrTx,
    actor: UserActor,
    viec: string,
    id: string,
    before: unknown,
    after: unknown,
    ctx: RequestContext,
  ) {
    await this.audit.record(
      {
        actor,
        action: `che_do_luong.${viec}`,
        entity: 'hr.che_do_luong',
        entityId: id,
        before,
        after,
        ctx,
      },
      tx,
    );
  }

  async create(
    tx: DbOrTx,
    actor: UserActor,
    input: z.infer<typeof ProfileBody>,
    ctx: RequestContext,
  ) {
    const { data, u } = await this.nap(tx, actor);
    const nv = kiemQuanLyLuong(u, data.nguoi, input.nhan_vien_id);
    const [row] = await tx
      .insert(cheDoLuong)
      .values({
        ...cot(input),
        code: await nextCode(tx, 'hr.che_do_luong'),
        nhanVienId: nv.uuid,
        createdBy: actor.id,
        updatedBy: actor.id,
      })
      .returning();
    await this.nhatKy(tx, actor, 'them', row!.id, null, row, ctx);
    return raCheDo(row!);
  }

  async update(
    actor: UserActor,
    id: string,
    version: number,
    input: z.infer<typeof ProfilePatch> | 'xoa',
    ctx: RequestContext,
  ) {
    return this.db.transaction(async (tx) => {
      const { data, u } = await this.nap(tx, actor);
      const [cu] = await tx
        .select()
        .from(cheDoLuong)
        .where(and(eq(cheDoLuong.id, id), isNull(cheDoLuong.deletedAt)))
        .for('update');
      if (!cu?.nhanVienId) throw notFound('Không tìm thấy chế độ lương.');
      kiemQuanLyLuong(u, data.nguoi, cu.nhanVienId);
      if (cu.version !== version) throw versionConflict();
      const [row] = await tx
        .update(cheDoLuong)
        .set({
          ...(input === 'xoa' ? { deletedAt: new Date() } : cot(input)),
          version: version + 1,
          updatedBy: actor.id,
          updatedAt: new Date(),
        })
        .where(eq(cheDoLuong.id, id))
        .returning();
      await this.nhatKy(tx, actor, input === 'xoa' ? 'xoa' : 'sua', id, cu, row, ctx);
      return raCheDo(row!);
    });
  }

  /** Ghi vào dòng chế độ đang áp dụng ở `ky` (chưa có thì tạo), rồi tính lại bảng đang "Đã chốt". */
  async allowances(
    tx: DbOrTx,
    actor: UserActor,
    input: z.infer<typeof AllowanceBody>,
    ctx: RequestContext,
  ) {
    await khoaNguoi(tx, [input.nhan_vien_id]);
    const { data, u } = await this.nap(tx, actor);
    const nv = kiemQuanLyLuong(u, data.nguoi, input.nhan_vien_id);
    const chung = new Map(
      cau_hinh_3p(data.cau_hinh, input.ky).phu_cap.map((r) => [r.ma, r.so_tien ?? 0]),
    );
    const dong: string[] = [];
    for (const [ma, muc] of Object.entries(input.muc)) {
      if (muc === null) continue;
      if (!chung.has(ma)) throw invalid(`Khoản phụ cấp "${ma}" chưa có trong cài đặt lương 3P.`);
      if (muc !== chung.get(ma)) dong.push(`${ma} = ${muc}`);
    }
    const txt = dong.join('\n');
    const rows = await tx
      .select()
      .from(cheDoLuong)
      .where(and(eq(cheDoLuong.nhanVienId, nv.uuid), isNull(cheDoLuong.deletedAt)));
    const cu = rows
      .filter((r) => !r.tuThang || r.tuThang <= input.ky)
      .sort((a, b) => (b.tuThang ?? '').localeCompare(a.tuThang ?? ''))[0];
    // Một dấu cách: ghi đè được mức riêng của dòng cũ hơn (ô trống thì lấy theo dòng cũ).
    const [row] = cu
      ? await tx
          .update(cheDoLuong)
          .set({
            phuCapRieng: txt || ' ',
            version: cu.version + 1,
            updatedBy: actor.id,
            updatedAt: new Date(),
          })
          .where(eq(cheDoLuong.id, cu.id))
          .returning()
      : await tx
          .insert(cheDoLuong)
          .values({
            code: await nextCode(tx, 'hr.che_do_luong'),
            nhanVienId: nv.uuid,
            tuThang: input.ky,
            phuCapRieng: txt || ' ',
            createdBy: actor.id,
            updatedBy: actor.id,
          })
          .returning();
    await this.nhatKy(tx, actor, 'phu_cap', row!.id, cu ?? null, row, ctx);
    await this.bang.tinhLaiNeuDaChot(tx, actor, [nv.uuid], input.ky, ctx);
    return raCheDo(row!);
  }

  /** `l3p_staffKy_`: người hưởng lương 3P trong kỳ mà người gọi xem được. */
  private nhanSuKy(data: DuLieuLuong, u: Parameters<typeof duoc_xem_phieu>[0], ky: string) {
    const ids = new Set<string>(data.dl.che_do.map((r) => r.nguoi));
    for (const f of ho_so_kpi(data.dl, data.don_gia)) if (f.chu) ids.add(f.chu);
    for (const id of nguoi_huong_3p(data.dl, data.cau_hinh)) ids.add(id);
    return data.nguoi.ds
      .filter(
        (n) =>
          ids.has(n.id) &&
          n.dang_lam &&
          duoc_xem_phieu(u, n.id) &&
          che_do_ap_dung(data.dl, data.cau_hinh, n.id, ky) !== null,
      )
      .sort(theoTen);
  }

  async attendance(actor: UserActor, ky: string, tx: DbOrTx = this.db) {
    const { data, u } = await this.nap(tx, actor);
    const cong = await tx
      .select()
      .from(congThang)
      .where(and(eq(congThang.ky, ky), isNull(congThang.deletedAt)));
    const chot = await tx
      .select({ nv: bangLuong.nhanVienId, trangThai: bangLuong.trangThai })
      .from(bangLuong)
      .where(and(eq(bangLuong.ky, ky), isNull(bangLuong.deletedAt)));
    const duAn = du_an_3p(data.dl, data.cau_hinh).du_an;
    return {
      ky,
      chuan: cau_hinh_3p(data.cau_hinh, ky).so('NGAY_CONG', 26),
      data: this.nhanSuKy(data, u, ky).map((nv) => {
        const r = cong.find((x) => x.nhanVienId === nv.uuid);
        const cl = chot.find((x) => x.nv === nv.uuid);
        const khoa = !!cl && cl.trangThai !== 'da_chot';
        return {
          nhan_vien: tomTatNguoi(nv),
          ngay_cong: soHoacNull(r?.ngayCong),
          di_tre: soHoacNull(r?.diTre),
          so_loi: soHoacNull(r?.soLoi),
          ghi_chu: r?.ghiChu ?? null,
          so_loi_du_an: duAn
            .filter((f) => f.chinh === nv.id && !f.huy && f.mo && f.mo.slice(0, 7) === ky)
            .reduce((a, f) => a + f.so_loi, 0),
          da_chot: !!cl,
          khoa,
          duoc_sua: !khoa && duocQuanLyLuong(u, nv.id),
        };
      }),
    };
  }

  async saveAttendance(
    tx: DbOrTx,
    actor: UserActor,
    input: z.infer<typeof AttendanceBody>,
    ctx: RequestContext,
  ) {
    const ids = input.dong.map((d) => d.nhan_vien_id);
    if (new Set(ids).size !== ids.length) throw invalid('Một nhân viên chỉ một dòng.');
    await khoaNguoi(tx, ids);
    const { data, u } = await this.nap(tx, actor);
    const chuan = cau_hinh_3p(data.cau_hinh, input.ky).so('NGAY_CONG', 26);
    const trongKy = new Set(this.nhanSuKy(data, u, input.ky).map((n) => n.uuid));
    for (const d of input.dong) {
      const nv = kiemQuanLyLuong(u, data.nguoi, d.nhan_vien_id);
      if (!trongKy.has(nv.uuid)) {
        throw invalid(`${nv.ho_ten} không hưởng lương 3P trong tháng ${input.ky}.`);
      }
      if (d.ngay_cong !== null && d.ngay_cong > chuan + 5) {
        throw invalid(`Ngày công của ${nv.ho_ten} vượt quá ${chuan} ngày chuẩn.`);
      }
      const [cl] = await tx
        .select({ trangThai: bangLuong.trangThai })
        .from(bangLuong)
        .where(
          and(
            eq(bangLuong.nhanVienId, nv.uuid),
            eq(bangLuong.ky, input.ky),
            isNull(bangLuong.deletedAt),
          ),
        );
      if (cl && cl.trangThai !== 'da_chot') {
        throw new ProblemError(
          409,
          'da_xac_nhan',
          `Bảng lương ${input.ky} của ${nv.ho_ten} đã được xác nhận / đã chi. Admin mở chốt trước khi sửa chấm công.`,
        );
      }
      const [cu] = await tx
        .select()
        .from(congThang)
        .where(
          and(
            eq(congThang.nhanVienId, nv.uuid),
            eq(congThang.ky, input.ky),
            isNull(congThang.deletedAt),
          ),
        );
      const rec = {
        ngayCong: chu(d.ngay_cong),
        diTre: chu(d.di_tre),
        soLoi: chu(d.so_loi),
        ghiChu: d.ghi_chu,
        nguoiNhap: actor.id,
        ngayNhap: new Date(),
        updatedBy: actor.id,
        updatedAt: new Date(),
      };
      const [row] = cu
        ? await tx
            .update(congThang)
            .set({ ...rec, version: cu.version + 1 })
            .where(eq(congThang.id, cu.id))
            .returning()
        : await tx
            .insert(congThang)
            .values({
              ...rec,
              code: await nextCode(tx, 'hr.cong_thang'),
              nhanVienId: nv.uuid,
              ky: input.ky,
              createdBy: actor.id,
            })
            .returning();
      await this.audit.record(
        {
          actor,
          action: 'cong_thang.ghi',
          entity: 'hr.cong_thang',
          entityId: row!.id,
          before: cu,
          after: row,
          ctx,
        },
        tx,
      );
    }
    await this.bang.tinhLaiNeuDaChot(tx, actor, ids, input.ky, ctx);
    return this.attendance(actor, input.ky, tx);
  }
}
