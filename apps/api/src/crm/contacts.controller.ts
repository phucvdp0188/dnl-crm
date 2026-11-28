import { Body, Controller, Get, Param, Patch, Post, Query, Req, Res } from '@nestjs/common';
import type { FastifyReply, FastifyRequest } from 'fastify';
import type { UserActor } from '../auth/actor.js';
import { requestContext } from '../auth/auth.controller.js';
import { CurrentActor, RequirePermission } from '../auth/decorators.js';
import { IdempotencyService } from '../common/idempotency.service.js';
import { parseBody } from '../common/problem.js';
import { requireIfMatch, setETag } from '../common/version.js';
import { parseId } from '../common/chung.js';
import { ContactBody, ContactQuery, ContactsService } from './contacts.service.js';

@Controller('contacts')
@RequirePermission('CO_HOI')
export class ContactsController {
  constructor(
    private readonly contacts: ContactsService,
    private readonly idempotency: IdempotencyService,
  ) {}

  @Get()
  list(@CurrentActor() actor: UserActor, @Query() query: unknown) {
    return this.contacts.list(actor, parseBody(ContactQuery, query));
  }

  @Get(':id')
  async get(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const out = await this.contacts.get(actor, parseId(id));
    setETag(reply, out.lien_he.version);
    return out;
  }

  @Post()
  async create(
    @CurrentActor() actor: UserActor,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const input = parseBody(ContactBody, body);
    const out = await this.idempotency.execute({
      actor,
      req,
      reply,
      status: 201,
      run: (tx) => this.contacts.create(tx, actor, input, requestContext(req)),
    });
    setETag(reply, out.version);
    return out;
  }

  @Patch(':id')
  async update(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const out = await this.contacts.update(
      actor,
      parseId(id),
      requireIfMatch(req),
      parseBody(ContactBody, body),
      requestContext(req),
    );
    setETag(reply, out.version);
    return out;
  }
}
