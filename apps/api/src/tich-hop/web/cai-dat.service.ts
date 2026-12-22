/** Cài đặt → Website (`CAIDAT`, `Web.js:web_cfg_`, `web_cfgSave_`). Khóa ở env, không bao giờ trả ra. */
import { Inject, Injectable } from '@nestjs/common';
import { and, eq, isNull, sql } from 'drizzle-orm';
import type { Redis } from 'ioredis';
import { z } from 'zod';
import { AuditService, type RequestContext } from '../../audit/audit.service.js';
import type { UserActor } from '../../auth/actor.js';
import { layNhanVien } from '../../common/chung.js';
import { caiDatChu } from '../../common/du-lieu.js';
import { ENV, type Env } from '../../config/env.js';
import { ghiCaiDat } from '../../cong-no/cau-hinh-cn.js';
import { DB, type Db } from '../../db/client.js';
import { users, webLead } from '../../db/schema/index.js';
import { REDIS } from '../../infra/infra.module.js';
import { DUONG_DAN_WORDPRESS } from './ky.js';
import { CAI_DAT_BAT, CAI_DAT_NGUOI_NHAN, nguoiNhanWeb, webBat } from './nguoi-nhan.js';
import { KHOA_LAN_CUOI } from './web.service.js';

export const WebsiteConfigBody = z.strictObject({
  bat: z.boolean().optional(),
  nguoi_nhan_id: z.uuid().nullable().optional(),
});

@Injectable()
export class WebsiteCaiDatService {
  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(ENV) private readonly env: Env,
    @Inject(REDIS) private readonly redis: Redis,
    private readonly audit: AuditService,
  ) {}

  private async daChon(): Promise<string | null> {
    const ma = await caiDatChu(this.db, CAI_DAT_NGUOI_NHAN);
    if (!ma) return null;
    const [u] = await this.db
      .select({ id: users.id })
      .from(users)
      .where(and(eq(users.code, ma), isNull(users.deletedAt)));
    return u?.id ?? null;
  }

  async trangThai() {
    const [dem] = await this.db
      .select({
        tong: sql<number>`count(*)::int`,
        ba_muoi: sql<number>`(count(*) filter (where ${webLead.luc} >= now() - interval '30 days'))::int`,
      })
      .from(webLead)
      .where(isNull(webLead.deletedAt));
    return {
      co_khoa: !!this.env.WEB_KET_NOI_KHOA,
      co_khoa_cu: !!this.env.WEB_KET_NOI_KHOA_CU,
      bat: await webBat(this.db),
      url: `${this.env.WEB_BASE_URL.replace(/\/+$/, '')}${DUONG_DAN_WORDPRESS}`,
      nguoi_nhan_id: await this.daChon(),
      nguoi_nhan_thuc_te: await nguoiNhanWeb(this.db),
      lan_cuoi: await this.redis.get(KHOA_LAN_CUOI).catch(() => null),
      so_lead_30_ngay: dem!.ba_muoi,
      so_lead: dem!.tong,
    };
  }

  async sua(actor: UserActor, input: z.infer<typeof WebsiteConfigBody>, ctx: RequestContext) {
    await this.db.transaction(async (tx) => {
      const truoc: Record<string, string> = {};
      const sau: Record<string, string> = {};
      const ghi = async (ten: string, gt: string) => {
        truoc[ten] = await ghiCaiDat(tx, ten, gt, actor.id);
        sau[ten] = gt;
      };
      if (input.bat !== undefined) await ghi(CAI_DAT_BAT, input.bat ? 'Có' : 'Không');
      if (input.nguoi_nhan_id !== undefined) {
        let ma = '';
        if (input.nguoi_nhan_id) {
          await layNhanVien(tx, input.nguoi_nhan_id, 'Người nhận khách');
          const [u] = await tx
            .select({ code: users.code })
            .from(users)
            .where(eq(users.id, input.nguoi_nhan_id));
          ma = u!.code;
        }
        await ghi(CAI_DAT_NGUOI_NHAN, ma);
      }
      await this.audit.record(
        {
          actor,
          action: 'cai_dat.website',
          entity: 'sys.cai_dat',
          before: truoc,
          after: sau,
          ctx,
        },
        tx,
      );
    });
    return this.trangThai();
  }
}
