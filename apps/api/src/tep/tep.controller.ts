import { Body, Controller, Get, Param, Post, Query, Req, Res } from '@nestjs/common';
import type { FastifyReply, FastifyRequest } from 'fastify';
import type { UserActor } from '../auth/actor.js';
import { requestContext } from '../auth/auth.controller.js';
import { CurrentActor, RequirePermission } from '../auth/decorators.js';
import { parseId } from '../common/chung.js';
import { IdempotencyService } from '../common/idempotency.service.js';
import { parseBody } from '../common/problem.js';
import { FileCreateBody, FileQuery, TepService } from './tep.service.js';

const khongLuu = (reply: FastifyReply) => void reply.header('cache-control', 'private, no-store');

/**
 * File tải lên (ADR-003). Quyền cụ thể (`HS_SUA`, `BC_LAP`, `HD_XEM`, `HD_SUA`) phụ thuộc loại bản ghi
 * nên kiểm trong service; route chỉ khai quyền tối thiểu.
 */
@Controller('files')
@RequirePermission('KH_XEM')
export class FilesController {
  constructor(
    private readonly tep: TepService,
    private readonly idempotency: IdempotencyService,
  ) {}

  @Get()
  list(@CurrentActor() actor: UserActor, @Query() query: unknown) {
    return this.tep.list(actor, parseBody(FileQuery, query));
  }

  /** Khai báo file và nhận URL `PUT`. */
  @Post()
  async create(
    @CurrentActor() actor: UserActor,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const input = parseBody(FileCreateBody, body);
    const file = await this.idempotency.execute({
      actor,
      req,
      reply,
      status: 201,
      run: (tx) => this.tep.create(tx, actor, input, requestContext(req)),
    });
    khongLuu(reply);
    return { file, tai_len: await this.tep.taiLen(actor, file.id) };
  }

  @Post(':id([^:/]+)::complete')
  complete(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const fileId = parseId(id);
    return this.idempotency.execute({
      actor,
      req,
      reply,
      status: 200,
      run: (tx) => this.tep.complete(tx, actor, fileId, requestContext(req)),
    });
  }

  @Get(':id/download-url')
  downloadUrl(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    khongLuu(reply);
    return this.tep.taiVe(actor, parseId(id), requestContext(req));
  }
}
