import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { IdempotencyService } from '../common/idempotency.service.js';
import { DeXuatHoanThanhService } from './de-xuat.service.js';
import { TimKiemService } from './tim-kiem.service.js';
import { OverviewController, SearchController } from './tong-quan.controller.js';
import { TongQuanService } from './tong-quan.service.js';

/** Tổng quan và tìm toàn hệ thống (menu 01, K10/S50). */
@Module({
  imports: [AuthModule],
  controllers: [OverviewController, SearchController],
  providers: [TongQuanService, DeXuatHoanThanhService, TimKiemService, IdempotencyService],
})
export class TongQuanModule {}
