import {
  Body,
  Controller,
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
import { PriceBody, QuoteBody, QuoteQuery, QuotesService, RejectBody } from './quotes.service.js';

export function guiPdf(reply: FastifyReply, p: { code: string; buffer: Buffer }): Buffer {
  void reply
    .header('content-type', 'application/pdf')
    .header('content-disposition', `inline; filename="${p.code.replace(/[^\w.-]/g, '_')}.pdf"`)
    .header('cache-control', 'private, no-store');
  return p.buffer;
}

@Controller()
export class QuotesController {
  constructor(
    private readonly quotes: QuotesService,
    private readonly idempotency: IdempotencyService,
  ) {}

  @Get('quotes')
  @RequirePermission('HD_XEM')
  list(@CurrentActor() actor: UserActor, @Query() query: unknown) {
    return this.quotes.list(actor, parseBody(QuoteQuery, query));
  }

  /** Chỉ tính, không ghi: không cần Idempotency-Key. */
  @Post('quotes::price')
  @HttpCode(200)
  @RequirePermission('HD_SUA')
  price(@CurrentActor() actor: UserActor, @Body() body: unknown) {
    return this.quotes.price(actor, parseBody(PriceBody, body));
  }

  @Get('quotes/:id')
  @RequirePermission('HD_XEM')
  async get(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const out = await this.quotes.get(actor, parseId(id));
    setETag(reply, out.version);
    return out;
  }

  @Get('quotes/:id/versions')
  @RequirePermission('HD_XEM')
  versions(@CurrentActor() actor: UserActor, @Param('id') id: string) {
    return this.quotes.versions(actor, parseId(id));
  }

  @Get('quotes/:id/pdf')
  @RequirePermission('HD_XEM')
  async pdf(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    return guiPdf(reply, await this.quotes.pdf(actor, parseId(id)));
  }

  @Post('quotes')
  @RequirePermission('HD_SUA')
  async create(
    @CurrentActor() actor: UserActor,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const input = parseBody(QuoteBody, body);
    const out = await this.idempotency.execute({
      actor,
      req,
      reply,
      status: 201,
      run: (tx) => this.quotes.create(tx, actor, input, requestContext(req)),
    });
    setETag(reply, out.version);
    return out;
  }

  @Patch('quotes/:id')
  @RequirePermission('HD_SUA')
  async update(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const out = await this.quotes.update(
      actor,
      parseId(id),
      requireIfMatch(req),
      parseBody(QuoteBody, body),
      requestContext(req),
    );
    setETag(reply, out.version);
    return out;
  }

  @Post('quotes/:id([^:/]+)::send')
  @RequirePermission('HD_SUA')
  async send(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const quoteId = parseId(id);
    const version = requireIfMatch(req);
    const out = this.quotes.noiDungGui(
      await this.idempotency.execute({
        actor,
        req,
        reply,
        status: 200,
        run: (tx) => this.quotes.send(tx, actor, quoteId, version, requestContext(req)),
      }),
    );
    setETag(reply, (out.bao_gia as unknown as { version: number }).version);
    return out;
  }

  /** Báo giá đã gửi muốn sửa: tạo phiên bản mới, bản cũ giữ nguyên (C8). */
  @Post('quotes/:id([^:/]+)::revise')
  @RequirePermission('HD_SUA')
  async revise(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const quoteId = parseId(id);
    const version = requireIfMatch(req);
    const out = await this.idempotency.execute({
      actor,
      req,
      reply,
      status: 201,
      run: (tx) => this.quotes.revise(tx, actor, quoteId, version, requestContext(req)),
    });
    setETag(reply, out.version);
    return out;
  }

  @Post('quotes/:id([^:/]+)::reject')
  @RequirePermission('HD_SUA')
  async reject(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const quoteId = parseId(id);
    const version = requireIfMatch(req);
    const input = parseBody(RejectBody, body);
    const out = await this.idempotency.execute({
      actor,
      req,
      reply,
      status: 200,
      run: (tx) => this.quotes.reject(tx, actor, quoteId, version, input, requestContext(req)),
    });
    setETag(reply, out.version);
    return out;
  }
}
