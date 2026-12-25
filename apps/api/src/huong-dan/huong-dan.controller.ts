import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Post,
  Put,
  Req,
  Res,
} from '@nestjs/common';
import type { FastifyReply, FastifyRequest } from 'fastify';
import type { UserActor } from '../auth/actor.js';
import { requestContext } from '../auth/auth.controller.js';
import { Authenticated, CurrentActor, RequirePermission } from '../auth/decorators.js';
import { parseId } from '../common/chung.js';
import { IdempotencyService } from '../common/idempotency.service.js';
import { parseBody } from '../common/problem.js';
import { requireIfMatch, setETag } from '../common/version.js';
import { HelpNewsBody, HelpTopicBody, HuongDanService, parseMa } from './huong-dan.service.js';

@Controller('help')
export class HelpController {
  constructor(private readonly huongDan: HuongDanService) {}

  @Get()
  @Authenticated()
  list(@CurrentActor() actor: UserActor) {
    return this.huongDan.list(actor);
  }

  @Get(':ma')
  @Authenticated()
  get(@CurrentActor() actor: UserActor, @Param('ma') ma: string) {
    return this.huongDan.get(actor, parseMa(ma));
  }

  @Put(':ma')
  @RequirePermission('CAIDAT')
  async save(
    @CurrentActor() actor: UserActor,
    @Param('ma') ma: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const out = await this.huongDan.save(
      actor,
      parseMa(ma),
      req.headers['if-match'] === undefined ? null : requireIfMatch(req),
      parseBody(HelpTopicBody, body),
      requestContext(req),
    );
    if (out.version !== null) setETag(reply, out.version);
    return out;
  }

  @Delete(':ma')
  @HttpCode(204)
  @RequirePermission('CAIDAT')
  reset(@CurrentActor() actor: UserActor, @Param('ma') ma: string, @Req() req: FastifyRequest) {
    return this.huongDan.reset(actor, parseMa(ma), requestContext(req));
  }
}

@Controller('help-news')
export class HelpNewsController {
  constructor(
    private readonly huongDan: HuongDanService,
    private readonly idempotency: IdempotencyService,
  ) {}

  @Post()
  @RequirePermission('CAIDAT')
  create(
    @CurrentActor() actor: UserActor,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const input = parseBody(HelpNewsBody, body);
    return this.idempotency.execute({
      actor,
      req,
      reply,
      status: 201,
      run: (tx) => this.huongDan.addNews(tx, actor, input, requestContext(req)),
    });
  }

  @Delete(':id')
  @HttpCode(204)
  @RequirePermission('CAIDAT')
  remove(@CurrentActor() actor: UserActor, @Param('id') id: string, @Req() req: FastifyRequest) {
    return this.huongDan.removeNews(actor, parseId(id), requestContext(req));
  }
}
