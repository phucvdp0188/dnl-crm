/**
 * Cài đặt → Email (`CAIDAT`, ADR-010 mục 3). Chế độ, máy chủ và hạn mức ngày là biến môi trường (chỉ đọc);
 * chỉ `EmailDuTru` sửa được. **Không trả** `SMTP_USER`, `SMTP_PASS` hay biến xác nhận gửi thật.
 */
import { Inject, Injectable } from '@nestjs/common';
import { and, eq, inArray, sql } from 'drizzle-orm';
import type { Redis } from 'ioredis';
import { z } from 'zod';
import { AuditService, type RequestContext } from '../../audit/audit.service.js';
import type { UserActor } from '../../auth/actor.js';
import { ProblemError } from '../../common/problem.js';
import { ENV, type Env } from '../../config/env.js';
import { ghiCaiDat } from '../../cong-no/cau-hinh-cn.js';
import { DB, type Db } from '../../db/client.js';
import { tinDi } from '../../db/schema/index.js';
import { REDIS } from '../../infra/infra.module.js';
import { conLaiDeXep, daDungHomNay, emailDuTru } from '../hang-doi/han-muc.js';
import { la_dia_chi } from './dia-chi.js';
import { taoCongGui } from './smtp-email-sender.js';
import { guiThuNgay } from './thu-thu.js';

export const EmailConfigBody = z.strictObject({ du_tru: z.number().int().min(0).max(10_000) });

export const EmailTestBody = z.strictObject({
  den: z.string().trim().max(254).refine(la_dia_chi, 'Chỉ một địa chỉ email hợp lệ.'),
});

/** Số thư thử tối đa mỗi người trong 10 phút. */
const THU_TOI_DA = 5;
const THU_CUA_SO_GIAY = 600;

@Injectable()
export class EmailCaiDatService {
  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(ENV) private readonly env: Env,
    @Inject(REDIS) private readonly redis: Redis,
    private readonly audit: AuditService,
  ) {}

  async trangThai() {
    const e = this.env;
    const luc = new Date();
    const dem = await this.db
      .select({ trangThai: tinDi.trangThai, so: sql<number>`count(*)::int` })
      .from(tinDi)
      .where(and(eq(tinDi.kenh, 'email'), inArray(tinDi.trangThai, ['cho', 'loi', 'khong_ro'])))
      .groupBy(tinDi.trangThai);
    const so = (t: string) => dem.find((d) => d.trangThai === t)?.so ?? 0;
    return {
      che_do: e.EMAIL_CHE_DO,
      may_chu: e.SMTP_HOST ? `${e.SMTP_HOST}:${e.SMTP_PORT}` : null,
      tu_dia_chi: e.EMAIL_FROM ?? null,
      ten_gui: e.EMAIL_FROM_NAME ?? null,
      reply_to: e.EMAIL_REPLY_TO ?? null,
      cho_phep: e.EMAIL_CHO_PHEP,
      chuyen_huong: e.EMAIL_CHUYEN_HUONG ?? null,
      gioi_han_ngay: e.EMAIL_GIOI_HAN_NGAY,
      du_tru: await emailDuTru(this.db),
      da_dung_hom_nay: await daDungHomNay(this.db, luc),
      con_lai: (await conLaiDeXep(this.db, e.EMAIL_GIOI_HAN_NGAY, luc))!,
      tin: { cho: so('cho'), loi: so('loi'), khong_ro: so('khong_ro') },
    };
  }

  async sua(actor: UserActor, input: z.infer<typeof EmailConfigBody>, ctx: RequestContext) {
    await this.db.transaction(async (tx) => {
      const truoc = await emailDuTru(tx);
      await ghiCaiDat(tx, 'EmailDuTru', String(input.du_tru), actor.id);
      await this.audit.record(
        {
          actor,
          action: 'cai_dat.email',
          entity: 'sys.cai_dat',
          before: { du_tru: truoc },
          after: { du_tru: input.du_tru },
          ctx,
        },
        tx,
      );
    });
    return this.trangThai();
  }

  async thu(actor: UserActor, den: string, ctx: RequestContext) {
    const cong = taoCongGui(this.env);
    if (!cong) throw new ProblemError(409, 'email_chua_bat', 'Kênh email đang tắt.');
    // Redis lỗi thì ném lỗi, không gửi.
    const k = `email:thu:${actor.id}`;
    const n = await this.redis.incr(k);
    if (n === 1) await this.redis.expire(k, THU_CUA_SO_GIAY);
    if (n > THU_TOI_DA) {
      throw new ProblemError(429, 'rate_limited', 'Gửi quá nhiều thư thử, thử lại sau.', {
        'retry-after': String(THU_CUA_SO_GIAY),
      });
    }
    const r = await guiThuNgay(this.db, this.env, cong, den, actor.id);
    const { ok, loi, chuyen_huong, gia, tin_id } = r;
    const kq = { ok, loi, chuyen_huong, gia, tin_id };
    // Không chép địa chỉ vào nhật ký: người nhận xem ở `sys.tin_di` qua `tin_id`.
    await this.audit.record(
      {
        actor,
        action: 'email.thu',
        entity: 'sys.tin_di',
        ...(kq.tin_id ? { entityId: kq.tin_id } : {}),
        after: { ok: kq.ok, loi: kq.loi },
        ctx,
      },
      this.db,
    );
    return kq;
  }
}
