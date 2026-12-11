import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { CrmModule } from '../crm/crm.module.js';
import { IdempotencyService } from '../common/idempotency.service.js';
import { AcceptService } from './accept.service.js';
import { CatalogController } from './catalog.js';
import { ContractsController } from './contracts.controller.js';
import { ContractsService } from './contracts.service.js';
import { OrdersController } from './orders.controller.js';
import { OrdersService } from './orders.service.js';
import { PublicQuotesController, PublicQuotesService } from './public-quotes.js';
import { QuotesController } from './quotes.controller.js';
import { QuotesService } from './quotes.service.js';

/** Danh mục, báo giá, link công khai, chấp nhận, đơn hàng, thu tiền, hợp đồng (P3, S4b). */
@Module({
  imports: [AuthModule, CrmModule],
  exports: [ContractsService],
  controllers: [
    CatalogController,
    QuotesController,
    PublicQuotesController,
    ContractsController,
    OrdersController,
  ],
  providers: [
    QuotesService,
    PublicQuotesService,
    ContractsService,
    OrdersService,
    AcceptService,
    IdempotencyService,
  ],
})
export class SalesModule {}
