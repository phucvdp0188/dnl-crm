import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { IdempotencyService } from '../common/idempotency.service.js';
import { OpsModule } from '../ops/ops.module.js';
import { C12Service } from './c12.service.js';
import { HoSoNhapController } from './nhap.controller.js';
import { ThongBaoNopService } from './thong-bao-nop.service.js';
import { ToKhaiService } from './to-khai.service.js';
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
  imports: [AuthModule, OpsModule],
  controllers: [
    TaxDebtsController,
    InsuranceDebtsController,
    EinvoicePackagesController,
    CustomerAgenciesController,
    HoSoNhapController,
  ],
  providers: [
    NoThueService,
    NoBaoHiemService,
    GoiHddtService,
    CoQuanService,
    ToKhaiService,
    C12Service,
    ThongBaoNopService,
    IdempotencyService,
  ],
  exports: [GoiHddtService, NoBaoHiemService],
})
export class HoSoModule {}
