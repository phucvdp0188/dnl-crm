/**
 * Cài đặt lương 3P và đơn giá công đoạn (sheet `CH_Luong3P`, `CH_ThuLaoPL`). Bảng trống thì dùng mặc định của
 * domain; lần ghi đầu (hoặc `:init`) chép cả bộ mặc định vào bảng.
 */
import { Inject, Injectable } from '@nestjs/common';
import { CAU_HINH_3P_MAC_DINH, DON_GIA_CONG_DOAN_MAC_DINH, ENUM_NGHIEP_VU } from '@dnl/domain';
import { and, eq, isNull } from 'drizzle-orm';
import { z } from 'zod';
import { AuditService, type RequestContext } from '../audit/audit.service.js';
import type { UserActor } from '../auth/actor.js';
import { khoaGhi, ngay, notFound, text } from '../common/chung.js';
import { nextCode } from '../common/code-sequence.js';
import { chiNhanVien } from '../common/du-lieu.js';
import { versionConflict } from '../common/version.js';
import { DB, type Db, type DbOrTx } from '../db/client.js';
import { cauHinh3p, donGiaCongDoan } from '../db/schema/index.js';
import { dongCauHinh, dongDonGia, napCauHinh3p, napDonGia } from './du-lieu.js';
import { KY } from './bang-luong.service.js';

const soTien = z.number().min(-1_000_000_000_000).max(1_000_000_000_000).multipleOf(0.01);
const phanTram = z.number().min(0).max(100).multipleOf(0.01);

export const PayRuleBody = z.strictObject({
  loai: z.enum(ENUM_NGHIEP_VU.LOAI_L3P.ma as [string, ...string[]]),
  ma: z.string().trim().max(60),
  ten: z.string().trim().max(200).default(''),
  so_tien: soTien.nullable().default(null),
  dieu_kien: z.string().trim().max(1000).default(''),
  tinh_theo_cong: z.boolean().nullable().default(null),
  dong_bhxh: z.boolean().nullable().default(null),
  chiu_thue: z.boolean().nullable().default(null),
  tu_thang: KY.nullable().default(null),
  thu_tu: z.number().int().min(0).max(9999).nullable().default(null),
  kich_hoat: z.boolean().default(true),
  ghi_chu: text(500).nullable().optional(),
});
export const PayRulePatch = z.strictObject({
  loai: PayRuleBody.shape.loai.optional(),
  ma: PayRuleBody.shape.ma.optional(),
  ten: z.string().trim().max(200).optional(),
  so_tien: soTien.nullable().optional(),
  dieu_kien: z.string().trim().max(1000).optional(),
  tinh_theo_cong: z.boolean().nullable().optional(),
  dong_bhxh: z.boolean().nullable().optional(),
  chiu_thue: z.boolean().nullable().optional(),
  tu_thang: KY.nullable().optional(),
  thu_tu: z.number().int().min(0).max(9999).nullable().optional(),
  kich_hoat: z.boolean().optional(),
  ghi_chu: text(500).nullable().optional(),
});

export const StageRateBody = z.strictObject({
  thu_tu: z.number().int().min(0).max(9999).nullable().default(null),
  nhom_hs: z.string().trim().min(1).max(100),
  ky_hieu: z.string().trim().max(500).default(''),
  loai_da: z.string().trim().max(500).default(''),
  cach_tinh: z.enum(ENUM_NGHIEP_VU.CACH_TL.ma as [string, ...string[]]),
  cd1: soTien.nullable().default(null),
  cd2: soTien.nullable().default(null),
  cd3: soTien.nullable().default(null),
  cd4: soTien.nullable().default(null),
  phan_tram_gia_ban: phanTram.nullable().default(null),
  tran_phan_tram: phanTram.nullable().default(null),
  tu_ngay: ngay.nullable().default(null),
  kich_hoat: z.boolean().default(true),
  ghi_chu: text(500).nullable().optional(),
});
export const StageRatePatch = z.strictObject({
  thu_tu: z.number().int().min(0).max(9999).nullable().optional(),
  nhom_hs: z.string().trim().min(1).max(100).optional(),
  ky_hieu: z.string().trim().max(500).optional(),
  loai_da: z.string().trim().max(500).optional(),
  cach_tinh: StageRateBody.shape.cach_tinh.optional(),
  cd1: soTien.nullable().optional(),
  cd2: soTien.nullable().optional(),
  cd3: soTien.nullable().optional(),
  cd4: soTien.nullable().optional(),
  phan_tram_gia_ban: phanTram.nullable().optional(),
  tran_phan_tram: phanTram.nullable().optional(),
  tu_ngay: ngay.nullable().optional(),
  kich_hoat: z.boolean().optional(),
  ghi_chu: text(500).nullable().optional(),
});

const chu = (v: number | null | undefined) =>
  v === undefined ? undefined : v === null ? null : String(v);

type DongLuat = typeof cauHinh3p.$inferSelect;
type DongGia = typeof donGiaCongDoan.$inferSelect;

const raLuat = (r: DongLuat) => ({
  ...dongCauHinh(r),
  id: r.id as string | null,
  ghi_chu: r.ghiChu,
  version: r.version as number | null,
});
const raGia = (r: DongGia) => ({
  ...dongDonGia(r),
  id: r.id as string | null,
  ghi_chu: r.ghiChu,
  version: r.version as number | null,
});

const cotLuat = (i: z.infer<typeof PayRulePatch>) => ({
  loai: i.loai,
  ma: i.ma,
  ten: i.ten,
  soTien: chu(i.so_tien),
  dieuKien: i.dieu_kien,
  tinhTheoCong: i.tinh_theo_cong,
  dongBhxh: i.dong_bhxh,
  chiuThue: i.chiu_thue,
  tuThang: i.tu_thang,
  thuTu: i.thu_tu,
  kichHoat: i.kich_hoat,
  ghiChu: i.ghi_chu,
});
const cotGia = (i: z.infer<typeof StageRatePatch>) => ({
  thuTu: i.thu_tu,
  nhomHs: i.nhom_hs,
  kyHieu: i.ky_hieu,
  loaiDa: i.loai_da,
  cachTinh: i.cach_tinh,
  cd1: chu(i.cd1),
  cd2: chu(i.cd2),
  cd3: chu(i.cd3),
  cd4: chu(i.cd4),
  phanTramGiaBan: chu(i.phan_tram_gia_ban),
  tranPhanTram: chu(i.tran_phan_tram),
  tuNgay: i.tu_ngay,
  kichHoat: i.kich_hoat,
  ghiChu: i.ghi_chu,
});

@Injectable()
export class CauHinhLuongService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly audit: AuditService,
  ) {}

  async listRules(actor: UserActor, tx: DbOrTx = this.db) {
    chiNhanVien(actor);
    const rows = await napCauHinh3p(tx);
    if (rows.length) return { mac_dinh: false, data: rows.map(raLuat) };
    return {
      mac_dinh: true,
      data: CAU_HINH_3P_MAC_DINH.map((r) => ({ ...r, id: null, ghi_chu: null, version: null })),
    };
  }

  async listRates(actor: UserActor, tx: DbOrTx = this.db) {
    chiNhanVien(actor);
    const rows = await napDonGia(tx);
    if (rows.length) return { mac_dinh: false, data: rows.map(raGia) };
    return {
      mac_dinh: true,
      data: DON_GIA_CONG_DOAN_MAC_DINH.map((r) => ({
        ...r,
        id: null,
        ghi_chu: null,
        version: null,
      })),
    };
  }

  private async nhatKy(
    tx: DbOrTx,
    actor: UserActor,
    action: string,
    entity: string,
    entityId: string | null,
    before: unknown,
    after: unknown,
    ctx: RequestContext,
  ) {
    await this.audit.record(
      { actor, action: `cau_hinh_luong.${action}`, entity, entityId, before, after, ctx },
      tx,
    );
  }

  /** Bảng trống thì chép bộ mặc định vào. Chạy lại không đổi gì. */
  async initRules(tx: DbOrTx, actor: UserActor, ctx: RequestContext) {
    await khoaGhi(tx, 'cau_hinh_luong');
    if (!(await napCauHinh3p(tx)).length) {
      for (const r of CAU_HINH_3P_MAC_DINH) {
        await tx.insert(cauHinh3p).values({
          ...cotLuat(r as z.infer<typeof PayRulePatch>),
          loai: r.loai,
          code: await nextCode(tx, 'hr.cau_hinh_3p'),
          createdBy: actor.id,
          updatedBy: actor.id,
        });
      }
      await this.nhatKy(tx, actor, 'mac_dinh', 'hr.cau_hinh_3p', null, null, null, ctx);
    }
    return this.listRules(actor, tx);
  }

  async initRates(tx: DbOrTx, actor: UserActor, ctx: RequestContext) {
    await khoaGhi(tx, 'cau_hinh_luong');
    if (!(await napDonGia(tx)).length) {
      for (const r of DON_GIA_CONG_DOAN_MAC_DINH) {
        await tx.insert(donGiaCongDoan).values({
          ...cotGia(r as z.infer<typeof StageRatePatch>),
          nhomHs: r.nhom_hs,
          cachTinh: r.cach_tinh,
          code: await nextCode(tx, 'hr.don_gia_cong_doan'),
          createdBy: actor.id,
          updatedBy: actor.id,
        });
      }
      await this.nhatKy(tx, actor, 'mac_dinh', 'hr.don_gia_cong_doan', null, null, null, ctx);
    }
    return this.listRates(actor, tx);
  }

  async createRule(
    tx: DbOrTx,
    actor: UserActor,
    input: z.infer<typeof PayRuleBody>,
    ctx: RequestContext,
  ) {
    await this.initRules(tx, actor, ctx);
    const [row] = await tx
      .insert(cauHinh3p)
      .values({
        ...cotLuat(input),
        loai: input.loai,
        code: await nextCode(tx, 'hr.cau_hinh_3p'),
        createdBy: actor.id,
        updatedBy: actor.id,
      })
      .returning();
    await this.nhatKy(tx, actor, 'them', 'hr.cau_hinh_3p', row!.id, null, row, ctx);
    return raLuat(row!);
  }

  async createRate(
    tx: DbOrTx,
    actor: UserActor,
    input: z.infer<typeof StageRateBody>,
    ctx: RequestContext,
  ) {
    await this.initRates(tx, actor, ctx);
    const [row] = await tx
      .insert(donGiaCongDoan)
      .values({
        ...cotGia(input),
        nhomHs: input.nhom_hs,
        cachTinh: input.cach_tinh,
        code: await nextCode(tx, 'hr.don_gia_cong_doan'),
        createdBy: actor.id,
        updatedBy: actor.id,
      })
      .returning();
    await this.nhatKy(tx, actor, 'them', 'hr.don_gia_cong_doan', row!.id, null, row, ctx);
    return raGia(row!);
  }

  async updateRule(
    actor: UserActor,
    id: string,
    version: number,
    input: z.infer<typeof PayRulePatch> | 'xoa',
    ctx: RequestContext,
  ) {
    return this.db.transaction(async (tx) => {
      const [cu] = await tx
        .select()
        .from(cauHinh3p)
        .where(and(eq(cauHinh3p.id, id), isNull(cauHinh3p.deletedAt)))
        .for('update');
      if (!cu) throw notFound('Không tìm thấy dòng cấu hình.');
      if (cu.version !== version) throw versionConflict();
      const [row] = await tx
        .update(cauHinh3p)
        .set({
          ...(input === 'xoa' ? { deletedAt: new Date() } : cotLuat(input)),
          version: version + 1,
          updatedBy: actor.id,
          updatedAt: new Date(),
        })
        .where(eq(cauHinh3p.id, id))
        .returning();
      const viec = input === 'xoa' ? 'xoa' : 'sua';
      await this.nhatKy(tx, actor, viec, 'hr.cau_hinh_3p', id, cu, row, ctx);
      return raLuat(row!);
    });
  }

  async updateRate(
    actor: UserActor,
    id: string,
    version: number,
    input: z.infer<typeof StageRatePatch> | 'xoa',
    ctx: RequestContext,
  ) {
    return this.db.transaction(async (tx) => {
      const [cu] = await tx
        .select()
        .from(donGiaCongDoan)
        .where(and(eq(donGiaCongDoan.id, id), isNull(donGiaCongDoan.deletedAt)))
        .for('update');
      if (!cu) throw notFound('Không tìm thấy dòng đơn giá.');
      if (cu.version !== version) throw versionConflict();
      const [row] = await tx
        .update(donGiaCongDoan)
        .set({
          ...(input === 'xoa' ? { deletedAt: new Date() } : cotGia(input)),
          version: version + 1,
          updatedBy: actor.id,
          updatedAt: new Date(),
        })
        .where(eq(donGiaCongDoan.id, id))
        .returning();
      const viec = input === 'xoa' ? 'xoa' : 'sua';
      await this.nhatKy(tx, actor, viec, 'hr.don_gia_cong_doan', id, cu, row, ctx);
      return raGia(row!);
    });
  }
}
