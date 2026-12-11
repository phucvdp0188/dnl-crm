import { Body, Controller, Get, Param, Patch, Post, Query, Req, Res } from '@nestjs/common';
import type { FastifyReply, FastifyRequest } from 'fastify';
import type { RequestContext } from '../audit/audit.service.js';
import type { UserActor } from '../auth/actor.js';
import { requestContext } from '../auth/auth.controller.js';
import { CurrentActor, RequirePermission } from '../auth/decorators.js';
import { parseId } from '../common/chung.js';
import { IdempotencyService } from '../common/idempotency.service.js';
import { parseBody } from '../common/problem.js';
import { requireIfMatch, setETag } from '../common/version.js';
import type { DbOrTx } from '../db/client.js';
import {
  BaoCaoService,
  ReportApproveBody,
  ReportAuthorityResultBody,
  ReportConfirmBody,
  ReportCreateBody,
  ReportCustomerDecisionBody,
  ReportFileBody,
  ReportPatchBody,
  ReportQuery,
  ReportResolveBody,
  ReportReturnBody,
  ReportSendResultBody,
  ReportSubmitBody,
} from './bao-cao.service.js';

type Lenh<T> = (tx: DbOrTx, id: string, version: number, ctx: RequestContext) => Promise<T>;

/**
 * Báo cáo thuế (S7-M2 lát e). Quyền chi tiết theo cấp (`BC_DUYET1` / `BC_DUYET2`) kiểm trong
 * `@dnl/domain` vì cấp phụ thuộc trạng thái phiếu; route chỉ khai quyền tối thiểu.
 */
@Controller('reports')
export class ReportsController {
  constructor(
    private readonly baoCao: BaoCaoService,
    private readonly idempotency: IdempotencyService,
  ) {}

  /** Lệnh đổi trạng thái: Idempotency-Key + If-Match, trả ETag theo version phiếu. */
  private async lenh<T extends object>(
    actor: UserActor,
    id: string,
    req: FastifyRequest,
    reply: FastifyReply,
    run: Lenh<T>,
  ): Promise<T> {
    const reportId = parseId(id);
    const version = requireIfMatch(req);
    const out = await this.idempotency.execute({
      actor,
      req,
      reply,
      status: 200,
      run: (tx) => run(tx, reportId, version, requestContext(req)),
    });
    const v = ('bao_cao' in out ? out.bao_cao : out) as { version: number };
    setETag(reply, v.version);
    return out;
  }

  @Get()
  @RequirePermission('KH_XEM')
  list(@CurrentActor() actor: UserActor, @Query() query: unknown) {
    return this.baoCao.list(actor, parseBody(ReportQuery, query));
  }

  @Get(':id')
  @RequirePermission('KH_XEM')
  async get(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const out = await this.baoCao.get(actor, parseId(id));
    setETag(reply, out.version);
    return out;
  }

  @Post()
  @RequirePermission('BC_LAP')
  async create(
    @CurrentActor() actor: UserActor,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const input = parseBody(ReportCreateBody, body);
    const out = await this.idempotency.execute({
      actor,
      req,
      reply,
      status: 201,
      run: (tx) => this.baoCao.create(tx, actor, input, requestContext(req)),
    });
    setETag(reply, out.version);
    return out;
  }

  @Patch(':id')
  @RequirePermission('BC_LAP')
  async update(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const out = await this.baoCao.update(
      actor,
      parseId(id),
      requireIfMatch(req),
      parseBody(ReportPatchBody, body),
      requestContext(req),
    );
    setETag(reply, out.version);
    return out;
  }

  @Post(':id([^:/]+)::submit')
  @RequirePermission('BC_LAP')
  submit(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const input = parseBody(ReportSubmitBody, body ?? {});
    return this.lenh(actor, id, req, reply, (tx, i, v, ctx) =>
      this.baoCao.submit(tx, actor, i, v, input, ctx),
    );
  }

  /** `BC_DUYET1` hoặc `BC_DUYET2` theo cấp đang chờ (kiểm trong domain). */
  @Post(':id([^:/]+)::approve')
  @RequirePermission('KH_XEM')
  approve(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const input = parseBody(ReportApproveBody, body ?? {});
    return this.lenh(actor, id, req, reply, (tx, i, v, ctx) =>
      this.baoCao.approve(tx, actor, i, v, input, ctx),
    );
  }

  @Post(':id([^:/]+)::return')
  @RequirePermission('KH_XEM')
  returnReport(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const input = parseBody(ReportReturnBody, body);
    return this.lenh(actor, id, req, reply, (tx, i, v, ctx) =>
      this.baoCao.returnReport(tx, actor, i, v, input, ctx),
    );
  }

  @Post(':id/requests/:requestId([^:/]+)::resolve')
  @RequirePermission('BC_LAP')
  resolve(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Param('requestId') requestId: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const yc = parseId(requestId);
    const input = parseBody(ReportResolveBody, body);
    return this.lenh(actor, id, req, reply, (tx, i, v, ctx) =>
      this.baoCao.resolve(tx, actor, i, yc, v, input, ctx),
    );
  }

  @Post(':id([^:/]+)::send-customer')
  @RequirePermission('BC_LAP')
  async sendCustomer(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const out = await this.lenh(actor, id, req, reply, (tx, i, v, ctx) =>
      this.baoCao.sendCustomer(tx, actor, i, v, ctx),
    );
    return this.baoCao.noiDungGuiKhach(out);
  }

  @Post(':id([^:/]+)::customer-decision')
  @RequirePermission('BC_LAP')
  customerDecision(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const input = parseBody(ReportCustomerDecisionBody, body);
    return this.lenh(actor, id, req, reply, (tx, i, v, ctx) =>
      this.baoCao.customerDecision(tx, actor, i, v, input, ctx),
    );
  }

  @Post(':id([^:/]+)::file')
  @RequirePermission('BC_LAP')
  file(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const input = parseBody(ReportFileBody, body ?? {});
    return this.lenh(actor, id, req, reply, (tx, i, v, ctx) =>
      this.baoCao.file(tx, actor, i, v, input, ctx),
    );
  }

  @Post(':id([^:/]+)::authority-result')
  @RequirePermission('BC_LAP')
  authorityResult(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const input = parseBody(ReportAuthorityResultBody, body);
    return this.lenh(actor, id, req, reply, (tx, i, v, ctx) =>
      this.baoCao.authorityResult(tx, actor, i, v, input, ctx),
    );
  }

  @Post(':id([^:/]+)::confirm')
  @RequirePermission('BC_XACNHAN')
  confirm(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const input = parseBody(ReportConfirmBody, body ?? {});
    return this.lenh(actor, id, req, reply, (tx, i, v, ctx) =>
      this.baoCao.confirm(tx, actor, i, v, input, ctx),
    );
  }

  @Post(':id([^:/]+)::send-result')
  @RequirePermission('BC_LAP')
  sendResult(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const input = parseBody(ReportSendResultBody, body);
    return this.lenh(actor, id, req, reply, (tx, i, v, ctx) =>
      this.baoCao.sendResult(tx, actor, i, v, input, ctx),
    );
  }
}
