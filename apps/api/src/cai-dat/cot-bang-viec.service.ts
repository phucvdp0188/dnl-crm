/**
 * Nhóm điểm và cột của Bảng việc (`bv_cfgSave_`, quyền `CAIDAT`). Mỗi bản lưu có hiệu lực từ tháng `tu_ky`
 * (ADR-008 mục 3.6) và chỉ nhận từ tháng hiện tại, nên điểm tháng đã qua không đổi.
 * `version` là số tăng dần trên cả bảng; chưa có bản nào thì cấu hình mặc định mang phiên bản 1.
 */
import { LoiNghiepVu, ngay_viet_nam, sua_cau_hinh, type MauChoBang } from '@dnl/domain';
import { Inject, Injectable } from '@nestjs/common';
import { desc, eq, max } from 'drizzle-orm';
import { z } from 'zod';
import { AuditService, type RequestContext } from '../audit/audit.service.js';
import type { UserActor } from '../auth/actor.js';
import { cauHinhCuaKy, mauChoBang } from '../bang-viec/du-lieu-thang.js';
import { khoaGhi, tenNguoiDung } from '../common/chung.js';
import { chiNhanVien } from '../common/du-lieu.js';
import { versionConflict } from '../common/version.js';
import { DB, type Db, type DbOrTx } from '../db/client.js';
import { cauHinhBangViec } from '../db/schema/index.js';

export const KY = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);
export const BoardConfigQuery = z.object({ ky: KY.optional() });

const phanTram = z.number().int().min(0).max(100);
export const BoardConfigBody = z.strictObject({
  w_cl: phanTram,
  nhom: z
    .array(
      z.strictObject({
        id: z.string().regex(/^\w{1,20}$/),
        ten: z.string().trim().min(1).max(60),
        w: phanTram,
        bat: z.boolean(),
      }),
    )
    .min(1)
    .max(30),
  cot: z
    .array(
      z.strictObject({
        id: z.string().min(1).max(40),
        // Tên tự sinh từ mẫu việc có thể dài hơn 60 ký tự của ô nhập hệ cũ.
        ten: z.string().trim().min(1).max(150),
        nhom: z.string().max(20),
        bat: z.boolean(),
        kpi: z.boolean(),
        duyet: z.boolean(),
        mau: z.array(z.string().min(1).max(20)).max(100),
      }),
    )
    .min(1)
    .max(100),
});

@Injectable()
export class CotBangViecService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly audit: AuditService,
  ) {}

  private async hieuLuc(tx: DbOrTx, ky: string, mau: readonly MauChoBang[]) {
    const { cfg, tu_ky } = await cauHinhCuaKy(tx, ky, mau);
    const [dong] = tu_ky
      ? await tx
          .select({ id: cauHinhBangViec.id, version: cauHinhBangViec.version })
          .from(cauHinhBangViec)
          .where(eq(cauHinhBangViec.tuKy, tu_ky))
      : [];
    return { cfg, tu_ky, id: dong?.id ?? null, version: dong?.version ?? 1 };
  }

  private async view(tx: DbOrTx, ky: string) {
    const mau = await mauChoBang(tx);
    const { cfg, tu_ky, version } = await this.hieuLuc(tx, ky, mau);
    const ban = await tx.select().from(cauHinhBangViec).orderBy(desc(cauHinhBangViec.tuKy));
    const ten = await tenNguoiDung(
      tx,
      ban.map((b) => b.nguoiTao),
    );
    return {
      ky,
      /** Bản đang áp dụng cho `ky`; null = cấu hình mặc định, chưa ai lưu. */
      tu_ky,
      version,
      /** Tháng sớm nhất được lưu. */
      sua_tu_ky: ngay_viet_nam().slice(0, 7),
      w_cl: cfg.so.w_cl,
      nhom: cfg.nhom,
      cot: cfg.cot,
      mau: mau.map((m) => ({ ma: m.ma, ten_viec: m.ten_viec, kich_hoat: m.kich_hoat })),
      cac_ban: ban.map((b) => ({
        tu_ky: b.tuKy,
        tao_luc: b.taoLuc.toISOString(),
        ten_nguoi_tao: ten(b.nguoiTao),
      })),
    };
  }

  async get(actor: UserActor, query: z.infer<typeof BoardConfigQuery>) {
    chiNhanVien(actor);
    return this.view(this.db, query.ky ?? ngay_viet_nam().slice(0, 7));
  }

  async save(
    actor: UserActor,
    tuKy: string,
    version: number,
    input: z.infer<typeof BoardConfigBody>,
    ctx: RequestContext,
  ) {
    chiNhanVien(actor);
    if (tuKy < ngay_viet_nam().slice(0, 7)) {
      throw new LoiNghiepVu(
        'ky_da_qua',
        'Chỉ đổi cấu hình từ tháng hiện tại trở đi để điểm tháng đã qua không đổi.',
      );
    }
    return this.db.transaction(async (tx) => {
      await khoaGhi(tx, 'cau_hinh_bang_viec');
      const mau = await mauChoBang(tx);
      const cu = await this.hieuLuc(tx, tuKy, mau);
      if (cu.version !== version) throw versionConflict();
      const moi = sua_cau_hinh(cu.cfg, input, new Set(mau.map((m) => m.ma)));
      const [{ lon } = { lon: null }] = await tx
        .select({ lon: max(cauHinhBangViec.version) })
        .from(cauHinhBangViec);
      const dong = {
        nhom: moi.nhom,
        cot: moi.cot,
        buoc: moi.buoc,
        duyetMuc: moi.duyet_muc,
        so: { ...moi.so, pmkt_mau: moi.pmkt_mau, pmkt_tu: moi.pmkt_tu },
        version: Math.max(lon ?? 1, 1) + 1,
        // Có người lưu thì ETL không ghi đè dòng này nữa (`nap_cau_hinh_bang_viec`).
        nguoiTao: actor.id,
        taoLuc: new Date(),
        ghiChu: null,
      };
      const [row] = await tx
        .insert(cauHinhBangViec)
        .values({ tuKy, ...dong })
        .onConflictDoUpdate({ target: cauHinhBangViec.tuKy, set: dong })
        .returning({ id: cauHinhBangViec.id });
      const tom = (c: typeof moi, tu_ky: string | null) => ({
        tu_ky,
        w_cl: c.so.w_cl,
        nhom: c.nhom,
        cot: c.cot,
      });
      await this.audit.record(
        {
          actor,
          action: 'cau_hinh_bang_viec.luu',
          entity: 'sys.cau_hinh_bang_viec',
          entityId: row!.id,
          before: tom(cu.cfg, cu.tu_ky),
          after: tom(moi, tuKy),
          ctx,
        },
        tx,
      );
      return this.view(tx, tuKy);
    });
  }
}
