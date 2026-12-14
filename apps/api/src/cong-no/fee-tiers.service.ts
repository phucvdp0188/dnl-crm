/**
 * Cấu hình bậc thang (`CH_BacThang`, `Billing.js:priceTier_`). Lưu theo **nhóm khung**
 * (mã dịch vụ + khách riêng + lĩnh vực) vì lỗ hổng, chồng lấn chỉ kiểm được trên cả nhóm.
 * Kiểm khi lưu theo Q2 (lỗ hổng, chồng lấn…) và Q5 (không cho cấu hình bậc thang cho dịch vụ thu
 * theo năm); dữ liệu cũ không qua kiểm này vẫn tính như hệ cũ.
 */
import {
  danh_muc_dich_vu,
  ENUM_NGHIEP_VU,
  kiem_cau_hinh_bac_thang,
  type DongBacThang,
  type LoiCauHinhBac,
} from '@dnl/domain';
import { Inject, Injectable } from '@nestjs/common';
import { and, eq, isNull, sql } from 'drizzle-orm';
import { z } from 'zod';
import { AuditService, type RequestContext } from '../audit/audit.service.js';
import type { UserActor } from '../auth/actor.js';
import { invalid, khoaGhi } from '../common/chung.js';
import { nextCode } from '../common/code-sequence.js';
import { ProblemError } from '../common/problem.js';
import { DB, type Db, type DbOrTx } from '../db/client.js';
import { bacThang, dichVu, khachHang } from '../db/schema/index.js';
import { raBacThang, raGiaDichVu } from './boi-canh.js';

const E = ENUM_NGHIEP_VU;
const tien = z.number().int().min(0).max(999_999_999_999_999);

export const MaDvParam = z.string().trim().min(1).max(50);

const BacBody = z.strictObject({
  tu_so_hd: z.number().int().min(0).max(1_000_000),
  /** null = "trở lên". */
  den_so_hd: z.number().int().min(0).max(1_000_000).nullable(),
  chi_khi_khong_hd: z.boolean().optional(),
  muc_phi: tien,
  moi_them_hd: z.number().int().min(1).max(1_000_000).nullable().optional(),
  phi_them: tien.nullable().optional(),
});

export const FeeTierPutBody = z.strictObject({
  khach_hang_id: z.uuid().nullable().optional(),
  linh_vuc: z
    .enum(E.LINH_VUC.ma as [string, ...string[]])
    .nullable()
    .optional(),
  /** Rỗng = xóa nhóm khung. */
  bac: z.array(BacBody).max(50),
});

export const FeeTierQuery = z.object({ ma_dv: z.string().trim().max(50).optional() });

type Row = typeof bacThang.$inferSelect;

function raApi(r: Row) {
  return {
    id: r.id,
    code: r.code,
    ma_dv: r.maDv,
    khach_hang_id: r.khachHangId,
    linh_vuc: r.linhVuc,
    tu_so_hd: r.tuSoHd,
    den_so_hd: r.denSoHd,
    chi_khi_khong_hd: r.chiKhiKhongHd,
    muc_phi: Number(r.mucPhi),
    moi_them_hd: r.moiThemHd,
    phi_them: r.phiThem === null ? null : Number(r.phiThem),
    thu_tu: r.thuTu,
  };
}

const fmt = (n: number) => n.toLocaleString('vi-VN');

/** Câu tiếng Việt cho mã lỗi cấu hình (domain trả mã, API dựng câu). */
export function cauLoiBacThang(l: LoiCauHinhBac): string {
  switch (l.ma) {
    case 'chu_ky_khong_tinh_duoc':
      return 'Bậc thang chỉ dùng cho dịch vụ thu theo tháng, quý hoặc 1 lần (Q5).';
    case 'chong_lan':
      return `Bậc từ ${fmt(l.tu_so_hd)} hóa đơn chồng lên bậc trước.`;
    case 'lo_hong':
      return `Có khoảng trống trước bậc từ ${fmt(l.tu_so_hd)} hóa đơn.`;
    case 'khong_phu_tu_0':
      return 'Bậc đầu tiên phải bắt đầu từ 0 hóa đơn (hoặc 1 nếu có bậc "không có hóa đơn").';
    case 'den_nho_hon_tu':
      return `Bậc từ ${fmt(l.tu_so_hd)}: "đến" nhỏ hơn "từ".`;
    case 'phi_them_thieu_buoc':
      return `Bậc từ ${fmt(l.tu_so_hd)}: phí thêm và số hóa đơn mỗi bước phải nhập cùng nhau.`;
    case 'nhieu_bac_tro_len':
      return 'Chỉ được một bậc "trở lên" (để trống "đến").';
  }
}

@Injectable()
export class FeeTiersService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly audit: AuditService,
  ) {}

  async list(q: z.infer<typeof FeeTierQuery>) {
    const rows = await this.db
      .select()
      .from(bacThang)
      .where(and(isNull(bacThang.deletedAt), q.ma_dv ? eq(bacThang.maDv, q.ma_dv) : undefined))
      .orderBy(
        bacThang.maDv,
        sql`${bacThang.khachHangId} nulls first`,
        sql`${bacThang.linhVuc} nulls first`,
        bacThang.tuSoHd,
        sql`length(${bacThang.code})`,
        bacThang.code,
      );
    return { rows: rows.map(raApi) };
  }

  /** Thay cả nhóm khung `(ma_dv, khach_hang_id, linh_vuc)` trong một transaction. */
  put(actor: UserActor, maDv: string, input: z.infer<typeof FeeTierPutBody>, ctx: RequestContext) {
    return this.db.transaction((tx) => this.thayNhom(tx, actor, maDv, input, ctx));
  }

  private async thayNhom(
    tx: DbOrTx,
    actor: UserActor,
    maDv: string,
    input: z.infer<typeof FeeTierPutBody>,
    ctx: RequestContext,
  ) {
    await khoaGhi(tx, `bac_thang.${maDv}`);
    const khId = input.khach_hang_id ?? null;
    const linhVuc = input.linh_vuc ?? null;
    if (khId && linhVuc) throw invalid('Khung riêng khách không kèm lĩnh vực.');
    const gia = await tx
      .select()
      .from(dichVu)
      .where(and(eq(dichVu.maDv, maDv), isNull(dichVu.deletedAt)));
    const danhMuc = danh_muc_dich_vu(gia.map(raGiaDichVu), maDv);
    if (!danhMuc) throw invalid(`Không có dịch vụ ${maDv} trong danh mục.`);
    if (khId) {
      const [kh] = await tx
        .select({ id: khachHang.id })
        .from(khachHang)
        .where(and(eq(khachHang.id, khId), isNull(khachHang.deletedAt)));
      if (!kh) throw invalid('Khách hàng không tồn tại.');
    }

    const moi: DongBacThang[] = input.bac.map((b) => ({
      ma_dv: maDv,
      khach_hang_id: khId,
      linh_vuc: linhVuc,
      tu_so_hd: b.tu_so_hd,
      den_so_hd: b.den_so_hd,
      chi_khi_khong_hd: b.chi_khi_khong_hd ?? false,
      muc_phi: b.muc_phi,
      moi_them_hd: b.moi_them_hd ?? null,
      phi_them: b.phi_them ?? null,
    }));
    if (moi.length) {
      const loi = kiem_cau_hinh_bac_thang(moi, danhMuc.chu_ky_thu);
      if (loi.length) {
        throw new ProblemError(422, 'cau_hinh_bac_thang_loi', loi.map(cauLoiBacThang).join(' '));
      }
    }

    const nhom = and(
      eq(bacThang.maDv, maDv),
      isNull(bacThang.deletedAt),
      khId ? eq(bacThang.khachHangId, khId) : isNull(bacThang.khachHangId),
      linhVuc ? eq(bacThang.linhVuc, linhVuc) : isNull(bacThang.linhVuc),
    );
    const cu = await tx.select().from(bacThang).where(nhom).for('update');
    if (cu.length) {
      await tx
        .update(bacThang)
        .set({
          deletedAt: new Date(),
          version: sql`${bacThang.version} + 1`,
          updatedAt: new Date(),
          updatedBy: actor.id,
        })
        .where(nhom);
    }
    const rows: Row[] = [];
    for (const b of moi) {
      const [r] = await tx
        .insert(bacThang)
        .values({
          code: await nextCode(tx, 'sales.bac_thang'),
          maDv,
          khachHangId: khId,
          linhVuc,
          tuSoHd: b.tu_so_hd,
          denSoHd: b.den_so_hd,
          chiKhiKhongHd: b.chi_khi_khong_hd ?? false,
          mucPhi: String(b.muc_phi),
          moiThemHd: b.moi_them_hd ?? null,
          phiThem: b.phi_them === null || b.phi_them === undefined ? null : String(b.phi_them),
          createdBy: actor.id,
          updatedBy: actor.id,
        })
        .returning();
      rows.push(r!);
    }
    await this.audit.record(
      {
        actor,
        action: 'bac_thang.luu',
        entity: 'sales.bac_thang',
        before: cu.map(raBacThang),
        after: rows.map(raBacThang),
        ctx,
      },
      tx,
    );
    return { ma_dv: maDv, khach_hang_id: khId, linh_vuc: linhVuc, rows: rows.map(raApi) };
  }
}
