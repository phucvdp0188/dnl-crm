import { Body, Controller, Get, Param, Patch, Post, Query, Req, Res } from '@nestjs/common';
import type { FastifyReply, FastifyRequest } from 'fastify';
import type { UserActor } from '../auth/actor.js';
import { requestContext } from '../auth/auth.controller.js';
import { CurrentActor, RequirePermission } from '../auth/decorators.js';
import { parseId } from '../common/chung.js';
import { IdempotencyService } from '../common/idempotency.service.js';
import { chiNhanVien } from '../common/du-lieu.js';
import { parseBody } from '../common/problem.js';
import { requireIfMatch, setETag } from '../common/version.js';
import {
  AccountingEntryService,
  HistoryQuery,
  MonthlyQuery,
  StaffQuery,
  YearlyQuery,
} from './accounting-entry.service.js';
import {
  AccountingSoftwareService,
  AccountsQuery,
  SoftwareCreateBody,
  SoftwarePatchBody,
  SoftwareQuery,
} from './accounting-software.service.js';

/** Theo dõi nhập liệu PMKT (chỉ đọc). */
@Controller('accounting-entry')
export class AccountingEntryController {
  constructor(private readonly entry: AccountingEntryService) {}

  @Get('monthly')
  @RequirePermission('KH_XEM')
  monthly(@CurrentActor() actor: UserActor, @Query() query: unknown) {
    return this.entry.monthly(actor, parseBody(MonthlyQuery, query));
  }

  @Get('yearly')
  @RequirePermission('KH_XEM')
  yearly(@CurrentActor() actor: UserActor, @Query() query: unknown) {
    return this.entry.yearly(actor, parseBody(YearlyQuery, query));
  }

  @Get('staff')
  @RequirePermission('KH_XEM')
  staff(@CurrentActor() actor: UserActor, @Query() query: unknown) {
    return this.entry.staff(actor, parseBody(StaffQuery, query));
  }

  @Get('history')
  @RequirePermission('KH_XEM')
  history(@CurrentActor() actor: UserActor, @Query() query: unknown) {
    return this.entry.history(actor, parseBody(HistoryQuery, query));
  }
}

/** Phần mềm kế toán và phân quyền của khách: đọc `KH_XEM`, ghi `HS_SUA`. */
@Controller('accounting-software')
export class AccountingSoftwareController {
  constructor(
    private readonly software: AccountingSoftwareService,
    private readonly idempotency: IdempotencyService,
  ) {}

  @Get()
  @RequirePermission('KH_XEM')
  list(@CurrentActor() actor: UserActor, @Query() query: unknown) {
    return this.software.list(actor, parseBody(SoftwareQuery, query));
  }

  @Get('accounts')
  @RequirePermission('KH_XEM')
  accounts(@CurrentActor() actor: UserActor, @Query() query: unknown) {
    chiNhanVien(actor);
    return this.software.accounts(parseBody(AccountsQuery, query));
  }

  @Post()
  @RequirePermission('HS_SUA')
  async create(
    @CurrentActor() actor: UserActor,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const input = parseBody(SoftwareCreateBody, body);
    const out = await this.idempotency.execute({
      actor,
      req,
      reply,
      status: 201,
      run: (tx) => this.software.create(tx, actor, input, requestContext(req)),
    });
    setETag(reply, out.thong_tin!.version);
    return out;
  }

  @Patch(':id')
  @RequirePermission('HS_SUA')
  async update(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const out = await this.software.update(
      actor,
      parseId(id),
      requireIfMatch(req),
      parseBody(SoftwarePatchBody, body),
      requestContext(req),
    );
    setETag(reply, out.thong_tin!.version);
    return out;
  }
}
