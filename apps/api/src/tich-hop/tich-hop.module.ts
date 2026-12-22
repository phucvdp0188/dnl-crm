import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { IdempotencyService } from '../common/idempotency.service.js';
import { ENV, type Env } from '../config/env.js';
import { DB, type Db } from '../db/client.js';
import { REDIS } from '../infra/infra.module.js';
import type { Redis } from 'ioredis';
import { EmailController } from './email/email.controller.js';
import { EmailCaiDatService } from './email/email.service.js';
import { TraLoiService } from './gui-khach/tra-loi.service.js';
import { OutboxController } from './hang-doi/tin-di.controller.js';
import { TinDiService } from './hang-doi/tin-di.service.js';
import { TinDiWorker } from './hang-doi/tin-di.worker.js';
import { ZaloLienKetService } from './zalo/lien-ket.service.js';
import { ZALO_CTX, taoZaloCtx } from './zalo/zalo-ctx.js';
import {
  ZaloAdminController,
  ZaloLienKetController,
  ZaloPublicController,
} from './zalo/zalo.controller.js';
import { ZaloWorker } from './zalo/zalo.worker.js';

/** Tích hợp (ADR-010). Lát b: hàng đợi tin đi; lát d: Zalo lõi (bí mật, token, webhook, trao đổi); lát e: gửi khách. */
@Module({
  imports: [AuthModule],
  controllers: [
    OutboxController,
    EmailController,
    ZaloPublicController,
    ZaloAdminController,
    ZaloLienKetController,
  ],
  providers: [
    TinDiService,
    EmailCaiDatService,
    TinDiWorker,
    IdempotencyService,
    ZaloLienKetService,
    TraLoiService,
    ZaloWorker,
    {
      provide: ZALO_CTX,
      useFactory: (env: Env, db: Db, redis: Redis) => taoZaloCtx(env, db, redis),
      inject: [ENV, DB, REDIS],
    },
  ],
  exports: [ZALO_CTX],
})
export class TichHopModule {}
