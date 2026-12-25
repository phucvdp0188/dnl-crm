/**
 * Công tắc các bước "Tự động" của `jobs:daily` (`/v1/settings/jobs`, `CAIDAT`, S87). Mỗi công tắc là một dòng
 * `sys.cai_dat` mà job đọc bằng `caiDatBat`; thiếu dòng là tắt. Nhắc nợ, rủi ro nợ, email theo công việc và Zalo có API
 * riêng.
 */
import { Inject, Injectable } from '@nestjs/common';
import { z } from 'zod';
import { AuditService, type RequestContext } from '../audit/audit.service.js';
import type { UserActor } from '../auth/actor.js';
import { khoaGhi } from '../common/chung.js';
import { caiDatBat, chiNhanVien } from '../common/du-lieu.js';
import { ghiCaiDat } from '../cong-no/cau-hinh-cn.js';
import { DB, type Db, type DbOrTx } from '../db/client.js';

/** Tên trường của API → tên cài đặt. */
const KHOA = {
  lap_phi: 'LapPhiTuDong',
  sinh_viec: 'SinhViecTuDong',
  nhac_bao_cao: 'NhacBaoCaoTuDong',
  nhac_gia_han: 'NhacGiaHanTuDong',
  nhac_hddt: 'NhacHddtTuDong',
  nhac_bao_cao_nv: 'NhacBaoCaoNvTuDong',
} as const;

type Truong = keyof typeof KHOA;
const TRUONG = Object.keys(KHOA) as Truong[];

export const JobSwitchesBody = z.strictObject({
  lap_phi: z.boolean().optional(),
  sinh_viec: z.boolean().optional(),
  nhac_bao_cao: z.boolean().optional(),
  nhac_gia_han: z.boolean().optional(),
  nhac_hddt: z.boolean().optional(),
  nhac_bao_cao_nv: z.boolean().optional(),
});

@Injectable()
export class CongTacJobService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly audit: AuditService,
  ) {}

  private async doc(tx: DbOrTx): Promise<Record<Truong, boolean>> {
    const kq = {} as Record<Truong, boolean>;
    for (const t of TRUONG) kq[t] = await caiDatBat(tx, KHOA[t]);
    return kq;
  }

  async get(actor: UserActor) {
    chiNhanVien(actor);
    return this.doc(this.db);
  }

  /** Chỉ ghi công tắc đổi trạng thái, nên gửi lại không thêm dòng nhật ký. */
  async save(actor: UserActor, input: z.infer<typeof JobSwitchesBody>, ctx: RequestContext) {
    chiNhanVien(actor);
    return this.db.transaction(async (tx) => {
      await khoaGhi(tx, 'cai_dat.cong_tac_job');
      const cu = await this.doc(tx);
      const truoc: Partial<Record<Truong, boolean>> = {};
      const sau: Partial<Record<Truong, boolean>> = {};
      for (const t of TRUONG) {
        const moi = input[t];
        if (moi === undefined || moi === cu[t]) continue;
        await ghiCaiDat(tx, KHOA[t], String(moi), actor.id);
        truoc[t] = cu[t];
        sau[t] = moi;
      }
      if (Object.keys(sau).length) {
        await this.audit.record(
          {
            actor,
            action: 'cai_dat.cong_tac_job',
            entity: 'sys.cai_dat',
            entityId: null,
            before: truoc,
            after: sau,
            ctx,
          },
          tx,
        );
      }
      return this.doc(tx);
    });
  }
}
