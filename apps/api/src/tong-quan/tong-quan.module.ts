import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { IdempotencyService } from '../common/idempotency.service.js';
import { AccountingSoftwareService } from '../pmkt/accounting-software.service.js';
import { DeXuatHoanThanhService } from './de-xuat.service.js';
import { KhoiBoSungService } from './khoi-bo-sung.service.js';
import { TimKiemService } from './tim-kiem.service.js';
import { OverviewController, SearchController } from './tong-quan.controller.js';
import { TongQuanService } from './tong-quan.service.js';

/** Tổng quan và tìm toàn hệ thống (menu 01, K10/S50). */
@Module({
  imports: [AuthModule],
  controllers: [OverviewController, SearchController],
  providers: [
    TongQuanService,
    KhoiBoSungService,
    AccountingSoftwareService,
    DeXuatHoanThanhService,
    TimKiemService,
    IdempotencyService,
  ],
})
export class TongQuanModule {}
