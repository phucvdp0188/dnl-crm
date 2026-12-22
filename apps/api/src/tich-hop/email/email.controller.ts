import { Body, Controller, Get, HttpCode, Patch, Post, Req } from '@nestjs/common';
import type { FastifyRequest } from 'fastify';
import type { UserActor } from '../../auth/actor.js';
import { requestContext } from '../../auth/auth.controller.js';
import { CurrentActor, RequirePermission } from '../../auth/decorators.js';
import { parseBody } from '../../common/problem.js';
import { EmailCaiDatService, EmailConfigBody, EmailTestBody } from './email.service.js';

/** Cài đặt → Email: chỉ quản trị (`CAIDAT`). */
@Controller('integrations')
export class EmailController {
  constructor(private readonly svc: EmailCaiDatService) {}

  @Get('email')
  @RequirePermission('CAIDAT')
  trangThai() {
    return this.svc.trangThai();
  }

  @Patch('email')
  @RequirePermission('CAIDAT')
  sua(@CurrentActor() actor: UserActor, @Body() body: unknown, @Req() req: FastifyRequest) {
    return this.svc.sua(actor, parseBody(EmailConfigBody, body), requestContext(req));
  }

  @Post('email::test')
  @HttpCode(200)
  @RequirePermission('CAIDAT')
  thu(@CurrentActor() actor: UserActor, @Body() body: unknown, @Req() req: FastifyRequest) {
    return this.svc.thu(actor, parseBody(EmailTestBody, body).den, requestContext(req));
  }
}
