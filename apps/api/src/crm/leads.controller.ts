import { Body, Controller, Get, Param, Patch, Post, Query, Req, Res } from '@nestjs/common';
import type { FastifyReply, FastifyRequest } from 'fastify';
import type { UserActor } from '../auth/actor.js';
import { requestContext } from '../auth/auth.controller.js';
import { CurrentActor, RequirePermission } from '../auth/decorators.js';
import { IdempotencyService } from '../common/idempotency.service.js';
import { parseBody } from '../common/problem.js';
import { requireIfMatch, setETag } from '../common/version.js';
import { parseId } from '../common/chung.js';
import {
  ActivityBody,
  ConvertBody,
  LeadCreateBody,
  LeadPatchBody,
  LeadQuery,
  LeadsService,
  LinkBody,
  MoveStageBody,
} from './leads.service.js';

@Controller('leads')
@RequirePermission('CO_HOI')
export class LeadsController {
  constructor(
    private readonly leads: LeadsService,
    private readonly idempotency: IdempotencyService,
  ) {}

  @Get()
  list(@CurrentActor() actor: UserActor, @Query() query: unknown) {
    return this.leads.list(actor, parseBody(LeadQuery, query));
  }

  @Get(':id')
  async get(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const out = await this.leads.get(actor, parseId(id));
    setETag(reply, out.co_hoi.version);
    return out;
  }

  @Post()
  async create(
    @CurrentActor() actor: UserActor,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const input = parseBody(LeadCreateBody, body);
    const out = await this.idempotency.execute({
      actor,
      req,
      reply,
      status: 201,
      run: (tx) => this.leads.create(tx, actor, input, requestContext(req)),
    });
    setETag(reply, out.version);
    return out;
  }

  @Patch(':id')
  async update(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const out = await this.leads.update(
      actor,
      parseId(id),
      requireIfMatch(req),
      parseBody(LeadPatchBody, body),
      requestContext(req),
    );
    setETag(reply, out.version);
    return out;
  }

  // `::` là dấu hai chấm thật trong Fastify; regex để tham số `id` dừng trước nó.
  @Post(':id([^:/]+)::move-stage')
  async moveStage(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const leadId = parseId(id);
    const input = parseBody(MoveStageBody, body);
    const out = await this.idempotency.execute({
      actor,
      req,
      reply,
      status: 200,
      run: (tx) => this.leads.moveStage(tx, actor, leadId, input, requestContext(req)),
    });
    setETag(reply, out.version);
    return out;
  }

  @Post(':id/activities')
  addActivity(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const leadId = parseId(id);
    const input = parseBody(ActivityBody, body);
    return this.idempotency.execute({
      actor,
      req,
      reply,
      status: 201,
      run: (tx) => this.leads.addActivity(tx, actor, leadId, input, requestContext(req)),
    });
  }

  @Post(':id([^:/]+)::link')
  async link(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const leadId = parseId(id);
    const input = parseBody(LinkBody, body);
    const out = await this.idempotency.execute({
      actor,
      req,
      reply,
      status: 200,
      run: (tx) => this.leads.link(tx, actor, leadId, input, requestContext(req)),
    });
    setETag(reply, out.version);
    return out;
  }

  @Post(':id([^:/]+)::convert')
  @RequirePermission('CO_HOI', 'HD_SUA')
  convert(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const leadId = parseId(id);
    const input = parseBody(ConvertBody, body);
    return this.idempotency.execute({
      actor,
      req,
      reply,
      status: 200,
      run: (tx) => this.leads.convert(tx, actor, leadId, input, requestContext(req)),
    });
  }
}
