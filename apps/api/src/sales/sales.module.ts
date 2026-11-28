import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { IdempotencyService } from '../common/idempotency.service.js';
import { CatalogController } from './catalog.js';
import { ContractsController } from './contracts.controller.js';
import { ContractsService } from './contracts.service.js';
import { PublicQuotesController, PublicQuotesService } from './public-quotes.js';
import { QuotesController } from './quotes.controller.js';
import { QuotesService } from './quotes.service.js';

/** Danh mục, báo giá, link công khai, hợp đồng (P3, S4b). */
@Module({
  imports: [AuthModule],
  controllers: [CatalogController, QuotesController, PublicQuotesController, ContractsController],
  providers: [QuotesService, PublicQuotesService, ContractsService, IdempotencyService],
})
export class SalesModule {}
