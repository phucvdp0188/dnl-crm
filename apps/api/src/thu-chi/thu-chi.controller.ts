import { Body, Controller, Get, Param, Patch, Post, Query, Req, Res } from '@nestjs/common';
import type { FastifyReply, FastifyRequest } from 'fastify';
import type { UserActor } from '../auth/actor.js';
import { requestContext } from '../auth/auth.controller.js';
import { Authenticated, CurrentActor, RequirePermission } from '../auth/decorators.js';
import { parseId } from '../common/chung.js';
import { IdempotencyService } from '../common/idempotency.service.js';
import { parseBody } from '../common/problem.js';
import { requireIfMatch, setETag } from '../common/version.js';
import { LaiLoService, ProfitLossQuery } from './lai-lo.service.js';
import {
  CashEntryBody,
  CashEntryCancel,
  CashEntryPatch,
  CashEntryQuery,
  ThuChiService,
} from './thu-chi.service.js';

/** Sổ thu chi (`/v1/cash-entries`). */
@Controller('cash-entries')
export class CashEntriesController {
  constructor(
    private readonly thuChi: ThuChiService,
    private readonly idempotency: IdempotencyService,
  ) {}

  @Get()
  @RequirePermission('CN_XEM')
  list(@CurrentActor() actor: UserActor, @Query() query: unknown) {
    return this.thuChi.list(actor, parseBody(CashEntryQuery, query));
  }

  @Get('options')
  @RequirePermission('CN_XEM')
  options(@CurrentActor() actor: UserActor) {
    return this.thuChi.options(actor);
  }

  @Get(':id([^:/]+)')
  @RequirePermission('CN_XEM')
  async get(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const out = await this.thuChi.get(actor, parseId(id));
    setETag(reply, out.version!);
    return out;
  }

  @Post()
  @RequirePermission('DT_QL')
  async create(
    @CurrentActor() actor: UserActor,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const input = parseBody(CashEntryBody, body);
    const out = await this.idempotency.execute({
      actor,
      req,
      reply,
      status: 201,
      run: (tx) => this.thuChi.create(tx, actor, input, requestContext(req)),
    });
    setETag(reply, out.version!);
    return out;
  }

  @Patch(':id([^:/]+)')
  @RequirePermission('DT_QL')
  async update(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const out = await this.thuChi.update(
      actor,
      parseId(id),
      requireIfMatch(req),
      parseBody(CashEntryPatch, body),
      requestContext(req),
    );
    setETag(reply, out.version!);
    return out;
  }

  /** Hủy phiếu: xóa mềm, tính lại đơn hoặc công nợ của phiếu. */
  @Post(':id([^:/]+)::cancel')
  @RequirePermission('DT_QL')
  async cancel(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const phieuId = parseId(id);
    const version = requireIfMatch(req);
    const input = parseBody(CashEntryCancel, body ?? {});
    return this.idempotency.execute({
      actor,
      req,
      reply,
      status: 200,
      run: (tx) => this.thuChi.cancel(tx, actor, phieuId, version, input, requestContext(req)),
    });
  }
}

/** Báo cáo lãi lỗ (`/v1/profit-loss`). Quyền `GIA_NHAP` hoặc `DT_QL`, kiểm trong service. */
@Controller('profit-loss')
export class ProfitLossController {
  constructor(private readonly laiLo: LaiLoService) {}

  @Get()
  @Authenticated()
  report(@CurrentActor() actor: UserActor, @Query() query: unknown) {
    return this.laiLo.report(actor, parseBody(ProfitLossQuery, query));
  }
}
