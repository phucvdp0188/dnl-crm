import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { CrmModule } from '../crm/crm.module.js';
import { IdempotencyService } from '../common/idempotency.service.js';
import { AcceptService } from './accept.service.js';
import { BanHangController } from './ban-hang.controller.js';
import { BanHangService } from './ban-hang.service.js';
import { CatalogController } from './catalog.js';
import { ContractsController } from './contracts.controller.js';
import { ContractsService } from './contracts.service.js';
import { MauVanBanController } from './mau-van-ban.controller.js';
import { MauVanBanService } from './mau-van-ban.service.js';
import { OrdersController } from './orders.controller.js';
import { OrdersService } from './orders.service.js';
import { PublicQuotesController, PublicQuotesService } from './public-quotes.js';
import { QuotesController } from './quotes.controller.js';
import { QuotesService } from './quotes.service.js';
import { VanBanController } from './van-ban.controller.js';
import { VanBanService } from './van-ban.service.js';
import { XuatController } from './xuat.controller.js';
import { XuatService } from './xuat.service.js';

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
    BanHangController,
    MauVanBanController,
    VanBanController,
    XuatController,
  ],
  providers: [
    QuotesService,
    PublicQuotesService,
    ContractsService,
    OrdersService,
    AcceptService,
    IdempotencyService,
    BanHangService,
    MauVanBanService,
    VanBanService,
    XuatService,
  ],
})
export class SalesModule {}
