import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { IdempotencyService } from '../common/idempotency.service.js';
import { OutboxController } from './hang-doi/tin-di.controller.js';
import { TinDiService } from './hang-doi/tin-di.service.js';
import { TinDiWorker } from './hang-doi/tin-di.worker.js';

/** Tích hợp (ADR-010). Lát b: hàng đợi tin đi và vòng gửi nền. */
@Module({
  imports: [AuthModule],
  controllers: [OutboxController],
  providers: [TinDiService, TinDiWorker, IdempotencyService],
})
export class TichHopModule {}
