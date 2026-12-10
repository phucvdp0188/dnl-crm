import { Body, Controller, Get, Post, Query, Req, Res } from '@nestjs/common';
import type { FastifyReply, FastifyRequest } from 'fastify';
import type { UserActor } from '../auth/actor.js';
import { requestContext } from '../auth/auth.controller.js';
import { CurrentActor, RequirePermission } from '../auth/decorators.js';
import { IdempotencyService } from '../common/idempotency.service.js';
import { parseBody } from '../common/problem.js';
import { BangViecService, BoardQuery, CloseMonthBody, KyQuery } from './bang-viec.service.js';
import { KhoaSoService, LockBody, PeriodLockQuery, UnlockBody } from './khoa-so.service.js';

@Controller('work-board')
export class WorkBoardController {
  constructor(
    private readonly bangViec: BangViecService,
    private readonly idempotency: IdempotencyService,
  ) {}

  /** Xem người khác cần thêm `BV_XEMNHOM` và người đó trong phạm vi (kiểm ở service). */
  @Get()
  @RequirePermission('KH_XEM')
  board(@CurrentActor() actor: UserActor, @Query() query: unknown) {
    return this.bangViec.board(actor, parseBody(BoardQuery, query));
  }

  @Get('team')
  @RequirePermission('BV_XEMNHOM')
  team(@CurrentActor() actor: UserActor, @Query() query: unknown) {
    return this.bangViec.team(actor, parseBody(KyQuery, query));
  }

  @Get('company')
  @RequirePermission('BV_XEMCTY')
  company(@CurrentActor() actor: UserActor, @Query() query: unknown) {
    return this.bangViec.company(actor, parseBody(KyQuery, query));
  }

  @Get('review-queue')
  @RequirePermission('BV_DUYET')
  reviewQueue(@CurrentActor() actor: UserActor) {
    return this.bangViec.reviewQueue(actor);
  }
}

/** Route hành động `POST /v1/work-board:close-month` không nằm dưới tiền tố `work-board/`. */
@Controller()
export class WorkBoardActionsController {
  constructor(
    private readonly bangViec: BangViecService,
    private readonly idempotency: IdempotencyService,
  ) {}

  @Post('work-board::close-month')
  @RequirePermission('BV_CHOT')
  async closeMonth(
    @CurrentActor() actor: UserActor,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const input = parseBody(CloseMonthBody, body);
    return this.idempotency.execute({
      actor,
      req,
      reply,
      status: 200,
      run: (tx) => this.bangViec.closeMonth(tx, actor, input, requestContext(req)),
    });
  }
}

@Controller()
export class PeriodLocksController {
  constructor(
    private readonly khoaSo: KhoaSoService,
    private readonly idempotency: IdempotencyService,
  ) {}

  @Get('period-locks')
  @RequirePermission('KH_XEM')
  list(@CurrentActor() actor: UserActor, @Query() query: unknown) {
    return this.khoaSo.list(actor, parseBody(PeriodLockQuery, query));
  }

  @Post('period-locks::lock')
  @RequirePermission('BV_KHOASO')
  async lock(
    @CurrentActor() actor: UserActor,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const input = parseBody(LockBody, body);
    return this.idempotency.execute({
      actor,
      req,
      reply,
      status: 200,
      run: (tx) => this.khoaSo.lock(tx, actor, input, requestContext(req)),
    });
  }

  @Post('period-locks::unlock')
  @RequirePermission('BV_MOKHOA')
  async unlock(
    @CurrentActor() actor: UserActor,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const input = parseBody(UnlockBody, body);
    return this.idempotency.execute({
      actor,
      req,
      reply,
      status: 200,
      run: (tx) => this.khoaSo.unlock(tx, actor, input, requestContext(req)),
    });
  }
}
