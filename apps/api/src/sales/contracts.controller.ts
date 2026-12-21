import { Body, Controller, Get, Param, Patch, Post, Query, Req, Res } from '@nestjs/common';
import type { FastifyReply, FastifyRequest } from 'fastify';
import type { UserActor } from '../auth/actor.js';
import { requestContext } from '../auth/auth.controller.js';
import { CurrentActor, RequirePermission } from '../auth/decorators.js';
import { parseId } from '../common/chung.js';
import { IdempotencyService } from '../common/idempotency.service.js';
import { parseBody } from '../common/problem.js';
import { requireIfMatch, setETag } from '../common/version.js';
import {
  ContractCreateBody,
  ContractPatchBody,
  ContractQuery,
  ContractsService,
  LiquidateBody,
} from './contracts.service.js';

@Controller('contracts')
export class ContractsController {
  constructor(
    private readonly contracts: ContractsService,
    private readonly idempotency: IdempotencyService,
  ) {}

  @Get()
  @RequirePermission('HD_XEM')
  list(@CurrentActor() actor: UserActor, @Query() query: unknown) {
    return this.contracts.list(actor, parseBody(ContractQuery, query));
  }

  /** Tạo hợp đồng Nháp trực tiếp (không qua đơn hay báo giá). */
  @Post()
  @RequirePermission('HD_SUA')
  async create(
    @CurrentActor() actor: UserActor,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const input = parseBody(ContractCreateBody, body);
    const out = await this.idempotency.execute({
      actor,
      req,
      reply,
      status: 201,
      run: (tx) => this.contracts.create(tx, actor, input, requestContext(req)),
    });
    setETag(reply, out.version);
    return out;
  }

  @Get(':id')
  @RequirePermission('HD_XEM')
  async get(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const out = await this.contracts.get(actor, parseId(id));
    setETag(reply, out.version);
    return out;
  }

  @Patch(':id')
  @RequirePermission('HD_SUA')
  async update(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const out = await this.contracts.update(
      actor,
      parseId(id),
      requireIfMatch(req),
      parseBody(ContractPatchBody, body),
      requestContext(req),
    );
    setETag(reply, out.version);
    return out;
  }

  @Post(':id([^:/]+)::activate')
  @RequirePermission('HD_SUA')
  async activate(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const contractId = parseId(id);
    const version = requireIfMatch(req);
    const out = await this.idempotency.execute({
      actor,
      req,
      reply,
      status: 200,
      run: (tx) => this.contracts.activate(tx, actor, contractId, version, requestContext(req)),
    });
    setETag(reply, out.version);
    return out;
  }

  @Post(':id([^:/]+)::liquidate')
  @RequirePermission('HD_SUA')
  async liquidate(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const contractId = parseId(id);
    const version = requireIfMatch(req);
    const input = parseBody(LiquidateBody, body);
    const out = await this.idempotency.execute({
      actor,
      req,
      reply,
      status: 200,
      run: (tx) =>
        this.contracts.liquidate(tx, actor, contractId, version, input, requestContext(req)),
    });
    setETag(reply, out.version);
    return out;
  }
}
