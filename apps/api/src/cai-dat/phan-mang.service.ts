/**
 * Phân mảng Kế toán / Pháp lý (`CH_MangNghiepVu`, S53): `CAIDAT` đọc và ghi. Cấu hình sống:
 * `MangCauHinhService` nạp vào `@dnl/domain` `dat_cau_hinh_mang` lúc khởi động và sau mỗi lần ghi.
 * Bảng trống thì dùng mặc định `MANG_MAC_DINH`; lần ghi đầu tiên chép mặc định vào bảng để các loại khác giữ nguyên.
 */
import {
  ENUM_NGHIEP_VU,
  LOAI_DU_LIEU_MANG,
  MANG_MAC_DINH,
  dat_cau_hinh_mang,
  type LoaiLuuMang,
  type MangRieng,
} from '@dnl/domain';
import { Inject, Injectable, type OnModuleInit } from '@nestjs/common';
import { asc, eq, isNull } from 'drizzle-orm';
import { z } from 'zod';
import { AuditService, type RequestContext } from '../audit/audit.service.js';
import type { UserActor } from '../auth/actor.js';
import { khoaGhi } from '../common/chung.js';
import { chiNhanVien } from '../common/du-lieu.js';
import { ProblemError } from '../common/problem.js';
import { versionConflict } from '../common/version.js';
import { DB, type Db, type DbOrTx } from '../db/client.js';
import { mangNghiepVu } from '../db/schema/index.js';
import { maChuaDung } from './ma.js';

const MANG: readonly MangRieng[] = ['ke_toan', 'phap_ly'];
const gt = z.array(z.string().trim().min(1).max(200)).max(100);
export const MangBody = z.strictObject({
  ke_toan: gt,
  phap_ly: gt,
  ghi_chu: z.string().trim().max(1000).nullable().optional(),
});

/** Loại có danh sách mã cố định thì chỉ nhận mã đó. */
const MA_HOP_LE: Partial<Record<LoaiLuuMang, readonly string[]>> = {
  NhomDV: ENUM_NGHIEP_VU.NHOM_DV.ma,
  LoaiHD: ENUM_NGHIEP_VU.LOAI_HD.ma,
};

export const LoaiMang = z.enum(LOAI_DU_LIEU_MANG);

/** Nạp cấu hình từ bảng vào bộ nhớ tiến trình. Dùng cả cho API và job. */
export async function napCauHinhMang(db: DbOrTx): Promise<void> {
  const rows = await db
    .select({ mang: mangNghiepVu.mang, loai: mangNghiepVu.loaiDuLieu, giaTri: mangNghiepVu.giaTri })
    .from(mangNghiepVu)
    .where(isNull(mangNghiepVu.deletedAt));
  dat_cau_hinh_mang(rows.map((r) => ({ mang: r.mang, loai_du_lieu: r.loai, gia_tri: r.giaTri })));
}

/** Mặc định cho loại dữ liệu chưa có trong `MANG_MAC_DINH` (ba loại chỉ lưu). */
const mac_dinh = (loai: LoaiLuuMang, mang: MangRieng): readonly string[] =>
  (MANG_MAC_DINH as Record<string, Record<MangRieng, readonly string[]>>)[loai]?.[mang] ?? [];

@Injectable()
export class MangCauHinhService implements OnModuleInit {
  constructor(@Inject(DB) private readonly db: Db) {}

  async onModuleInit(): Promise<void> {
    try {
      await napCauHinhMang(this.db);
    } catch {
      // Chưa migrate (ví dụ test không có DB): dùng mặc định.
    }
  }
}

@Injectable()
export class PhanMangService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly audit: AuditService,
  ) {}

  private async doc(tx: DbOrTx) {
    return tx
      .select()
      .from(mangNghiepVu)
      .where(isNull(mangNghiepVu.deletedAt))
      .orderBy(asc(mangNghiepVu.code));
  }

  private static ra(loai: LoaiLuuMang, rows: Awaited<ReturnType<PhanMangService['doc']>>) {
    const tuy = rows.length > 0;
    const cua = (m: MangRieng) => rows.find((r) => r.loaiDuLieu === loai && r.mang === m);
    return {
      loai,
      ke_toan: tuy ? (cua('ke_toan')?.giaTri ?? []) : [...mac_dinh(loai, 'ke_toan')],
      phap_ly: tuy ? (cua('phap_ly')?.giaTri ?? []) : [...mac_dinh(loai, 'phap_ly')],
      ghi_chu: cua('ke_toan')?.ghiChu ?? cua('phap_ly')?.ghiChu ?? null,
      version: Math.max(1, cua('ke_toan')?.version ?? 0, cua('phap_ly')?.version ?? 0),
      /** Mã hiện chưa đọc loại này (chỉ lưu, như hệ cũ nhưng chưa dùng ở hệ mới). */
      dang_ap_dung: ['DanhMucCV', 'NhomDV', 'LoaiHD', 'LoaiDA'].includes(loai),
    };
  }

  async list(actor: UserActor) {
    chiNhanVien(actor);
    const rows = await this.doc(this.db);
    return {
      nguon: rows.length > 0 ? ('tuy_chinh' as const) : ('mac_dinh' as const),
      rows: LOAI_DU_LIEU_MANG.map((l) => PhanMangService.ra(l, rows)),
    };
  }

  async save(
    actor: UserActor,
    loai: LoaiLuuMang,
    version: number,
    body: z.infer<typeof MangBody>,
    ctx: RequestContext,
  ) {
    const hopLe = MA_HOP_LE[loai];
    if (hopLe) {
      const la = [...body.ke_toan, ...body.phap_ly].find((v) => !hopLe.includes(v));
      if (la) {
        throw new ProblemError(
          400,
          'gia_tri_khong_hop_le',
          `Giá trị "${la}" không thuộc loại ${loai}.`,
        );
      }
    }
    const out = await this.db.transaction(async (tx) => {
      await khoaGhi(tx, 'cai_dat.phan_mang');
      let rows = await this.doc(tx);
      const truoc = PhanMangService.ra(loai, rows);
      if (truoc.version !== version) throw versionConflict();
      if (rows.length === 0) {
        // Lần ghi đầu: chép mặc định để các loại khác không thành "dùng chung".
        for (const l of LOAI_DU_LIEU_MANG) {
          for (const m of MANG) {
            await tx.insert(mangNghiepVu).values({
              code: await maChuaDung(tx, 'sys.mang_nghiep_vu'),
              mang: m,
              loaiDuLieu: l,
              giaTri: [...mac_dinh(l, m)],
              createdBy: actor.id,
              updatedBy: actor.id,
            });
          }
        }
        rows = await this.doc(tx);
      }
      for (const m of MANG) {
        const dong = rows.find((r) => r.loaiDuLieu === loai && r.mang === m);
        const giaTri = [...new Set(body[m])];
        const set = {
          giaTri,
          ...(body.ghi_chu !== undefined ? { ghiChu: body.ghi_chu } : {}),
          updatedAt: new Date(),
          updatedBy: actor.id,
        };
        if (dong) {
          await tx
            .update(mangNghiepVu)
            .set({ ...set, version: dong.version + 1 })
            .where(eq(mangNghiepVu.id, dong.id));
        } else {
          await tx.insert(mangNghiepVu).values({
            code: await maChuaDung(tx, 'sys.mang_nghiep_vu'),
            mang: m,
            loaiDuLieu: loai,
            ...set,
            createdBy: actor.id,
          });
        }
      }
      const sau = PhanMangService.ra(loai, await this.doc(tx));
      await this.audit.record(
        {
          actor,
          action: 'cai_dat.phan_mang',
          entity: 'sys.mang_nghiep_vu',
          entityId: loai,
          before: truoc,
          after: sau,
          ctx,
        },
        tx,
      );
      return sau;
    });
    await napCauHinhMang(this.db);
    return out;
  }
}
