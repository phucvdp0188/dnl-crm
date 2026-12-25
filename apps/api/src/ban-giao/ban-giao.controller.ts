import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  Param,
  Patch,
  Post,
  Put,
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
import { DB, type Db, type DbOrTx } from '../db/client.js';
import { guiPdf } from '../sales/quotes.controller.js';
import {
  BanGiaoKhService,
  CompleteBody,
  CustomerHandoverBody,
  CustomerHandoverPatch,
  CustomerHandoverQuery,
  SuggestionQuery,
} from './ban-giao-kh.service.js';
import {
  BanGiaoNvService,
  StaffHandoverBody,
  StaffHandoverPatch,
  StaffHandoverQuery,
  TransferBody,
} from './ban-giao-nv.service.js';
import {
  BaoCaoNvService,
  ReviewBody,
  StaffReportBody,
  StaffReportPatch,
  StaffReportQuery,
} from './bao-cao-nv.service.js';
import {
  HandoverSettingsBody,
  HandoverTemplatesBody,
  MauBanGiaoService,
} from './mau-ban-giao.service.js';
import { pdfBanGiaoKh, pdfBanGiaoNv, pdfBaoCaoNv } from './pdf.js';

/** Lệnh trên một phiếu: `If-Match`, `Idempotency-Key`, trả phiếu sau khi làm. */
async function lenh<T extends { version: number }>(
  idempotency: IdempotencyService,
  actor: UserActor,
  req: FastifyRequest,
  reply: FastifyReply,
  run: (tx: DbOrTx) => Promise<T>,
  status: 200 | 201 = 200,
): Promise<T> {
  const out = await idempotency.execute({ actor, req, reply, status, run });
  setETag(reply, out.version);
  return out;
}

/** Báo cáo công việc định kỳ (`/v1/staff-reports`). Quyền và phạm vi xét trong service. */
@Controller('staff-reports')
export class StaffReportsController {
  constructor(
    private readonly baoCao: BaoCaoNvService,
    private readonly idempotency: IdempotencyService,
    @Inject(DB) private readonly db: Db,
  ) {}

  @Get()
  @Authenticated()
  list(@CurrentActor() actor: UserActor, @Query() query: unknown) {
    return this.baoCao.list(actor, parseBody(StaffReportQuery, query));
  }

  @Get('periods')
  @Authenticated()
  periods(@CurrentActor() actor: UserActor) {
    return this.baoCao.periods(actor);
  }

  @Get(':id([^:/]+)')
  @Authenticated()
  async get(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const out = await this.baoCao.get(actor, parseId(id));
    setETag(reply, out.version);
    return out;
  }

  @Get(':id([^:/]+)/pdf')
  @Authenticated()
  async pdf(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const v = await this.baoCao.get(actor, parseId(id));
    return guiPdf(reply, { code: v.code, buffer: await pdfBaoCaoNv(this.db, v) });
  }

  @Post()
  @RequirePermission('BCNV_LAP')
  async create(
    @CurrentActor() actor: UserActor,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const input = parseBody(StaffReportBody, body);
    return lenh(
      this.idempotency,
      actor,
      req,
      reply,
      (tx) => this.baoCao.create(tx, actor, input, requestContext(req)),
      201,
    );
  }

  @Patch(':id([^:/]+)')
  @RequirePermission('BCNV_LAP')
  async update(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const rowId = parseId(id);
    const version = requireIfMatch(req);
    const input = parseBody(StaffReportPatch, body);
    return lenh(this.idempotency, actor, req, reply, (tx) =>
      this.baoCao.update(tx, actor, rowId, version, input, requestContext(req)),
    );
  }

  @Delete(':id([^:/]+)')
  @HttpCode(204)
  @RequirePermission('BCNV_LAP')
  async remove(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Req() req: FastifyRequest,
  ) {
    await this.baoCao.remove(actor, parseId(id), requireIfMatch(req), requestContext(req));
  }

  @Post(':id([^:/]+)::refresh')
  @RequirePermission('BCNV_LAP')
  async refresh(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const rowId = parseId(id);
    const version = requireIfMatch(req);
    return lenh(this.idempotency, actor, req, reply, (tx) =>
      this.baoCao.refresh(tx, actor, rowId, version, requestContext(req)),
    );
  }

  @Post(':id([^:/]+)::send')
  @RequirePermission('BCNV_LAP')
  async send(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const rowId = parseId(id);
    const version = requireIfMatch(req);
    const input = parseBody(StaffReportPatch, body ?? {});
    return lenh(this.idempotency, actor, req, reply, (tx) =>
      this.baoCao.send(tx, actor, rowId, version, input, requestContext(req)),
    );
  }

  @Post(':id([^:/]+)::review')
  @RequirePermission('BCNV_XEM')
  async review(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const rowId = parseId(id);
    const version = requireIfMatch(req);
    const input = parseBody(ReviewBody, body ?? {});
    return lenh(this.idempotency, actor, req, reply, (tx) =>
      this.baoCao.review(tx, actor, rowId, version, input, requestContext(req)),
    );
  }
}

/** Bàn giao công việc khi nhân viên nghỉ (`/v1/staff-handovers`). */
@Controller('staff-handovers')
export class StaffHandoversController {
  constructor(
    private readonly banGiao: BanGiaoNvService,
    private readonly idempotency: IdempotencyService,
    @Inject(DB) private readonly db: Db,
  ) {}

  @Get()
  @RequirePermission('BG_NV')
  list(@CurrentActor() actor: UserActor, @Query() query: unknown) {
    return this.banGiao.list(actor, parseBody(StaffHandoverQuery, query));
  }

  @Get(':id([^:/]+)')
  @RequirePermission('BG_NV')
  async get(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const out = await this.banGiao.get(actor, parseId(id));
    setETag(reply, out.version);
    return out;
  }

  @Get(':id([^:/]+)/pdf')
  @RequirePermission('BG_NV')
  async pdf(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const v = await this.banGiao.get(actor, parseId(id));
    return guiPdf(reply, { code: v.code, buffer: await pdfBanGiaoNv(this.db, v) });
  }

  @Post()
  @RequirePermission('BG_NV')
  async create(
    @CurrentActor() actor: UserActor,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const input = parseBody(StaffHandoverBody, body);
    return lenh(
      this.idempotency,
      actor,
      req,
      reply,
      (tx) => this.banGiao.create(tx, actor, input, requestContext(req)),
      201,
    );
  }

  @Patch(':id([^:/]+)')
  @RequirePermission('BG_NV')
  async update(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const rowId = parseId(id);
    const version = requireIfMatch(req);
    const input = parseBody(StaffHandoverPatch, body);
    return lenh(this.idempotency, actor, req, reply, (tx) =>
      this.banGiao.update(tx, actor, rowId, version, input, requestContext(req)),
    );
  }

  @Delete(':id([^:/]+)')
  @HttpCode(204)
  @RequirePermission('BG_NV')
  async remove(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Req() req: FastifyRequest,
  ) {
    await this.banGiao.remove(actor, parseId(id), requireIfMatch(req), requestContext(req));
  }

  @Post(':id([^:/]+)::lock')
  @RequirePermission('BG_NV')
  async lock(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const rowId = parseId(id);
    const version = requireIfMatch(req);
    return lenh(this.idempotency, actor, req, reply, (tx) =>
      this.banGiao.lock(tx, actor, rowId, version, requestContext(req)),
    );
  }

  @Post(':id([^:/]+)::transfer')
  @RequirePermission('CV_GIAO')
  async transfer(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const rowId = parseId(id);
    const version = requireIfMatch(req);
    const input = parseBody(TransferBody, body ?? {});
    return lenh(this.idempotency, actor, req, reply, (tx) =>
      this.banGiao.transfer(tx, actor, rowId, version, input, requestContext(req)),
    );
  }
}

/** Bàn giao hồ sơ cho khách (`/v1/customer-handovers`). */
@Controller('customer-handovers')
export class CustomerHandoversController {
  constructor(
    private readonly banGiao: BanGiaoKhService,
    private readonly idempotency: IdempotencyService,
    @Inject(DB) private readonly db: Db,
  ) {}

  @Get()
  @RequirePermission('KH_XEM')
  list(@CurrentActor() actor: UserActor, @Query() query: unknown) {
    return this.banGiao.list(actor, parseBody(CustomerHandoverQuery, query));
  }

  @Get('suggestions')
  @RequirePermission('BG_KH')
  suggestions(@CurrentActor() actor: UserActor, @Query() query: unknown) {
    return this.banGiao.suggestions(actor, parseBody(SuggestionQuery, query));
  }

  @Get(':id([^:/]+)')
  @RequirePermission('KH_XEM')
  async get(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const out = await this.banGiao.get(actor, parseId(id));
    setETag(reply, out.version);
    return out;
  }

  @Get(':id([^:/]+)/pdf')
  @RequirePermission('KH_XEM')
  async pdf(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const v = await this.banGiao.get(actor, parseId(id));
    return guiPdf(reply, { code: v.code, buffer: await pdfBanGiaoKh(this.db, v) });
  }

  @Post()
  @RequirePermission('BG_KH')
  async create(
    @CurrentActor() actor: UserActor,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const input = parseBody(CustomerHandoverBody, body);
    return lenh(
      this.idempotency,
      actor,
      req,
      reply,
      (tx) => this.banGiao.create(tx, actor, input, requestContext(req)),
      201,
    );
  }

  @Patch(':id([^:/]+)')
  @RequirePermission('BG_KH')
  async update(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const rowId = parseId(id);
    const version = requireIfMatch(req);
    const input = parseBody(CustomerHandoverPatch, body);
    return lenh(this.idempotency, actor, req, reply, (tx) =>
      this.banGiao.update(tx, actor, rowId, version, input, requestContext(req)),
    );
  }

  @Delete(':id([^:/]+)')
  @HttpCode(204)
  @RequirePermission('BG_KH')
  async remove(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Req() req: FastifyRequest,
  ) {
    await this.banGiao.remove(actor, parseId(id), requireIfMatch(req), requestContext(req));
  }

  @Post(':id([^:/]+)::complete')
  @RequirePermission('BG_KH')
  async complete(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const rowId = parseId(id);
    const version = requireIfMatch(req);
    const input = parseBody(CompleteBody, body ?? {});
    return lenh(this.idempotency, actor, req, reply, (tx) =>
      this.banGiao.complete(tx, actor, rowId, version, input, requestContext(req)),
    );
  }
}

/** Mẫu danh mục bàn giao hồ sơ và cài đặt của menu 25, 26. */
@Controller()
export class HandoverConfigController {
  constructor(private readonly mau: MauBanGiaoService) {}

  @Get('handover-templates')
  @Authenticated()
  templates(@CurrentActor() actor: UserActor) {
    return this.mau.list(actor);
  }

  @Put('handover-templates')
  @RequirePermission('CAIDAT')
  saveTemplates(
    @CurrentActor() actor: UserActor,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
  ) {
    return this.mau.replace(actor, parseBody(HandoverTemplatesBody, body), requestContext(req));
  }

  @Get('settings/handover')
  @Authenticated()
  settings(@CurrentActor() actor: UserActor) {
    return this.mau.settings(actor);
  }

  @Patch('settings/handover')
  @RequirePermission('CAIDAT')
  saveSettings(
    @CurrentActor() actor: UserActor,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
  ) {
    return this.mau.saveSettings(actor, parseBody(HandoverSettingsBody, body), requestContext(req));
  }
}
