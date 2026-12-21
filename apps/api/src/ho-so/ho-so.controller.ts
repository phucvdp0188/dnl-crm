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
import { ngay_viet_nam } from '@dnl/domain';
import type { FastifyReply, FastifyRequest } from 'fastify';
import type { UserActor } from '../auth/actor.js';
import { requestContext } from '../auth/auth.controller.js';
import { Authenticated, CurrentActor, RequirePermission } from '../auth/decorators.js';
import { parseId } from '../common/chung.js';
import { IdempotencyService } from '../common/idempotency.service.js';
import { parseBody } from '../common/problem.js';
import { requireIfMatch, setETag } from '../common/version.js';
import { AgencyBody, CoQuanService } from './co-quan.service.js';
import {
  EinvoiceCreateBody,
  EinvoicePatchBody,
  EinvoiceQuery,
  GoiHddtService,
} from './goi-hddt.service.js';
import {
  InsuranceDebtCreateBody,
  InsuranceDebtPatchBody,
  InsuranceDebtQuery,
  NoBaoHiemService,
  NoThueService,
  TaxDebtCreateBody,
  TaxDebtPatchBody,
  TaxDebtQuery,
} from './no.service.js';

/** `raApi` trả bản ghi chung nên `version` là `unknown`. */
const etag = (reply: FastifyReply, out: object) =>
  setETag(reply, (out as { version: number }).version);

/** Nợ thuế (`/v1/tax-debts`). */
@Controller('tax-debts')
export class TaxDebtsController {
  constructor(
    private readonly no: NoThueService,
    private readonly idempotency: IdempotencyService,
  ) {}

  @Get()
  @RequirePermission('KH_XEM')
  list(@CurrentActor() actor: UserActor, @Query() query: unknown) {
    return this.no.list(actor, parseBody(TaxDebtQuery, query), ngay_viet_nam());
  }

  @Get(':id')
  @RequirePermission('KH_XEM')
  async get(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const out = await this.no.get(actor, parseId(id));
    etag(reply, out);
    return out;
  }

  @Post()
  @RequirePermission('HS_SUA')
  async create(
    @CurrentActor() actor: UserActor,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const input = parseBody(TaxDebtCreateBody, body);
    const out = await this.idempotency.execute({
      actor,
      req,
      reply,
      status: 201,
      run: (tx) => this.no.create(tx, actor, input, requestContext(req)),
    });
    etag(reply, out);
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
    const out = await this.no.update(
      actor,
      parseId(id),
      requireIfMatch(req),
      parseBody(TaxDebtPatchBody, body),
      requestContext(req),
    );
    etag(reply, out);
    return out;
  }

  @Delete(':id')
  @HttpCode(204)
  @RequirePermission('HS_SUA')
  remove(@CurrentActor() actor: UserActor, @Param('id') id: string, @Req() req: FastifyRequest) {
    return this.no.remove(actor, parseId(id), requireIfMatch(req), requestContext(req));
  }
}

/** Nợ BHXH, KPCĐ (`/v1/insurance-debts`). */
@Controller('insurance-debts')
export class InsuranceDebtsController {
  constructor(
    private readonly no: NoBaoHiemService,
    private readonly idempotency: IdempotencyService,
  ) {}

  @Get()
  @RequirePermission('KH_XEM')
  list(@CurrentActor() actor: UserActor, @Query() query: unknown) {
    return this.no.list(actor, parseBody(InsuranceDebtQuery, query), ngay_viet_nam());
  }

  @Get(':id')
  @RequirePermission('KH_XEM')
  async get(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const out = await this.no.get(actor, parseId(id));
    etag(reply, out);
    return out;
  }

  @Post()
  @RequirePermission('HS_SUA')
  async create(
    @CurrentActor() actor: UserActor,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const input = parseBody(InsuranceDebtCreateBody, body);
    const out = await this.idempotency.execute({
      actor,
      req,
      reply,
      status: 201,
      run: (tx) => this.no.create(tx, actor, input, requestContext(req)),
    });
    etag(reply, out);
    return out;
  }

  @Post(':id([^:/]+)::carry-forward')
  @HttpCode(200)
  @RequirePermission('HS_SUA')
  carryForward(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    return this.idempotency.execute({
      actor,
      req,
      reply,
      status: 200,
      run: (tx) => this.no.chuyenKy(tx, actor, parseId(id), requestContext(req)),
    });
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
    const out = await this.no.update(
      actor,
      parseId(id),
      requireIfMatch(req),
      parseBody(InsuranceDebtPatchBody, body),
      requestContext(req),
    );
    etag(reply, out);
    return out;
  }

  @Delete(':id')
  @HttpCode(204)
  @RequirePermission('HS_SUA')
  remove(@CurrentActor() actor: UserActor, @Param('id') id: string, @Req() req: FastifyRequest) {
    return this.no.remove(actor, parseId(id), requireIfMatch(req), requestContext(req));
  }
}

/** Gói hóa đơn điện tử (`/v1/einvoice-packages`). */
@Controller('einvoice-packages')
export class EinvoicePackagesController {
  constructor(
    private readonly goi: GoiHddtService,
    private readonly idempotency: IdempotencyService,
  ) {}

  @Get()
  @RequirePermission('KH_XEM')
  list(@CurrentActor() actor: UserActor, @Query() query: unknown) {
    return this.goi.list(actor, parseBody(EinvoiceQuery, query));
  }

  @Get(':id')
  @RequirePermission('KH_XEM')
  async get(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const out = await this.goi.get(actor, parseId(id));
    etag(reply, out);
    return out;
  }

  @Post()
  @RequirePermission('TK_SUA')
  async create(
    @CurrentActor() actor: UserActor,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const input = parseBody(EinvoiceCreateBody, body);
    const out = await this.idempotency.execute({
      actor,
      req,
      reply,
      status: 201,
      run: (tx) => this.goi.create(tx, actor, input, requestContext(req)),
    });
    etag(reply, out);
    return out;
  }

  @Patch(':id')
  @RequirePermission('TK_SUA')
  async update(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const out = await this.goi.update(
      actor,
      parseId(id),
      requireIfMatch(req),
      parseBody(EinvoicePatchBody, body),
      requestContext(req),
    );
    etag(reply, out);
    return out;
  }

  @Delete(':id')
  @HttpCode(204)
  @RequirePermission('TK_SUA')
  remove(@CurrentActor() actor: UserActor, @Param('id') id: string, @Req() req: FastifyRequest) {
    return this.goi.remove(actor, parseId(id), requireIfMatch(req), requestContext(req));
  }
}

/** Cơ quan quản lý của khách. Ghi cần `HS_SUA` hoặc `KH_SUA`, kiểm trong service. */
@Controller()
export class CustomerAgenciesController {
  constructor(
    private readonly coQuan: CoQuanService,
    private readonly idempotency: IdempotencyService,
  ) {}

  @Get('customers/:id/agencies')
  @RequirePermission('KH_XEM')
  list(@CurrentActor() actor: UserActor, @Param('id') id: string) {
    return this.coQuan.list(actor, parseId(id));
  }

  @Post('customers/:id/agencies')
  @Authenticated()
  async create(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const input = parseBody(AgencyBody, body);
    const out = await this.idempotency.execute({
      actor,
      req,
      reply,
      status: 201,
      run: (tx) => this.coQuan.create(tx, actor, parseId(id), input, requestContext(req)),
    });
    etag(reply, out);
    return out;
  }

  @Patch('customer-agencies/:id')
  @Authenticated()
  async update(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const out = await this.coQuan.update(
      actor,
      parseId(id),
      requireIfMatch(req),
      parseBody(AgencyBody, body),
      requestContext(req),
    );
    etag(reply, out);
    return out;
  }

  @Delete('customer-agencies/:id')
  @HttpCode(204)
  @Authenticated()
  remove(@CurrentActor() actor: UserActor, @Param('id') id: string, @Req() req: FastifyRequest) {
    return this.coQuan.remove(actor, parseId(id), requireIfMatch(req), requestContext(req));
  }
}
