import { Body, Controller, Get, Param, Patch, Post, Query, Req, Res } from '@nestjs/common';
import type { FastifyReply, FastifyRequest } from 'fastify';
import type { UserActor } from '../auth/actor.js';
import { requestContext } from '../auth/auth.controller.js';
import { CurrentActor, RequirePermission } from '../auth/decorators.js';
import { IdempotencyService } from '../common/idempotency.service.js';
import { parseId } from '../common/chung.js';
import { parseBody } from '../common/problem.js';
import {
  TaskEmailBulkBody,
  TaskEmailBulkQuery,
  TaskEmailSendBody,
  TaskEmailSettingsBody,
  TaskEmailsService,
} from './task-emails.service.js';

/** Email khách của một công việc (`MailKH.js`, E37): cần `CV_SUA`, việc phải trong phạm vi. */
@Controller('tasks')
export class TaskEmailsController {
  constructor(
    private readonly emails: TaskEmailsService,
    private readonly idempotency: IdempotencyService,
  ) {}

  @Get(':id/customer-email')
  @RequirePermission('CV_SUA')
  get(@CurrentActor() actor: UserActor, @Param('id') id: string) {
    return this.emails.trangThai(actor, parseId(id));
  }

  @Post(':id/customer-email::send')
  @RequirePermission('CV_SUA')
  send(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const taskId = parseId(id);
    const input = parseBody(TaskEmailSendBody, body);
    return this.idempotency.execute({
      actor,
      req,
      reply,
      status: 200,
      run: (tx) => this.emails.gui(tx, actor, taskId, input, requestContext(req)),
    });
  }
}

/** Gửi hàng loạt theo mẫu việc (tối đa 50). */
@Controller()
export class TaskEmailsBulkController {
  constructor(
    private readonly emails: TaskEmailsService,
    private readonly idempotency: IdempotencyService,
  ) {}

  @Get('task-emails')
  @RequirePermission('CV_SUA')
  list(@CurrentActor() actor: UserActor, @Query() query: unknown) {
    return this.emails.danhSach(actor, parseBody(TaskEmailBulkQuery, query));
  }

  @Post('task-emails::bulk-send')
  @RequirePermission('CV_SUA')
  bulkSend(
    @CurrentActor() actor: UserActor,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const input = parseBody(TaskEmailBulkBody, body);
    return this.idempotency.execute({
      actor,
      req,
      reply,
      status: 200,
      run: (tx) => this.emails.guiHangLoat(tx, actor, input, requestContext(req)),
    });
  }
}

/** Cài đặt `EmailCV_*` (`mk_cfg_`, `mk_cfgSave_`). */
@Controller('settings')
export class TaskEmailSettingsController {
  constructor(private readonly emails: TaskEmailsService) {}

  @Get('task-emails')
  @RequirePermission('CAIDAT')
  get(@CurrentActor() actor: UserActor) {
    return this.emails.caiDat(actor);
  }

  @Patch('task-emails')
  @RequirePermission('CAIDAT')
  update(@CurrentActor() actor: UserActor, @Body() body: unknown, @Req() req: FastifyRequest) {
    return this.emails.suaCaiDat(
      actor,
      parseBody(TaskEmailSettingsBody, body),
      requestContext(req),
    );
  }
}
