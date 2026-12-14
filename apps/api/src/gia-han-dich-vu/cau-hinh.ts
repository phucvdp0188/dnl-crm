/**
 * Cài đặt nhắc gia hạn (S26) trong `sys.cai_dat`: `GH_MocNhac` (giữ tên, định dạng hệ cũ) và `GH_NguongTaoViec`.
 * Giá trị trống hoặc sai đọc thành mặc định (`doc_cau_hinh_gia_han`). Đọc, ghi qua API cần `CAIDAT`.
 */
import { doc_cau_hinh_gia_han, type CauHinhGiaHan } from '@dnl/domain';
import { Inject, Injectable } from '@nestjs/common';
import { z } from 'zod';
import { AuditService, type RequestContext } from '../audit/audit.service.js';
import type { UserActor } from '../auth/actor.js';
import { caiDatChu, chiNhanVien } from '../common/du-lieu.js';
import { ghiCaiDat } from '../cong-no/cau-hinh-cn.js';
import { DB, type Db, type DbOrTx } from '../db/client.js';

export const CAI_DAT_MOC_NHAC = 'GH_MocNhac';
export const CAI_DAT_NGUONG_TAO_VIEC = 'GH_NguongTaoViec';

export const RenewalSettingsBody = z.strictObject({
  moc_nhac: z.array(z.number().int().min(0).max(365)).min(1).max(10),
  nguong_tao_viec: z.number().int().min(1).max(365),
});

export const docCauHinhGiaHan = async (tx: DbOrTx): Promise<CauHinhGiaHan> =>
  doc_cau_hinh_gia_han(
    await caiDatChu(tx, CAI_DAT_MOC_NHAC),
    await caiDatChu(tx, CAI_DAT_NGUONG_TAO_VIEC),
  );

const view = (c: CauHinhGiaHan) => ({
  moc_nhac: [...c.moc_nhac],
  nguong_tao_viec: c.nguong_tao_viec,
});

@Injectable()
export class CauHinhGiaHanService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly audit: AuditService,
  ) {}

  async doc(actor: UserActor) {
    chiNhanVien(actor);
    return view(await docCauHinhGiaHan(this.db));
  }

  async luu(actor: UserActor, input: z.infer<typeof RenewalSettingsBody>, ctx: RequestContext) {
    chiNhanVien(actor);
    const moc = [...new Set(input.moc_nhac)].sort((a, b) => b - a);
    return this.db.transaction(async (tx) => {
      const truoc = view(await docCauHinhGiaHan(tx));
      await ghiCaiDat(tx, CAI_DAT_MOC_NHAC, moc.join(','), actor.id);
      await ghiCaiDat(tx, CAI_DAT_NGUONG_TAO_VIEC, String(input.nguong_tao_viec), actor.id);
      const sau = view(await docCauHinhGiaHan(tx));
      await this.audit.record(
        {
          actor,
          action: 'cai_dat.gia_han',
          entity: 'sys.cai_dat',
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
