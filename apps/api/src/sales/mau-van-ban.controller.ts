import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Query,
  Req,
  Res,
} from '@nestjs/common';
import type { FastifyReply, FastifyRequest } from 'fastify';
import type { UserActor } from '../auth/actor.js';
import { requestContext } from '../auth/auth.controller.js';
import { CurrentActor, RequirePermission } from '../auth/decorators.js';
import { parseId } from '../common/chung.js';
import { IdempotencyService } from '../common/idempotency.service.js';
import { parseBody } from '../common/problem.js';
import { requireIfMatch, setETag } from '../common/version.js';
import {
  MauVanBanService,
  TemplateCheckBody,
  TemplateCreateBody,
  TemplatePatchBody,
  TemplateQuery,
} from './mau-van-ban.service.js';

/** Mẫu văn bản: xem `HD_XEM`, ghi `CAIDAT`. */
@Controller()
export class MauVanBanController {
  constructor(
    private readonly mau: MauVanBanService,
    private readonly idempotency: IdempotencyService,
  ) {}

  @Get('document-templates')
  @RequirePermission('HD_XEM')
  list(@CurrentActor() actor: UserActor, @Query() query: unknown) {
    return this.mau.list(actor, parseBody(TemplateQuery, query));
  }

  /** Chỉ kiểm cú pháp, không ghi. */
  @Post('document-templates::check')
  @HttpCode(200)
  @RequirePermission('CAIDAT')
  check(@Body() body: unknown) {
    return this.mau.check(parseBody(TemplateCheckBody, body));
  }

  @Get('document-templates/:id')
  @RequirePermission('HD_XEM')
  async get(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const out = await this.mau.get(actor, parseId(id));
    setETag(reply, out.version);
    return out;
  }

  @Post('document-templates')
  @RequirePermission('CAIDAT')
  async create(
    @CurrentActor() actor: UserActor,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const input = parseBody(TemplateCreateBody, body);
    const out = await this.idempotency.execute({
      actor,
      req,
      reply,
      status: 201,
      run: (tx) => this.mau.create(tx, actor, input, requestContext(req)),
    });
    setETag(reply, out.version);
    return out;
  }

  @Patch('document-templates/:id')
  @RequirePermission('CAIDAT')
  async update(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const out = await this.mau.update(
      actor,
      parseId(id),
      requireIfMatch(req),
      parseBody(TemplatePatchBody, body),
      requestContext(req),
    );
    setETag(reply, out.version);
    return out;
  }

  @Delete('document-templates/:id')
  @HttpCode(204)
  @RequirePermission('CAIDAT')
  remove(@CurrentActor() actor: UserActor, @Param('id') id: string, @Req() req: FastifyRequest) {
    return this.mau.remove(actor, parseId(id), requireIfMatch(req), requestContext(req));
  }
}
