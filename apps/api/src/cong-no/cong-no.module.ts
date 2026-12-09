import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { CrmModule } from '../crm/crm.module.js';
import { IdempotencyService } from '../common/idempotency.service.js';
import {
  FeeTiersController,
  MonthlyInvoicesController,
  ReceivablesController,
  ReceivableWritesController,
} from './cong-no.controller.js';
import { CongNoGhiService } from './cong-no-ghi.service.js';
import { FeeTiersService } from './fee-tiers.service.js';
import { MonthlyInvoicesService } from './monthly-invoices.service.js';
import { ReceivablesService } from './receivables.service.js';

/** Phí định kỳ và công nợ (S7-CN lát c, ADR-007). */
@Module({
  imports: [AuthModule, CrmModule],
  controllers: [
    ReceivablesController,
    ReceivableWritesController,
    MonthlyInvoicesController,
    FeeTiersController,
  ],
  providers: [
    ReceivablesService,
    CongNoGhiService,
    MonthlyInvoicesService,
    FeeTiersService,
    IdempotencyService,
  ],
})
export class CongNoModule {}
