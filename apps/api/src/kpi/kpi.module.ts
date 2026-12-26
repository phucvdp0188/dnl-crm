import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { IdempotencyService } from '../common/idempotency.service.js';
import { OpsModule } from '../ops/ops.module.js';
import { BangLuongService } from './bang-luong.service.js';
import { CauHinhLuongService } from './cau-hinh.service.js';
import { CheDoLuongService } from './che-do.service.js';
import { HieuSuatService } from './hieu-suat.service.js';
import { HoSoKpiService } from './ho-so.service.js';
import { KpiKeToanService } from './ke-toan.service.js';
import {
  AccountingKpiController,
  PaySettingsController,
  PaySheetsController,
  PayProfilesController,
  PerformanceController,
  ProjectKpiController,
} from './kpi.controller.js';

/** Hiệu suất, KPI, lương và thù lao (menu 19, 20, 21, K26). */
@Module({
  imports: [AuthModule, OpsModule],
  controllers: [
    PerformanceController,
    PaySheetsController,
    PayProfilesController,
    PaySettingsController,
    ProjectKpiController,
    AccountingKpiController,
  ],
  providers: [
    BangLuongService,
    CauHinhLuongService,
    CheDoLuongService,
    HieuSuatService,
    HoSoKpiService,
    KpiKeToanService,
    IdempotencyService,
  ],
})
export class KpiModule {}
