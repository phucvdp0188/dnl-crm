import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { IdempotencyService } from '../common/idempotency.service.js';
import { ComplianceCalendarService } from './compliance-calendar.service.js';
import { DocumentChecklistsService } from './document-checklists.service.js';
import { DocumentReceiptsService } from './document-receipts.service.js';
import { TaskTemplatesService } from './task-templates.service.js';
import {
  ComplianceCalendarController,
  DocumentChecklistsController,
  DocumentReceiptsController,
  RecurringTasksController,
  TaskTemplatesController,
} from './viec-dinh-ky.controller.js';

/** Mẫu việc, lịch nghĩa vụ, sinh việc định kỳ, chứng từ theo kỳ (S7-M2 lát c, ADR-008). */
@Module({
  imports: [AuthModule],
  exports: [DocumentChecklistsService],
  controllers: [
    TaskTemplatesController,
    ComplianceCalendarController,
    RecurringTasksController,
    DocumentChecklistsController,
    DocumentReceiptsController,
  ],
  providers: [
    TaskTemplatesService,
    ComplianceCalendarService,
    DocumentChecklistsService,
    DocumentReceiptsService,
    IdempotencyService,
  ],
})
export class ViecDinhKyModule {}
