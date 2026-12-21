import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { IdempotencyService } from '../common/idempotency.service.js';
import { CoQuanService } from './co-quan.service.js';
import { GoiHddtService } from './goi-hddt.service.js';
import {
  CustomerAgenciesController,
  EinvoicePackagesController,
  InsuranceDebtsController,
  TaxDebtsController,
} from './ho-so.controller.js';
import { NoBaoHiemService, NoThueService } from './no.service.js';

/** Hồ sơ & dữ liệu (menu 22, K08): nợ thuế, nợ bảo hiểm, gói HĐĐT, cơ quan quản lý. */
@Module({
  imports: [AuthModule],
  controllers: [
    TaxDebtsController,
    InsuranceDebtsController,
    EinvoicePackagesController,
    CustomerAgenciesController,
  ],
  providers: [NoThueService, NoBaoHiemService, GoiHddtService, CoQuanService, IdempotencyService],
  exports: [GoiHddtService],
})
export class HoSoModule {}
