/**
 * Mẫu danh mục bàn giao hồ sơ (`CH_MauBanGiao`) và hai cài đặt của menu 25, 26: loại báo cáo công việc
 * bắt buộc (`BCNV_BatBuoc`), điều khoản mặc định của biên bản (`BB_KH_CamKet`).
 */
import {
  CAM_KET_BAN_GIAO_MAC_DINH,
  ma_enum,
  MAU_BAN_GIAO_MAC_DINH,
  nhan_enum,
  type LoaiKyNv,
  type MauBanGiao,
} from '@dnl/domain';
import { Inject, Injectable } from '@nestjs/common';
import { and, asc, eq, isNull } from 'drizzle-orm';
import { z } from 'zod';
import { AuditService, type RequestContext } from '../audit/audit.service.js';
import type { UserActor } from '../auth/actor.js';
import { khoaGhi } from '../common/chung.js';
import { nextCode } from '../common/code-sequence.js';
import { caiDatChu, chiNhanVien } from '../common/du-lieu.js';
import { ProblemError } from '../common/problem.js';
import { ghiCaiDat } from '../cong-no/cau-hinh-cn.js';
import { DB, type Db, type DbOrTx } from '../db/client.js';
import { mauBanGiao } from '../db/schema/index.js';

const HINH_THUC = [
  'ban_goc',
  'ban_sao',
  'file_dien_tu',
  'ban_goc_file_dien_tu',
  'thiet_bi',
] as const;
const NGUON = [
  'bao_cao_da_nop',
  'chung_tu_da_nhan',
  'chu_ky_so',
  'tai_khoan_dang_nhap',
  'hop_dong',
  'giay_phep_kd',
  'goi_hoa_don_dien_tu',
] as const;
const LOAI = ['tuan', 'thang', 'quy', 'nam'] as const;

const dong = z.strictObject({
  id: z.uuid().optional(),
  thu_tu: z.number().int().min(0).max(100_000),
  nhom: z.string().trim().min(1).max(200),
  ten_ho_so: z.string().trim().min(1).max(400),
  don_vi: z.string().trim().max(100).default(''),
  hinh_thuc: z.enum(HINH_THUC),
  nguon: z.enum(NGUON).nullable().default(null),
  kich_hoat: z.boolean().default(true),
});
export const HandoverTemplatesBody = z.strictObject({ rows: z.array(dong).max(200) });

export const HandoverSettingsBody = z.strictObject({
  bao_cao_bat_buoc: z.array(z.enum(LOAI)).optional(),
  cam_ket: z.string().trim().max(8000).nullable().optional(),
});

/** Mặc định như `Setup.js`: nhắc báo cáo tuần và tháng. */
const BAT_BUOC_MAC_DINH = 'Tuần,Tháng';

/** Loại báo cáo công việc bắt buộc (`BCNV_BatBuoc`, ghi bằng nhãn như hệ cũ). */
export async function docBatBuoc(tx: DbOrTx): Promise<LoaiKyNv[]> {
  const gt = await caiDatChu(tx, 'BCNV_BatBuoc', BAT_BUOC_MAC_DINH);
  return gt
    .split(',')
    .map((s) => ma_enum('LOAI_KY_NV', s))
    .filter((x): x is LoaiKyNv => !!x);
}

@Injectable()
export class MauBanGiaoService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly audit: AuditService,
  ) {}

  private doc(tx: DbOrTx) {
    return tx
      .select()
      .from(mauBanGiao)
      .where(isNull(mauBanGiao.deletedAt))
      .orderBy(asc(mauBanGiao.thuTu), asc(mauBanGiao.code));
  }

  /** Bộ mẫu đang dùng để gợi ý; trống thì domain lấy mẫu mặc định. */
  async dangDung(tx: DbOrTx): Promise<MauBanGiao[]> {
    return (await this.doc(tx)).map((m) => ({
      thu_tu: m.thuTu,
      nhom: m.nhom,
      ten_ho_so: m.tenHoSo,
      don_vi: m.donVi ?? '',
      hinh_thuc: m.hinhThuc!,
      nguon: m.nguon,
      kich_hoat: m.kichHoat,
    }));
  }

  async camKet(tx: DbOrTx): Promise<string> {
    return caiDatChu(tx, 'BB_KH_CamKet', CAM_KET_BAN_GIAO_MAC_DINH);
  }

  async list(actor: UserActor) {
    chiNhanVien(actor);
    const ds = await this.doc(this.db);
    if (!ds.length) {
      return {
        mac_dinh: true,
        rows: MAU_BAN_GIAO_MAC_DINH.map((m) => ({ id: null, ...m })),
      };
    }
    return {
      mac_dinh: false,
      rows: ds.map((m) => ({
        id: m.id,
        thu_tu: m.thuTu,
        nhom: m.nhom,
        ten_ho_so: m.tenHoSo,
        don_vi: m.donVi ?? '',
        hinh_thuc: m.hinhThuc!,
        nguon: m.nguon,
        kich_hoat: m.kichHoat,
      })),
    };
  }

  /** Lưu cả bộ: dòng có `id` sửa tại chỗ, dòng mới thêm, dòng vắng mặt bị xóa mềm. */
  async replace(
    actor: UserActor,
    input: z.infer<typeof HandoverTemplatesBody>,
    ctx: RequestContext,
  ) {
    chiNhanVien(actor);
    await this.db.transaction(async (tx) => {
      await khoaGhi(tx, 'mau_ban_giao');
      const cu = await this.doc(tx);
      const cuTheoId = new Map(cu.map((m) => [m.id, m]));
      const giu = new Set<string>();
      for (const r of input.rows) {
        const gt = {
          thuTu: r.thu_tu,
          nhom: r.nhom,
          tenHoSo: r.ten_ho_so,
          donVi: r.don_vi || null,
          hinhThuc: r.hinh_thuc,
          nguon: r.nguon,
          kichHoat: r.kich_hoat,
          updatedAt: new Date(),
          updatedBy: actor.id,
        };
        if (r.id) {
          const m = cuTheoId.get(r.id);
          if (!m || giu.has(r.id)) {
            throw new ProblemError(400, 'validation', 'Dòng mẫu không còn, hãy tải lại.');
          }
          giu.add(r.id);
          await tx
            .update(mauBanGiao)
            .set({ ...gt, version: m.version + 1 })
            .where(eq(mauBanGiao.id, r.id));
        } else {
          await tx.insert(mauBanGiao).values({
            ...gt,
            code: await nextCode(tx, 'ops.mau_ban_giao'),
            createdBy: actor.id,
          });
        }
      }
      for (const m of cu.filter((m) => !giu.has(m.id))) {
        await tx
          .update(mauBanGiao)
          .set({ deletedAt: new Date(), version: m.version + 1, updatedBy: actor.id })
          .where(and(eq(mauBanGiao.id, m.id), isNull(mauBanGiao.deletedAt)));
      }
      await this.audit.record(
        {
          actor,
          action: 'mau_ban_giao.luu',
          entity: 'ops.mau_ban_giao',
          entityId: null,
          before: cu.map((m) => ({ code: m.code, ten: m.tenHoSo })),
          after: input.rows.map((r) => ({ ten: r.ten_ho_so })),
          ctx,
        },
        tx,
      );
    });
    return this.list(actor);
  }

  private async docCaiDat(tx: DbOrTx) {
    return {
      bao_cao_bat_buoc: await docBatBuoc(tx),
      cam_ket: await this.camKet(tx),
    };
  }

  async settings(actor: UserActor) {
    chiNhanVien(actor);
    return this.docCaiDat(this.db);
  }

  async saveSettings(
    actor: UserActor,
    input: z.infer<typeof HandoverSettingsBody>,
    ctx: RequestContext,
  ) {
    chiNhanVien(actor);
    return this.db.transaction(async (tx) => {
      await khoaGhi(tx, 'mau_ban_giao');
      const truoc = await this.docCaiDat(tx);
      if (input.bao_cao_bat_buoc) {
        // Không chọn loại nào: ghi một dấu gạch để không rơi về mặc định.
        const nhan = input.bao_cao_bat_buoc.map((m) => nhan_enum('LOAI_KY_NV', m)!);
        await ghiCaiDat(tx, 'BCNV_BatBuoc', nhan.join(',') || '-', actor.id);
      }
      if (input.cam_ket !== undefined) {
        await ghiCaiDat(tx, 'BB_KH_CamKet', input.cam_ket ?? '', actor.id);
      }
      const sau = await this.docCaiDat(tx);
      await this.audit.record(
        {
          actor,
          action: 'cai_dat.ban_giao',
          entity: 'sys.cai_dat',
          entityId: null,
          before: truoc,
          after: sau,
          ctx,
        },
        tx,
      );
      return sau;
    });
  }
}
