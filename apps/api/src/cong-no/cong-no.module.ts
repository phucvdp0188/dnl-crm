import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { CrmModule } from '../crm/crm.module.js';
import { IdempotencyService } from '../common/idempotency.service.js';
import {
  FeeTiersController,
  MonthlyInvoiceActionsController,
  MonthlyInvoicesController,
  ReceivablesController,
  ReceivableWritesController,
} from './cong-no.controller.js';
import { CongNoGhiService } from './cong-no-ghi.service.js';
import { DoiChieuService } from './doi-chieu.service.js';
import { FeeTiersService } from './fee-tiers.service.js';
import { GiaHanService } from './gia-han.service.js';
import { MonthlyInvoicesService } from './monthly-invoices.service.js';
import { NhacNoService } from './nhac-no.service.js';
import { PublicDoiChieuController, PublicDoiChieuService } from './public-doi-chieu.js';
import { ReceivablesService } from './receivables.service.js';
import { RuiRoService } from './rui-ro.service.js';
import {
  DoiChieuController,
  GiaHanController,
  NhacNoController,
  RuiRoController,
} from './van-hanh.controller.js';

/** Phí định kỳ, công nợ, đối chiếu, nhắc nợ, gia hạn, rủi ro (S7-CN lát c, e; ADR-007). */
@Module({
  imports: [AuthModule, CrmModule],
  controllers: [
    ReceivablesController,
    ReceivableWritesController,
    MonthlyInvoiceActionsController,
    MonthlyInvoicesController,
    FeeTiersController,
    DoiChieuController,
    NhacNoController,
    GiaHanController,
    RuiRoController,
    PublicDoiChieuController,
  ],
  providers: [
    ReceivablesService,
    CongNoGhiService,
    MonthlyInvoicesService,
    FeeTiersService,
    DoiChieuService,
    NhacNoService,
    GiaHanService,
    RuiRoService,
    PublicDoiChieuService,
    IdempotencyService,
  ],
})
export class CongNoModule {}
