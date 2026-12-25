import { Body, Controller, Get, Param, Patch, Post, Query, Req, Res } from '@nestjs/common';
import type { FastifyReply, FastifyRequest } from 'fastify';
import type { UserActor } from '../auth/actor.js';
import { requestContext } from '../auth/auth.controller.js';
import { Authenticated, CurrentActor, RequirePermission } from '../auth/decorators.js';
import { parseId } from '../common/chung.js';
import { IdempotencyService } from '../common/idempotency.service.js';
import { parseBody } from '../common/problem.js';
import { requireIfMatch, setETag } from '../common/version.js';
import type { DbOrTx } from '../db/client.js';
import { DeXuatBinhLuanService, RequestCommentBody } from './de-xuat-binh-luan.service.js';
import { DeXuatChiService, PayBody, ReverseBody } from './de-xuat-chi.service.js';
import { AdvanceQuery, DeXuatViewService, RequestQuery } from './de-xuat-view.service.js';
import {
  ActionBody,
  DeXuatService,
  ForwardBody,
  RequestBody,
  RequestPatch,
} from './de-xuat.service.js';
import { LoaiDeXuatService, RequestTypeBody, RequestTypePatch } from './loai-de-xuat.service.js';

/** Loại đề xuất (`/v1/request-types`). */
@Controller('request-types')
export class RequestTypesController {
  constructor(
    private readonly loai: LoaiDeXuatService,
    private readonly idempotency: IdempotencyService,
  ) {}

  @Get()
  @Authenticated()
  list(@CurrentActor() actor: UserActor) {
    return this.loai.list(actor);
  }

  @Post()
  @RequirePermission('CAIDAT')
  async create(
    @CurrentActor() actor: UserActor,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const input = parseBody(RequestTypeBody, body);
    const out = await this.idempotency.execute({
      actor,
      req,
      reply,
      status: 201,
      run: (tx) => this.loai.create(tx, actor, input, requestContext(req)),
    });
    setETag(reply, out.version);
    return out;
  }

  @Patch(':id')
  @RequirePermission('CAIDAT')
  async update(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const out = await this.loai.update(
      actor,
      parseId(id),
      requireIfMatch(req),
      parseBody(RequestTypePatch, body),
      requestContext(req),
    );
    setETag(reply, out.version);
    return out;
  }
}

/** Đề xuất nội bộ (`/v1/requests`). Quyền xem, duyệt xét theo từng phiếu trong service. */
@Controller('requests')
export class RequestsController {
  constructor(
    private readonly deXuat: DeXuatService,
    private readonly xem: DeXuatViewService,
    private readonly chi: DeXuatChiService,
    private readonly binhLuan: DeXuatBinhLuanService,
    private readonly idempotency: IdempotencyService,
  ) {}

  @Get()
  @Authenticated()
  list(@CurrentActor() actor: UserActor, @Query() query: unknown) {
    return this.xem.list(actor, parseBody(RequestQuery, query));
  }

  @Get('advances')
  @Authenticated()
  advances(@CurrentActor() actor: UserActor, @Query() query: unknown) {
    return this.xem.advances(actor, parseBody(AdvanceQuery, query));
  }

  @Get(':id([^:/]+)')
  @Authenticated()
  async get(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const out = await this.xem.get(actor, parseId(id));
    setETag(reply, out.version);
    return out;
  }

  @Post()
  @RequirePermission('DX_TAO')
  async create(
    @CurrentActor() actor: UserActor,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const input = parseBody(RequestBody, body);
    const out = await this.idempotency.execute({
      actor,
      req,
      reply,
      status: 201,
      run: (tx) => this.deXuat.create(tx, actor, input, requestContext(req)),
    });
    setETag(reply, out.version);
    return out;
  }

  /** Lệnh trên một phiếu: `If-Match` và `Idempotency-Key`, trả phiếu sau khi làm. */
  private async lenh<T extends { version: number }>(
    actor: UserActor,
    req: FastifyRequest,
    reply: FastifyReply,
    run: (tx: DbOrTx) => Promise<T>,
  ): Promise<T> {
    const out = await this.idempotency.execute({ actor, req, reply, status: 200, run });
    setETag(reply, out.version);
    return out;
  }

  @Patch(':id([^:/]+)')
  @RequirePermission('DX_TAO')
  async update(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const deXuatId = parseId(id);
    const version = requireIfMatch(req);
    const input = parseBody(RequestPatch, body);
    return this.lenh(actor, req, reply, (tx) =>
      this.deXuat.update(tx, actor, deXuatId, version, input, requestContext(req)),
    );
  }

  @Post(':id([^:/]+)::approve')
  @Authenticated()
  async approve(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const deXuatId = parseId(id);
    const version = requireIfMatch(req);
    const { ghi_chu } = parseBody(ActionBody, body ?? {});
    return this.lenh(actor, req, reply, (tx) =>
      this.deXuat.act(tx, actor, deXuatId, version, { act: 'duyet', ghi_chu }, requestContext(req)),
    );
  }

  @Post(':id([^:/]+)::reject')
  @Authenticated()
  async reject(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const deXuatId = parseId(id);
    const version = requireIfMatch(req);
    const { ghi_chu } = parseBody(ActionBody, body ?? {});
    return this.lenh(actor, req, reply, (tx) =>
      this.deXuat.act(
        tx,
        actor,
        deXuatId,
        version,
        { act: 'tu_choi', ghi_chu: ghi_chu ?? '' },
        requestContext(req),
      ),
    );
  }

  @Post(':id([^:/]+)::return')
  @Authenticated()
  async tra(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const deXuatId = parseId(id);
    const version = requireIfMatch(req);
    const { ghi_chu } = parseBody(ActionBody, body ?? {});
    return this.lenh(actor, req, reply, (tx) =>
      this.deXuat.act(
        tx,
        actor,
        deXuatId,
        version,
        { act: 'tra_ve', ghi_chu: ghi_chu ?? '' },
        requestContext(req),
      ),
    );
  }

  @Get(':id([^:/]+)/forward-targets')
  @Authenticated()
  forwardTargets(@CurrentActor() actor: UserActor, @Param('id') id: string) {
    return this.deXuat.forwardTargets(actor, parseId(id));
  }

  @Post(':id([^:/]+)::forward')
  @Authenticated()
  async forward(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const deXuatId = parseId(id);
    const version = requireIfMatch(req);
    const input = parseBody(ForwardBody, body);
    return this.lenh(actor, req, reply, (tx) =>
      this.deXuat.act(
        tx,
        actor,
        deXuatId,
        version,
        { act: 'chuyen', ...input },
        requestContext(req),
      ),
    );
  }

  @Post(':id([^:/]+)::cancel')
  @Authenticated()
  async cancel(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const deXuatId = parseId(id);
    const version = requireIfMatch(req);
    const input = parseBody(ActionBody, body ?? {});
    return this.lenh(actor, req, reply, (tx) =>
      this.deXuat.cancel(tx, actor, deXuatId, version, input, requestContext(req)),
    );
  }

  @Post(':id([^:/]+)::pay')
  @RequirePermission('DX_CHI')
  async pay(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const deXuatId = parseId(id);
    const version = requireIfMatch(req);
    const input = parseBody(PayBody, body ?? {});
    return this.lenh(actor, req, reply, (tx) =>
      this.chi.pay(tx, actor, deXuatId, version, input, requestContext(req)),
    );
  }

  @Post(':id([^:/]+)::reverse-payment')
  @RequirePermission('DX_CHI')
  async reverse(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const deXuatId = parseId(id);
    const version = requireIfMatch(req);
    const input = parseBody(ReverseBody, body);
    return this.lenh(actor, req, reply, (tx) =>
      this.chi.reverse(tx, actor, deXuatId, version, input, requestContext(req)),
    );
  }

  @Get(':id([^:/]+)/comments')
  @Authenticated()
  comments(@CurrentActor() actor: UserActor, @Param('id') id: string) {
    return this.binhLuan.list(actor, parseId(id));
  }

  @Post(':id([^:/]+)/comments')
  @Authenticated()
  comment(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const deXuatId = parseId(id);
    const input = parseBody(RequestCommentBody, body);
    return this.idempotency.execute({
      actor,
      req,
      reply,
      status: 201,
      run: (tx) => this.binhLuan.create(tx, actor, deXuatId, input, requestContext(req)),
    });
  }
}
