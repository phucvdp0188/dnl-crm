import { Body, Controller, Get, Param, Patch, Post, Query, Req, Res } from '@nestjs/common';
import type { FastifyReply, FastifyRequest } from 'fastify';
import type { UserActor } from '../auth/actor.js';
import { requestContext } from '../auth/auth.controller.js';
import { CurrentActor, RequirePermission } from '../auth/decorators.js';
import { parseId } from '../common/chung.js';
import { IdempotencyService } from '../common/idempotency.service.js';
import { parseBody } from '../common/problem.js';
import { requireIfMatch, setETag } from '../common/version.js';
import { AcceptBody, AcceptService } from './accept.service.js';
import { ContractsService } from './contracts.service.js';
import {
  OrderContractBody,
  OrderCreateBody,
  OrderPatchBody,
  OrderQuery,
  OrdersService,
  OrderStatusBody,
  PaymentBody,
  RefundBody,
  SupplierCollectedBody,
} from './orders.service.js';

@Controller()
export class OrdersController {
  constructor(
    private readonly orders: OrdersService,
    private readonly accepts: AcceptService,
    private readonly contracts: ContractsService,
    private readonly idempotency: IdempotencyService,
  ) {}

  /** Tạo khách (nếu chưa có), dịch vụ định kỳ, đơn hàng, hợp đồng Nháp trong một transaction. */
  @Post('quotes/:id([^:/]+)::accept')
  @RequirePermission('HD_SUA')
  async accept(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const quoteId = parseId(id);
    const version = requireIfMatch(req);
    const input = parseBody(AcceptBody, body);
    const out = await this.idempotency.execute({
      actor,
      req,
      reply,
      status: 200,
      run: (tx) => this.accepts.accept(tx, actor, quoteId, version, input, requestContext(req)),
    });
    setETag(reply, out.bao_gia.version);
    return out;
  }

  @Get('orders')
  @RequirePermission('DH_XEM')
  list(@CurrentActor() actor: UserActor, @Query() query: unknown) {
    return this.orders.list(actor, parseBody(OrderQuery, query));
  }

  @Get('orders/:id')
  @RequirePermission('DH_XEM')
  async get(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const out = await this.orders.get(actor, parseId(id));
    setETag(reply, out.version);
    return out;
  }

  @Post('orders')
  @RequirePermission('DH_SUA')
  async create(
    @CurrentActor() actor: UserActor,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const input = parseBody(OrderCreateBody, body);
    const out = await this.idempotency.execute({
      actor,
      req,
      reply,
      status: 201,
      run: (tx) => this.orders.create(tx, actor, input, requestContext(req)),
    });
    setETag(reply, out.version);
    return out;
  }

  @Patch('orders/:id')
  @RequirePermission('DH_SUA')
  async update(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const out = await this.orders.update(
      actor,
      parseId(id),
      requireIfMatch(req),
      parseBody(OrderPatchBody, body),
      requestContext(req),
    );
    setETag(reply, out.version);
    return out;
  }

  @Post('orders/:id([^:/]+)::move-status')
  @RequirePermission('DH_SUA')
  async moveStatus(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const orderId = parseId(id);
    const version = requireIfMatch(req);
    const input = parseBody(OrderStatusBody, body);
    const out = await this.idempotency.execute({
      actor,
      req,
      reply,
      status: 200,
      run: (tx) => this.orders.moveStatus(tx, actor, orderId, version, input, requestContext(req)),
    });
    setETag(reply, out.version);
    return out;
  }

  /** Thu tiền: Idempotency-Key bắt buộc, không cần If-Match. */
  @Post('orders/:id/payments')
  @RequirePermission('DH_SUA', 'CN_THU')
  async pay(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const orderId = parseId(id);
    const input = parseBody(PaymentBody, body);
    const out = await this.idempotency.execute({
      actor,
      req,
      reply,
      status: 201,
      run: (tx) => this.orders.pay(tx, actor, orderId, input, requestContext(req)),
    });
    setETag(reply, out.don_hang.version);
    return out;
  }

  @Post('orders/:id([^:/]+)::refund')
  @RequirePermission('DT_QL')
  async refund(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const orderId = parseId(id);
    const input = parseBody(RefundBody, body);
    const out = await this.idempotency.execute({
      actor,
      req,
      reply,
      status: 201,
      run: (tx) => this.orders.refund(tx, actor, orderId, input, requestContext(req)),
    });
    setETag(reply, out.don_hang.version);
    return out;
  }

  /** NCC xác nhận khách đã trả cho dòng NCC thu trực tiếp; `ngay: null` là bỏ xác nhận. */
  @Post('orders/:id/lines/:lineId([^:/]+)::confirm-supplier-collected')
  @RequirePermission('DH_SUA')
  async confirmSupplierCollected(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Param('lineId') lineId: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const orderId = parseId(id);
    const dong = parseId(lineId);
    const input = parseBody(SupplierCollectedBody, body);
    const out = await this.idempotency.execute({
      actor,
      req,
      reply,
      status: 200,
      run: (tx) =>
        this.orders.confirmSupplierCollected(tx, actor, orderId, dong, input, requestContext(req)),
    });
    setETag(reply, out.version as number);
    return out;
  }

  /** Đơn đã có hợp đồng thì trả hợp đồng đó. */
  @Post('orders/:id([^:/]+)::create-contract')
  @RequirePermission('DH_XEM', 'HD_SUA')
  async createContract(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const orderId = parseId(id);
    const input = parseBody(OrderContractBody, body);
    const out = await this.idempotency.execute({
      actor,
      req,
      reply,
      status: 200,
      run: async (tx) => {
        const r = await this.orders.createContract(tx, actor, orderId, input, requestContext(req));
        return { ...(await this.contracts.vuaTao(tx, r.hop_dong_id)), da_co: r.da_co };
      },
    });
    setETag(reply, out.version);
    return out;
  }
}
