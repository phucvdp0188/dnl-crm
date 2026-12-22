import { Body, Controller, Get, HttpCode, Param, Post, Put, Query, Req, Res } from '@nestjs/common';
import type { FastifyReply, FastifyRequest } from 'fastify';
import type { UserActor } from '../auth/actor.js';
import { requestContext } from '../auth/auth.controller.js';
import { CurrentActor, RequirePermission } from '../auth/decorators.js';
import { parseId } from '../common/chung.js';
import { IdempotencyService } from '../common/idempotency.service.js';
import { parseBody } from '../common/problem.js';
import { requireIfMatch, setETag } from '../common/version.js';
import { guiPdf } from '../sales/quotes.controller.js';
import {
  DoiChieuService,
  LedgerQuery,
  ReconBulkBody,
  ReconCreateBody,
  ReconListQuery,
  ReconPreviewBody,
  ReconResolveBody,
  ReconSendBody,
} from './doi-chieu.service.js';
import {
  ExtensionApproveBody,
  ExtensionCreateBody,
  ExtensionListQuery,
  ExtensionRejectBody,
  GiaHanService,
} from './gia-han.service.js';
import { DunningConfigBody, DunningLogBody, NhacNoService, QueueQuery } from './nhac-no.service.js';
import {
  RiskConfigBody,
  RiskDecideBody,
  RiskListQuery,
  RiskNoticeBody,
  RiskOpenBody,
  RiskProposeBody,
  RiskResultBody,
  RiskRestoreBody,
  RuiRoService,
} from './rui-ro.service.js';

const etag = (reply: FastifyReply, out: unknown) => {
  const v = (out as { version?: number }).version;
  if (typeof v === 'number') setETag(reply, v);
};

/** Sổ chi tiết và biên bản đối chiếu công nợ (Q10, Q12). */
@Controller()
export class DoiChieuController {
  constructor(
    private readonly dc: DoiChieuService,
    private readonly idempotency: IdempotencyService,
  ) {}

  @Get('customers/:id/ledger')
  @RequirePermission('CN_XEM')
  ledger(@CurrentActor() actor: UserActor, @Param('id') id: string, @Query() query: unknown) {
    return this.dc.ledger(actor, parseId(id), parseBody(LedgerQuery, query));
  }

  /** Xem trước chỉ tính, không ghi. */
  @Post('reconciliations::preview')
  @HttpCode(200)
  @RequirePermission('CN_XEM')
  preview(@CurrentActor() actor: UserActor, @Body() body: unknown) {
    return this.dc.preview(actor, parseBody(ReconPreviewBody, body));
  }

  @Get('reconciliations')
  @RequirePermission('CN_XEM')
  list(@CurrentActor() actor: UserActor, @Query() query: unknown) {
    return this.dc.list(actor, parseBody(ReconListQuery, query));
  }

  @Get('reconciliations/:id')
  @RequirePermission('CN_XEM')
  async get(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const out = await this.dc.get(actor, parseId(id));
    etag(reply, out);
    return out;
  }

  @Get('reconciliations/:id/pdf')
  @RequirePermission('CN_XEM')
  async pdf(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    return guiPdf(reply, await this.dc.pdf(actor, parseId(id)));
  }

  @Post('reconciliations')
  @RequirePermission('CN_LAP')
  async create(
    @CurrentActor() actor: UserActor,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const input = parseBody(ReconCreateBody, body);
    const out = await this.idempotency.execute({
      actor,
      req,
      reply,
      status: 201,
      run: (tx) => this.dc.create(tx, actor, input, requestContext(req)),
    });
    etag(reply, out);
    return out;
  }

  /** Lập biên bản nháp cho nhiều khách; kết quả từng khách (một khách lỗi không hỏng khách khác). */
  @Post('reconciliations::bulk')
  @HttpCode(200)
  @RequirePermission('CN_LAP')
  bulk(
    @CurrentActor() actor: UserActor,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const input = parseBody(ReconBulkBody, body);
    return this.idempotency.execute({
      actor,
      req,
      reply,
      status: 200,
      run: (tx) => this.dc.taoHangLoat(tx, actor, input, requestContext(req)),
    });
  }

  @Post('reconciliations/:id([^:/]+)::send')
  @HttpCode(200)
  @RequirePermission('CN_LAP')
  async send(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const dcId = parseId(id);
    const version = requireIfMatch(req);
    const input = parseBody(ReconSendBody, body ?? {});
    const out = this.dc.noiDungGui(
      await this.idempotency.execute({
        actor,
        req,
        reply,
        status: 200,
        run: (tx) => this.dc.send(tx, actor, dcId, version, input, requestContext(req)),
      }),
    );
    etag(reply, out.doi_chieu);
    return out;
  }

  @Post('reconciliations/:id([^:/]+)::resolve')
  @HttpCode(200)
  @RequirePermission('CN_LAP')
  async resolve(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const dcId = parseId(id);
    const version = requireIfMatch(req);
    const input = parseBody(ReconResolveBody, body);
    const out = await this.idempotency.execute({
      actor,
      req,
      reply,
      status: 200,
      run: (tx) => this.dc.resolve(tx, actor, dcId, version, input, requestContext(req)),
    });
    etag(reply, out);
    return out;
  }
}

/** Nhắc nợ và cấu hình nhắc nợ (Q14). */
@Controller()
export class NhacNoController {
  constructor(
    private readonly nhacNo: NhacNoService,
    private readonly idempotency: IdempotencyService,
  ) {}

  @Get('dunning/queue')
  @RequirePermission('CN_XEM')
  queue(@CurrentActor() actor: UserActor, @Query() query: unknown) {
    return this.nhacNo.queue(actor, parseBody(QueueQuery, query));
  }

  @Get('customers/:id/dunning-log')
  @RequirePermission('CN_XEM')
  history(@CurrentActor() actor: UserActor, @Param('id') id: string) {
    return this.nhacNo.history(actor, parseId(id));
  }

  @Post('customers/:id([^:/]+)/dunning::send')
  @HttpCode(200)
  @RequirePermission('CN_THU')
  send(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const khachId = parseId(id);
    return this.idempotency.execute({
      actor,
      req,
      reply,
      status: 200,
      run: (tx) => this.nhacNo.guiTay(tx, actor, khachId, requestContext(req)),
    });
  }

  @Post('customers/:id/dunning-log')
  @RequirePermission('CN_THU')
  log(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const khachId = parseId(id);
    const input = parseBody(DunningLogBody, body);
    return this.idempotency.execute({
      actor,
      req,
      reply,
      status: 201,
      run: (tx) => this.nhacNo.ghiNhatKy(tx, actor, khachId, input, requestContext(req)),
    });
  }

  @Get('settings/dunning')
  @RequirePermission('CAIDAT')
  config(@CurrentActor() actor: UserActor) {
    return this.nhacNo.cauHinh(actor);
  }

  /** PUT thay cả cấu hình, tự lặp lại an toàn nên không cần Idempotency-Key. */
  @Put('settings/dunning')
  @RequirePermission('CAIDAT')
  saveConfig(@CurrentActor() actor: UserActor, @Body() body: unknown, @Req() req: FastifyRequest) {
    return this.nhacNo.luuCauHinh(actor, parseBody(DunningConfigBody, body), requestContext(req));
  }
}

/** Đề nghị gia hạn thanh toán. */
@Controller('payment-extensions')
export class GiaHanController {
  constructor(
    private readonly gh: GiaHanService,
    private readonly idempotency: IdempotencyService,
  ) {}

  @Get()
  @RequirePermission('CN_XEM')
  list(@CurrentActor() actor: UserActor, @Query() query: unknown) {
    return this.gh.list(actor, parseBody(ExtensionListQuery, query));
  }

  @Get(':id')
  @RequirePermission('CN_XEM')
  async get(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const out = await this.gh.get(actor, parseId(id));
    etag(reply, out);
    return out;
  }

  @Post()
  @RequirePermission('CN_XEM')
  async create(
    @CurrentActor() actor: UserActor,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const input = parseBody(ExtensionCreateBody, body);
    const out = await this.idempotency.execute({
      actor,
      req,
      reply,
      status: 201,
      run: (tx) => this.gh.create(tx, actor, input, requestContext(req)),
    });
    etag(reply, out);
    return out;
  }

  @Post(':id([^:/]+)::approve')
  @HttpCode(200)
  @RequirePermission('CN_XEM')
  async approve(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const ghId = parseId(id);
    const version = requireIfMatch(req);
    const input = parseBody(ExtensionApproveBody, body ?? {});
    const out = await this.idempotency.execute({
      actor,
      req,
      reply,
      status: 200,
      run: (tx) =>
        this.gh.quyetDinh(tx, actor, ghId, version, true, input.y_kien, requestContext(req)),
    });
    etag(reply, out);
    return out;
  }

  @Post(':id([^:/]+)::reject')
  @HttpCode(200)
  @RequirePermission('CN_XEM')
  async reject(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const ghId = parseId(id);
    const version = requireIfMatch(req);
    const input = parseBody(ExtensionRejectBody, body);
    const out = await this.idempotency.execute({
      actor,
      req,
      reply,
      status: 200,
      run: (tx) =>
        this.gh.quyetDinh(tx, actor, ghId, version, false, input.y_kien, requestContext(req)),
    });
    etag(reply, out);
    return out;
  }

  @Post(':id([^:/]+)::cancel')
  @HttpCode(200)
  @RequirePermission('CN_XEM')
  async cancel(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const ghId = parseId(id);
    const version = requireIfMatch(req);
    const out = await this.idempotency.execute({
      actor,
      req,
      reply,
      status: 200,
      run: (tx) => this.gh.huy(tx, actor, ghId, version, requestContext(req)),
    });
    etag(reply, out);
    return out;
  }
}

/** Khách rủi ro nợ phí (Q16). */
@Controller()
export class RuiRoController {
  constructor(
    private readonly rr: RuiRoService,
    private readonly idempotency: IdempotencyService,
  ) {}

  @Get('debt-risk')
  @RequirePermission('CN_XEM')
  list(@CurrentActor() actor: UserActor, @Query() query: unknown) {
    return this.rr.list(actor, parseBody(RiskListQuery, query));
  }

  @Get('debt-risk/:id')
  @RequirePermission('CN_XEM')
  async get(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const out = await this.rr.get(actor, parseId(id));
    etag(reply, out);
    return out;
  }

  @Post('debt-risk')
  @RequirePermission('CN_THU')
  async open(
    @CurrentActor() actor: UserActor,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const input = parseBody(RiskOpenBody, body);
    const out = await this.idempotency.execute({
      actor,
      req,
      reply,
      status: 201,
      run: (tx) => this.rr.mo(tx, actor, input.khach_hang_id, requestContext(req)),
    });
    etag(reply, out);
    return out;
  }

  @Post('debt-risk/:id([^:/]+)::notice')
  @HttpCode(200)
  @RequirePermission('CN_THU')
  notice(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const rrId = parseId(id);
    const input = parseBody(RiskNoticeBody, body);
    return this.idempotency.execute({
      actor,
      req,
      reply,
      status: 200,
      run: (tx) => this.rr.thongBao(tx, actor, rrId, input, requestContext(req)),
    });
  }

  @Post('debt-risk/:id([^:/]+)::result')
  @HttpCode(200)
  @RequirePermission('CN_THU')
  async result(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const rrId = parseId(id);
    const version = requireIfMatch(req);
    const input = parseBody(RiskResultBody, body);
    const out = await this.idempotency.execute({
      actor,
      req,
      reply,
      status: 200,
      run: (tx) => this.rr.ketQua(tx, actor, rrId, version, input, requestContext(req)),
    });
    etag(reply, out);
    return out;
  }

  @Post('debt-risk/:id([^:/]+)::propose-suspension')
  @HttpCode(200)
  @RequirePermission('CN_LAP')
  async propose(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const rrId = parseId(id);
    const version = requireIfMatch(req);
    const input = parseBody(RiskProposeBody, body);
    const out = await this.idempotency.execute({
      actor,
      req,
      reply,
      status: 200,
      run: (tx) => this.rr.deXuatTamNgung(tx, actor, rrId, version, input, requestContext(req)),
    });
    etag(reply, out);
    return out;
  }

  @Post('debt-risk/:id([^:/]+)::decide-suspension')
  @HttpCode(200)
  @RequirePermission('CN_DUYET')
  async decide(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const rrId = parseId(id);
    const version = requireIfMatch(req);
    const input = parseBody(RiskDecideBody, body);
    const out = await this.idempotency.execute({
      actor,
      req,
      reply,
      status: 200,
      run: (tx) => this.rr.quyetDinhTamNgung(tx, actor, rrId, version, input, requestContext(req)),
    });
    etag(reply, out.ho_so);
    return out;
  }

  @Post('debt-risk/:id([^:/]+)::restore')
  @HttpCode(200)
  @RequirePermission('CN_DUYET')
  async restore(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const rrId = parseId(id);
    const version = requireIfMatch(req);
    const input = parseBody(RiskRestoreBody, body ?? {});
    const out = await this.idempotency.execute({
      actor,
      req,
      reply,
      status: 200,
      run: (tx) => this.rr.khoiPhuc(tx, actor, rrId, version, input, requestContext(req)),
    });
    etag(reply, out);
    return out;
  }

  @Get('settings/debt-risk')
  @RequirePermission('CAIDAT')
  config(@CurrentActor() actor: UserActor) {
    return this.rr.cauHinh(actor);
  }

  @Put('settings/debt-risk')
  @RequirePermission('CAIDAT')
  saveConfig(@CurrentActor() actor: UserActor, @Body() body: unknown, @Req() req: FastifyRequest) {
    return this.rr.luuCauHinh(actor, parseBody(RiskConfigBody, body), requestContext(req));
  }
}
