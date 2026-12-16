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
import { ProjectsService } from './projects.service.js';
import { TasksService } from './tasks.service.js';

/** Dự án, công việc, thông báo (P3, S4b). */
@Module({
  imports: [AuthModule],
  controllers: [
    ProjectsController,
    TasksController,
    TaskTransferController,
    CommentsController,
    NotificationsController,
    PushTokensController,
  ],
  exports: [ProjectsService, TasksService],
  providers: [
    ProjectsService,
    TasksService,
    CommentsService,
    DuyetViecService,
    IdempotencyService,
    PushSenderService,
  ],
})
export class OpsModule {}
