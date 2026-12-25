import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { IdempotencyService } from '../common/idempotency.service.js';
import { OpsModule } from '../ops/ops.module.js';
import { UsersModule } from '../users/users.module.js';
import { BanGiaoKhService } from './ban-giao-kh.service.js';
import { BanGiaoNvService } from './ban-giao-nv.service.js';
import {
  CustomerHandoversController,
  HandoverConfigController,
  StaffHandoversController,
  StaffReportsController,
} from './ban-giao.controller.js';
import { BaoCaoNvService } from './bao-cao-nv.service.js';
import { MauBanGiaoService } from './mau-ban-giao.service.js';

/** Báo cáo công việc (menu 25) và bàn giao (menu 26), K23. */
@Module({
  imports: [AuthModule, OpsModule, UsersModule],
  controllers: [
    StaffReportsController,
    StaffHandoversController,
    CustomerHandoversController,
    HandoverConfigController,
  ],
  exports: [BanGiaoNvService, BanGiaoKhService],
  providers: [
    BaoCaoNvService,
    BanGiaoNvService,
    BanGiaoKhService,
    MauBanGiaoService,
    IdempotencyService,
  ],
})
export class BanGiaoModule {}
