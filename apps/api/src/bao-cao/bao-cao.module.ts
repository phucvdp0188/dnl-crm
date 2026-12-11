import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { DuyetViecService } from '../bang-viec/duyet-viec.service.js';
import { IdempotencyService } from '../common/idempotency.service.js';
import { ProjectsService } from '../ops/projects.service.js';
import { TasksService } from '../ops/tasks.service.js';
import { ReportsController } from './bao-cao.controller.js';
import { BaoCaoService } from './bao-cao.service.js';
import { PublicBaoCaoService, PublicReportsController } from './public-bao-cao.js';

/**
 * Báo cáo thuế và trang công khai khách duyệt (S7-M2 lát e, ADR-008 mục 3.4, ADR-009 mục 5). Đồng bộ việc gắn
 * phiếu qua `TasksService` (cùng `DuyetViecService` như `OpsModule`, `BangViecModule`).
 */
@Module({
  imports: [AuthModule],
  controllers: [ReportsController, PublicReportsController],
  exports: [BaoCaoService],
  providers: [
    BaoCaoService,
    PublicBaoCaoService,
    TasksService,
    ProjectsService,
    DuyetViecService,
    IdempotencyService,
  ],
})
export class BaoCaoModule {}
