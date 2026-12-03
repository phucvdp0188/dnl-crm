import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { IdempotencyService } from '../common/idempotency.service.js';
import { NotificationsController } from '../notifications/notifications.js';
import { PushTokensController } from '../notifications/push-tokens.js';
import { ProjectsController, TasksController } from './ops.controllers.js';
import { ProjectsService } from './projects.service.js';
import { TasksService } from './tasks.service.js';

/** Dự án, công việc, thông báo (P3, S4b). */
@Module({
  imports: [AuthModule],
  controllers: [ProjectsController, TasksController, NotificationsController, PushTokensController],
  providers: [ProjectsService, TasksService, IdempotencyService],
})
export class OpsModule {}
