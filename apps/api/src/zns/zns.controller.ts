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
import { Authenticated, CurrentActor, RequirePermission } from '../auth/decorators.js';
import { parseId } from '../common/chung.js';
import { IdempotencyService } from '../common/idempotency.service.js';
import { parseBody } from '../common/problem.js';
import { requireIfMatch, setETag } from '../common/version.js';
import {
  CampaignBody,
  CampaignMessageQuery,
  CampaignPatch,
  CampaignPreviewBody,
  CampaignQuery,
  CampaignRejectBody,
  CampaignTestBody,
  ChienDichService,
} from './chien-dich.service.js';
import { ZnsService, ZnsSettingsBody, ZnsTemplateBody, ZnsTemplatePatch } from './zns.service.js';

/** Cài đặt và mẫu ZNS (menu 07). Route xem nhận một trong nhiều quyền, xét trong service. */
@Controller('zns')
export class ZnsSettingsController {
  constructor(
    private readonly service: ZnsService,
    private readonly chienDich: ChienDichService,
    private readonly idempotency: IdempotencyService,
  ) {}

  @Get('settings')
  @Authenticated()
  settings(@CurrentActor() actor: UserActor) {
    return this.service.settings(actor);
  }

  @Patch('settings')
  @RequirePermission('CAIDAT')
  save(@CurrentActor() actor: UserActor, @Body() body: unknown, @Req() req: FastifyRequest) {
    return this.service.saveSettings(actor, parseBody(ZnsSettingsBody, body), requestContext(req));
  }

  @Get('quota')
  @Authenticated()
  quota(@CurrentActor() actor: UserActor) {
    return this.service.hanMuc(actor);
  }

  @Get('report')
  @Authenticated()
  report(@CurrentActor() actor: UserActor) {
    return this.chienDich.report(actor);
  }

  @Get('templates')
  @Authenticated()
  templates(@CurrentActor() actor: UserActor) {
    return this.service.templates(actor);
  }

  @Post('templates')
  @RequirePermission('CAIDAT')
  createTemplate(
    @CurrentActor() actor: UserActor,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const input = parseBody(ZnsTemplateBody, body);
    return this.idempotency.execute({
      actor,
      req,
      reply,
      status: 201,
      run: (tx) => this.service.createTemplate(tx, actor, input, requestContext(req)),
    });
  }

  @Post('templates::sync')
  @RequirePermission('CAIDAT')
  @HttpCode(200)
  sync(@CurrentActor() actor: UserActor, @Req() req: FastifyRequest) {
    return this.service.sync(actor, requestContext(req));
  }

  @Patch('templates/:id([^:/]+)')
  @RequirePermission('CAIDAT')
  async updateTemplate(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const out = await this.service.updateTemplate(
      actor,
      parseId(id),
      requireIfMatch(req),
      parseBody(ZnsTemplatePatch, body),
      requestContext(req),
    );
    setETag(reply, out.version);
    return out;
  }
}

@Controller('zns/campaigns')
export class ZnsCampaignsController {
  constructor(
    private readonly service: ChienDichService,
    private readonly idempotency: IdempotencyService,
  ) {}

  @Get()
  @Authenticated()
  list(@CurrentActor() actor: UserActor, @Query() query: unknown) {
    return this.service.list(actor, parseBody(CampaignQuery, query));
  }

  @Get(':id([^:/]+)')
  @Authenticated()
  async get(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const out = await this.service.get(actor, parseId(id));
    setETag(reply, out.version);
    return out;
  }

  @Get(':id([^:/]+)/estimate')
  @Authenticated()
  estimate(@CurrentActor() actor: UserActor, @Param('id') id: string) {
    return this.service.estimate(actor, parseId(id));
  }

  @Get(':id([^:/]+)/messages')
  @Authenticated()
  messages(@CurrentActor() actor: UserActor, @Param('id') id: string, @Query() query: unknown) {
    return this.service.messages(actor, parseId(id), parseBody(CampaignMessageQuery, query));
  }

  @Post()
  @RequirePermission('ZNS_CD')
  create(
    @CurrentActor() actor: UserActor,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const input = parseBody(CampaignBody, body);
    return this.idempotency.execute({
      actor,
      req,
      reply,
      status: 201,
      run: (tx) => this.service.create(tx, actor, input, requestContext(req)),
    });
  }

  @Patch(':id([^:/]+)')
  @RequirePermission('ZNS_CD')
  async update(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const out = await this.service.update(
      actor,
      parseId(id),
      requireIfMatch(req),
      parseBody(CampaignPatch, body),
      requestContext(req),
    );
    setETag(reply, out.version);
    return out;
  }

  @Delete(':id([^:/]+)')
  @RequirePermission('ZNS_CD')
  @HttpCode(204)
  remove(@CurrentActor() actor: UserActor, @Param('id') id: string, @Req() req: FastifyRequest) {
    return this.service.remove(actor, parseId(id), requestContext(req));
  }

  @Post(':id([^:/]+)::submit')
  @RequirePermission('ZNS_CD')
  @HttpCode(200)
  submit(@CurrentActor() actor: UserActor, @Param('id') id: string, @Req() req: FastifyRequest) {
    const v = requireIfMatch(req);
    return this.service.action(actor, parseId(id), 'gui_duyet', v, '', requestContext(req));
  }

  @Post(':id([^:/]+)::approve')
  @RequirePermission('ZNS_DUYET')
  @HttpCode(200)
  approve(@CurrentActor() actor: UserActor, @Param('id') id: string, @Req() req: FastifyRequest) {
    const v = requireIfMatch(req);
    return this.service.action(actor, parseId(id), 'duyet', v, '', requestContext(req));
  }

  @Post(':id([^:/]+)::reject')
  @RequirePermission('ZNS_DUYET')
  @HttpCode(200)
  reject(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
  ) {
    const v = requireIfMatch(req);
    const { ly_do } = parseBody(CampaignRejectBody, body);
    return this.service.action(actor, parseId(id), 'tu_choi', v, ly_do, requestContext(req));
  }

  @Post(':id([^:/]+)::stop')
  @RequirePermission('ZNS_CD')
  @HttpCode(200)
  stop(@CurrentActor() actor: UserActor, @Param('id') id: string, @Req() req: FastifyRequest) {
    return this.service.action(actor, parseId(id), 'dung', null, '', requestContext(req));
  }

  @Post(':id([^:/]+)::resume')
  @RequirePermission('ZNS_CD')
  @HttpCode(200)
  resume(@CurrentActor() actor: UserActor, @Param('id') id: string, @Req() req: FastifyRequest) {
    return this.service.action(actor, parseId(id), 'tiep_tuc', null, '', requestContext(req));
  }

  @Post(':id([^:/]+)::test')
  @RequirePermission('ZNS_CD')
  test(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const input = parseBody(CampaignTestBody, body);
    const cdId = parseId(id);
    return this.idempotency.execute({
      actor,
      req,
      reply,
      status: 200,
      run: (tx) => this.service.test(tx, actor, cdId, input, requestContext(req)),
    });
  }
}

/** `zns/campaigns:preview` không đặt được dưới `@Controller('zns/campaigns')` (sẽ thành `campaigns/:preview`). */
@Controller('zns')
export class ZnsPreviewController {
  constructor(private readonly service: ChienDichService) {}

  @Post('campaigns::preview')
  @RequirePermission('ZNS_CD')
  @HttpCode(200)
  preview(@CurrentActor() actor: UserActor, @Body() body: unknown) {
    return this.service.preview(actor, parseBody(CampaignPreviewBody, body));
  }
}
