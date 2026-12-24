import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { IdempotencyService } from '../common/idempotency.service.js';
import { LaiLoService } from './lai-lo.service.js';
import { CashEntriesController, ProfitLossController } from './thu-chi.controller.js';
import { ThuChiService } from './thu-chi.service.js';

/** Sổ thu chi và lãi lỗ (menu 30, 31, K20). */
@Module({
  imports: [AuthModule],
  controllers: [CashEntriesController, ProfitLossController],
  providers: [ThuChiService, LaiLoService, IdempotencyService],
  exports: [ThuChiService],
})
export class ThuChiModule {}
