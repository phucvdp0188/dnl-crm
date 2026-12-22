import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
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
import { CurrentActor, RequirePermission } from '../auth/decorators.js';
import { parseId } from '../common/chung.js';
import { IdempotencyService } from '../common/idempotency.service.js';
import { parseBody } from '../common/problem.js';
import { requireIfMatch, setETag } from '../common/version.js';
import {
  AdjustBody,
  CongNoGhiService,
  GenerateBody,
  GenerateRangeBody,
  ReceivablePaymentBody,
  RecalculateBody,
} from './cong-no-ghi.service.js';
import { FeeTierPutBody, FeeTierQuery, FeeTiersService, MaDvParam } from './fee-tiers.service.js';
import {
  MarkNoInvoiceBody,
  MissingInvoiceQuery,
  MonthlyInvoiceCreateBody,
  MonthlyInvoicePatchBody,
  MonthlyInvoiceQuery,
  MonthlyInvoicesService,
} from './monthly-invoices.service.js';
import { ReceivableQuery, ReceivablesService } from './receivables.service.js';

/** Công nợ phải thu (`/v1/receivables`, ADR-007). */
@Controller('receivables')
export class ReceivablesController {
  constructor(private readonly receivables: ReceivablesService) {}

  @Get()
  @RequirePermission('CN_XEM')
  list(@CurrentActor() actor: UserActor, @Query() query: unknown) {
    return this.receivables.list(actor, parseBody(ReceivableQuery, query));
  }

  @Get(':id')
  @RequirePermission('CN_XEM')
  async get(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const out = await this.receivables.get(actor, parseId(id));
    setETag(reply, out.version!);
    return out;
  }
}

/** Hóa đơn phát sinh tháng: đọc như hồ sơ khách (`KH_XEM`), ghi `HS_SUA` (`TABLE_ACL.HoaDonThang`). */
@Controller('monthly-invoices')
export class MonthlyInvoicesController {
  constructor(
    private readonly invoices: MonthlyInvoicesService,
    private readonly idempotency: IdempotencyService,
  ) {}

  @Get()
  @RequirePermission('KH_XEM')
  list(@CurrentActor() actor: UserActor, @Query() query: unknown) {
    return this.invoices.list(actor, parseBody(MonthlyInvoiceQuery, query));
  }

  @Get('missing')
  @RequirePermission('KH_XEM')
  missing(@CurrentActor() actor: UserActor, @Query() query: unknown) {
    return this.invoices.missing(actor, parseBody(MissingInvoiceQuery, query).ky);
  }

  @Post()
  @RequirePermission('HS_SUA')
  async create(
    @CurrentActor() actor: UserActor,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const input = parseBody(MonthlyInvoiceCreateBody, body);
    const out = await this.idempotency.execute({
      actor,
      req,
      reply,
      status: 201,
      run: (tx) => this.invoices.create(tx, actor, input, requestContext(req)),
    });
    setETag(reply, out.hoa_don_thang!.version);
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
    const out = await this.invoices.update(
      actor,
      parseId(id),
      requireIfMatch(req),
      parseBody(MonthlyInvoicePatchBody, body),
      requestContext(req),
    );
    setETag(reply, out.hoa_don_thang!.version);
    return out;
  }

  @Delete(':id')
  @RequirePermission('HS_SUA')
  remove(@CurrentActor() actor: UserActor, @Param('id') id: string, @Req() req: FastifyRequest) {
    return this.invoices.remove(actor, parseId(id), requireIfMatch(req), requestContext(req));
  }
}

/** `POST /v1/monthly-invoices:mark-none` (đường dẫn dạng `:hành-động` không ghép được vào tiền tố trên). */
@Controller()
export class MonthlyInvoiceActionsController {
  constructor(
    private readonly invoices: MonthlyInvoicesService,
    private readonly idempotency: IdempotencyService,
  ) {}

  @Post('monthly-invoices::mark-none')
  @HttpCode(200)
  @RequirePermission('HS_SUA')
  markNone(
    @CurrentActor() actor: UserActor,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const input = parseBody(MarkNoInvoiceBody, body);
    return this.idempotency.execute({
      actor,
      req,
      reply,
      status: 200,
      run: (tx) => this.invoices.markNone(tx, actor, input, requestContext(req)),
    });
  }
}

/** Bậc thang: đọc cho người xem công nợ, sửa cần `CAIDAT` (`TABLE_ACL.CH_BacThang`). */
@Controller('fee-tiers')
export class FeeTiersController {
  constructor(private readonly tiers: FeeTiersService) {}

  @Get()
  @RequirePermission('CN_XEM')
  list(@Query() query: unknown) {
    return this.tiers.list(parseBody(FeeTierQuery, query));
  }

  /** Thay cả nhóm khung; PUT tự lặp lại an toàn nên không cần Idempotency-Key. */
  @Put(':maDv')
  @RequirePermission('CAIDAT')
  async put(
    @CurrentActor() actor: UserActor,
    @Param('maDv') maDv: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
  ) {
    const ma = parseBody(MaDvParam, maDv);
    const input = parseBody(FeeTierPutBody, body);
    return this.tiers.put(actor, ma, input, requestContext(req));
  }
}

/** Ghi công nợ: thu, giảm trừ, lập phí tháng, tính lại (có xem trước). */
@Controller()
export class ReceivableWritesController {
  constructor(
    private readonly ghi: CongNoGhiService,
    private readonly idempotency: IdempotencyService,
  ) {}

  /** Thu tiền: Idempotency-Key bắt buộc, không cần If-Match (như thu tiền đơn hàng). */
  @Post('receivable-payments')
  @RequirePermission('CN_THU')
  pay(
    @CurrentActor() actor: UserActor,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const input = parseBody(ReceivablePaymentBody, body);
    return this.idempotency.execute({
      actor,
      req,
      reply,
      status: 201,
      run: (tx) => this.ghi.pay(tx, actor, input, requestContext(req)),
    });
  }

  @Post('receivables/:id([^:/]+)::adjust')
  @HttpCode(200)
  @RequirePermission('CN_GIAMTRU')
  async adjust(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const cnId = parseId(id);
    const version = requireIfMatch(req);
    const input = parseBody(AdjustBody, body);
    const out = await this.idempotency.execute({
      actor,
      req,
      reply,
      status: 200,
      run: (tx) => this.ghi.adjust(tx, actor, cnId, version, input, requestContext(req)),
    });
    setETag(reply, out.version!);
    return out;
  }

  /** Xem trước chỉ tính, không ghi, nên không cần Idempotency-Key. */
  @Post('receivables::generate')
  @HttpCode(200)
  @RequirePermission('CN_LAP', 'CN_XEM')
  generate(
    @CurrentActor() actor: UserActor,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const input = parseBody(GenerateBody, body);
    const ctx = requestContext(req);
    if (input.xem_truoc) {
      return this.ghi.db.transaction((tx) => this.ghi.generate(tx, actor, input, ctx));
    }
    return this.idempotency.execute({
      actor,
      req,
      reply,
      status: 200,
      run: (tx) => this.ghi.generate(tx, actor, input, ctx),
    });
  }

  /** Lập nhiều tháng (≤ 36) trong một transaction; xem trước không ghi, không cần Idempotency-Key. */
  @Post('receivables::generate-range')
  @HttpCode(200)
  @RequirePermission('CN_LAP', 'CN_XEM')
  generateRange(
    @CurrentActor() actor: UserActor,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const input = parseBody(GenerateRangeBody, body);
    const ctx = requestContext(req);
    if (input.xem_truoc) {
      return this.ghi.db.transaction((tx) => this.ghi.generateRange(tx, actor, input, ctx));
    }
    return this.idempotency.execute({
      actor,
      req,
      reply,
      status: 200,
      run: (tx) => this.ghi.generateRange(tx, actor, input, ctx),
    });
  }

  @Post('receivables::recalculate')
  @HttpCode(200)
  @RequirePermission('CN_LAP', 'CN_XEM')
  recalculate(
    @CurrentActor() actor: UserActor,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const input = parseBody(RecalculateBody, body);
    const ctx = requestContext(req);
    if (input.xem_truoc) {
      return this.ghi.db.transaction((tx) => this.ghi.recalculate(tx, actor, input, ctx));
    }
    return this.idempotency.execute({
      actor,
      req,
      reply,
      status: 200,
      run: (tx) => this.ghi.recalculate(tx, actor, input, ctx),
    });
  }
}
