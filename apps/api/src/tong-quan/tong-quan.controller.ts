import { Body, Controller, Get, Post, Query, Req, Res } from '@nestjs/common';
import type { FastifyReply, FastifyRequest } from 'fastify';
import type { UserActor } from '../auth/actor.js';
import { requestContext } from '../auth/auth.controller.js';
import { Authenticated, CurrentActor, RequirePermission } from '../auth/decorators.js';
import { IdempotencyService } from '../common/idempotency.service.js';
import { parseBody } from '../common/problem.js';
import { OverviewQuery } from './bo-loc.js';
import { DeXuatHoanThanhService, ProposalApplyBody } from './de-xuat.service.js';
import { SearchQuery, TimKiemService } from './tim-kiem.service.js';
import { TongQuanService } from './tong-quan.service.js';

/** Tổng quan (menu 01, K10/S50). Chỉ nhân viên: tài khoản khách, nhà cung cấp nhận 403. */
@Controller('overview')
export class OverviewController {
  constructor(
    private readonly tongQuan: TongQuanService,
    private readonly deXuat: DeXuatHoanThanhService,
    private readonly idempotency: IdempotencyService,
  ) {}

  @Get()
  @Authenticated()
  lay(@CurrentActor() actor: UserActor, @Query() query: unknown) {
    return this.tongQuan.lay(actor, parseBody(OverviewQuery, query));
  }

  @Get('service-completion-proposals')
  @RequirePermission('KH_SUA')
  deXuatHoanThanh(@CurrentActor() actor: UserActor) {
    return this.deXuat.list(actor);
  }

  @Post('service-completion-proposals::apply')
  @RequirePermission('KH_SUA')
  async duyet(
    @CurrentActor() actor: UserActor,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const input = parseBody(ProposalApplyBody, body);
    return this.idempotency.execute({
      actor,
      req,
      reply,
      status: 200,
      run: (tx) => this.deXuat.apply(tx, actor, input, requestContext(req)),
    });
  }
}

/** Tìm toàn hệ thống. */
@Controller('search')
export class SearchController {
  constructor(private readonly tim: TimKiemService) {}

  @Get()
  @Authenticated()
  tim_(@CurrentActor() actor: UserActor, @Query() query: unknown) {
    return this.tim.tim(actor, parseBody(SearchQuery, query));
  }
}
