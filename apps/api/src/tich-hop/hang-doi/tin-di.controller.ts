import { Controller, Get, HttpCode, Param, Post, Query, Req, Res } from '@nestjs/common';
import type { FastifyReply, FastifyRequest } from 'fastify';
import type { UserActor } from '../../auth/actor.js';
import { requestContext } from '../../auth/auth.controller.js';
import { CurrentActor, RequirePermission } from '../../auth/decorators.js';
import { parseId } from '../../common/chung.js';
import { IdempotencyService } from '../../common/idempotency.service.js';
import { parseBody } from '../../common/problem.js';
import { OutboxQuery, TinDiService } from './tin-di.service.js';

/** Theo dõi tin đi: chỉ quản trị (`CAIDAT`). */
@Controller('outbox')
export class OutboxController {
  constructor(
    private readonly tin: TinDiService,
    private readonly idempotency: IdempotencyService,
  ) {}

  @Get()
  @RequirePermission('CAIDAT')
  list(@Query() query: unknown) {
    return this.tin.list(parseBody(OutboxQuery, query));
  }

  @Post(':id([^:/]+)::retry')
  @HttpCode(200)
  @RequirePermission('CAIDAT')
  retry(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const tinId = parseId(id);
    return this.idempotency.execute({
      actor,
      req,
      reply,
      status: 200,
      run: (tx) => this.tin.guiLai(tx, actor, tinId, requestContext(req)),
    });
  }
}
