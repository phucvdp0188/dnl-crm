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
import {
  KhaoSatService,
  SurveyBody,
  SurveyQuery,
  SurveyResolveBody,
  SurveySettingsBody,
  SurveySummaryQuery,
} from './khao-sat.service.js';

/** Khảo sát hài lòng (`/v1/surveys`). Phạm vi khách xét trong service. */
@Controller('surveys')
export class SurveysController {
  constructor(
    private readonly service: KhaoSatService,
    private readonly idempotency: IdempotencyService,
  ) {}

  @Get()
  @RequirePermission('KH_XEM')
  list(@CurrentActor() actor: UserActor, @Query() query: unknown) {
    return this.service.list(actor, parseBody(SurveyQuery, query));
  }

  @Get('summary')
  @RequirePermission('KH_XEM')
  summary(@CurrentActor() actor: UserActor, @Query() query: unknown) {
    return this.service.summary(actor, parseBody(SurveySummaryQuery, query));
  }

  @Get(':id([^:/]+)')
  @RequirePermission('KH_XEM')
  async get(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const out = await this.service.get(actor, parseId(id));
    setETag(reply, out.version);
    return out;
  }

  @Post()
  @RequirePermission('KH_XEM')
  send(
    @CurrentActor() actor: UserActor,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const input = parseBody(SurveyBody, body);
    return this.idempotency.execute({
      actor,
      req,
      reply,
      status: 201,
      run: (tx) => this.service.send(tx, actor, input, requestContext(req)),
      // Link chứa token: không lưu vào bảng chống gửi lặp; gửi lại thì lấy link bằng `:link`.
      stored: (b) => ({ ...b, link: null, tin_nhan: null }),
    });
  }

  @Post(':id([^:/]+)::link')
  @RequirePermission('KH_XEM')
  @HttpCode(200)
  link(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    void reply.header('cache-control', 'private, no-store');
    return this.service.layLink(actor, parseId(id), requestContext(req));
  }

  @Post(':id([^:/]+)::resolve')
  @RequirePermission('KH_XEM')
  @HttpCode(200)
  async resolve(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const out = await this.service.resolve(
      actor,
      parseId(id),
      requireIfMatch(req),
      parseBody(SurveyResolveBody, body),
      requestContext(req),
    );
    setETag(reply, out.version);
    return out;
  }
}

@Controller()
export class SurveySettingsController {
  constructor(private readonly service: KhaoSatService) {}

  @Get('settings/surveys')
  @RequirePermission('CAIDAT')
  get(@CurrentActor() actor: UserActor) {
    return this.service.settings(actor);
  }

  @Patch('settings/surveys')
  @RequirePermission('CAIDAT')
  save(@CurrentActor() actor: UserActor, @Body() body: unknown, @Req() req: FastifyRequest) {
    return this.service.saveSettings(
      actor,
      parseBody(SurveySettingsBody, body),
      requestContext(req),
    );
  }

  @Post('surveys::run-auto')
  @RequirePermission('CAIDAT')
  @HttpCode(200)
  runAuto(@CurrentActor() actor: UserActor, @Req() req: FastifyRequest) {
    return this.service.runAuto(actor, requestContext(req));
  }
}
