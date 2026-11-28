import { Body, Controller, Get, Param, Patch, Post, Query, Req, Res } from '@nestjs/common';
import type { FastifyReply, FastifyRequest } from 'fastify';
import type { UserActor } from '../auth/actor.js';
import { requestContext } from '../auth/auth.controller.js';
import { CurrentActor, RequirePermission } from '../auth/decorators.js';
import { IdempotencyService } from '../common/idempotency.service.js';
import { parseBody } from '../common/problem.js';
import { requireIfMatch, setETag } from '../common/version.js';
import { sanitize } from '../serialize/sanitize.js';
import { parseId } from '../common/chung.js';
import { Customer360Service } from './customer-360.service.js';
import { CustomerBody, CustomerQuery, CustomersService, toCustomer } from './customers.service.js';

@Controller('customers')
export class CustomersController {
  constructor(
    private readonly customers: CustomersService,
    private readonly customer360: Customer360Service,
    private readonly idempotency: IdempotencyService,
  ) {}

  @Get()
  @RequirePermission('KH_XEM')
  list(@CurrentActor() actor: UserActor, @Query() query: unknown) {
    return this.customers.list(actor, parseBody(CustomerQuery, query));
  }

  @Get(':id')
  @RequirePermission('KH_XEM')
  async get(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const { version, body } = await this.customer360.get(actor, parseId(id));
    setETag(reply, version);
    return body;
  }

  @Post()
  @RequirePermission('KH_SUA')
  async create(
    @CurrentActor() actor: UserActor,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const input = parseBody(CustomerBody, body);
    const out = await this.idempotency.execute({
      actor,
      req,
      reply,
      status: 201,
      run: async (tx) =>
        sanitize(
          actor,
          'khach_hang',
          toCustomer(await this.customers.create(tx, actor, input, requestContext(req))),
        ),
    });
    setETag(reply, out.version!);
    return out;
  }

  @Patch(':id')
  @RequirePermission('KH_SUA')
  async update(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const out = await this.customers.update(
      actor,
      parseId(id),
      requireIfMatch(req),
      parseBody(CustomerBody, body),
      requestContext(req),
    );
    setETag(reply, out.version!);
    return out;
  }
}
