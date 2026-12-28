import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { DuyetViecService } from '../bang-viec/duyet-viec.service.js';
import { IdempotencyService } from '../common/idempotency.service.js';
import { NotificationsController } from '../notifications/notifications.js';
import { PushTokensController } from '../notifications/push-tokens.js';
import { PushSenderService } from '../notifications/push-sender.service.js';
import { CommentsService } from './comments.service.js';
import {
  CommentsController,
  ProjectsController,
  TasksController,
  TaskTransferController,
} from './ops.controllers.js';
import {
  TaskEmailSettingsController,
  TaskEmailsBulkController,
  TaskEmailsController,
} from './task-emails.controller.js';
import { TaskEmailsService } from './task-emails.service.js';
import { ProjectsService } from './projects.service.js';
import { TasksService } from './tasks.service.js';

/** Dự án, công việc, thông báo (P3, S4b). */
@Module({
  imports: [AuthModule],
  controllers: [
    ProjectsController,
    TasksController,
    TaskTransferController,
    TaskEmailsController,
    TaskEmailsBulkController,
    TaskEmailSettingsController,
    CommentsController,
    NotificationsController,
    PushTokensController,
  ],
  exports: [ProjectsService, TasksService, TaskEmailsService],
  providers: [
    ProjectsService,
    TasksService,
    TaskEmailsService,
    CommentsService,
    DuyetViecService,
    IdempotencyService,
    PushSenderService,
  ],
})
export class OpsModule {}
