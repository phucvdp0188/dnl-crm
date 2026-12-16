import { Body, Controller, Delete, Get, Param, Patch, Post, Query, Req, Res } from '@nestjs/common';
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
import {
  CustomerContactsService,
  LinkCreateBody,
  LinkUpdateBody,
} from './customer-contacts.service.js';
import {
  CustomerServicesService,
  ServiceCreateBody,
  ServiceUpdateBody,
} from './customer-services.service.js';
import { CustomerBody, CustomerQuery, CustomersService, toCustomer } from './customers.service.js';

@Controller('customers')
export class CustomersController {
  constructor(
    private readonly customers: CustomersService,
    private readonly customer360: Customer360Service,
    private readonly services: CustomerServicesService,
    private readonly contacts: CustomerContactsService,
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

  @Post(':id/services')
  @RequirePermission('KH_SUA')
  async addService(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const khachHangId = parseId(id);
    const input = parseBody(ServiceCreateBody, body);
    const out = await this.idempotency.execute({
      actor,
      req,
      reply,
      status: 201,
      run: (tx) => this.services.create(tx, actor, khachHangId, input, requestContext(req)),
    });
    setETag(reply, out.version);
    return out;
  }

  @Patch(':id/services/:sid')
  @RequirePermission('KH_SUA')
  async updateService(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Param('sid') sid: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const out = await this.services.update(
      actor,
      parseId(id),
      parseId(sid),
      requireIfMatch(req),
      parseBody(ServiceUpdateBody, body),
      requestContext(req),
    );
    setETag(reply, out.version);
    return out;
  }

  // `KH_SUA` hoặc `CO_HOI` kiểm trong service (`lk_canEditKH_`); guard chỉ biết "đủ mọi mã".
  @Post(':id/contacts')
  @RequirePermission('KH_XEM')
  addContact(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const khachHangId = parseId(id);
    const input = parseBody(LinkCreateBody, body);
    return this.idempotency.execute({
      actor,
      req,
      reply,
      status: 201,
      run: (tx) => this.contacts.add(tx, actor, khachHangId, input, requestContext(req)),
    });
  }

  @Patch(':id/contacts/:lienHeId')
  @RequirePermission('KH_XEM')
  updateContact(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Param('lienHeId') lienHeId: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
  ) {
    return this.contacts.update(
      actor,
      parseId(id),
      parseId(lienHeId),
      requireIfMatch(req),
      parseBody(LinkUpdateBody, body),
      requestContext(req),
    );
  }

  @Delete(':id/contacts/:lienHeId')
  @RequirePermission('KH_XEM')
  removeContact(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Param('lienHeId') lienHeId: string,
    @Req() req: FastifyRequest,
  ) {
    return this.contacts.remove(actor, parseId(id), parseId(lienHeId), requestContext(req));
  }
}
