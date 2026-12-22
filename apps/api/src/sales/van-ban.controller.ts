import { Body, Controller, Get, Param, Patch, Post, Query, Req, Res } from '@nestjs/common';
import type { FastifyReply, FastifyRequest } from 'fastify';
import type { UserActor } from '../auth/actor.js';
import { requestContext } from '../auth/auth.controller.js';
import { CurrentActor, RequirePermission } from '../auth/decorators.js';
import { parseId } from '../common/chung.js';
import { IdempotencyService } from '../common/idempotency.service.js';
import { parseBody } from '../common/problem.js';
import { requireIfMatch, setETag } from '../common/version.js';
import { guiPdf } from './quotes.controller.js';
import {
  AddendumCreateBody,
  DocumentCreateBody,
  DocumentPatchBody,
  DocumentQuery,
  DocumentSignBody,
  VanBanService,
} from './van-ban.service.js';

/** Văn bản sinh từ mẫu và phụ lục hợp đồng: xem `HD_XEM`, ghi `HD_SUA`; phạm vi theo hồ sơ gốc. */
@Controller()
export class VanBanController {
  constructor(
    private readonly vb: VanBanService,
    private readonly idempotency: IdempotencyService,
  ) {}

  @Get('documents')
  @RequirePermission('HD_XEM')
  list(@CurrentActor() actor: UserActor, @Query() query: unknown) {
    return this.vb.list(actor, parseBody(DocumentQuery, query));
  }

  @Post('documents')
  @RequirePermission('HD_SUA')
  async create(
    @CurrentActor() actor: UserActor,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const input = parseBody(DocumentCreateBody, body);
    const out = await this.idempotency.execute({
      actor,
      req,
      reply,
      status: 201,
      run: (tx) => this.vb.create(tx, actor, input, requestContext(req)),
    });
    setETag(reply, out.version);
    return out;
  }

  @Get('documents/:id')
  @RequirePermission('HD_XEM')
  async get(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const out = await this.vb.get(actor, parseId(id));
    setETag(reply, out.version);
    return out;
  }

  @Get('documents/:id/pdf')
  @RequirePermission('HD_XEM')
  async pdf(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    return guiPdf(reply, await this.vb.pdf(actor, parseId(id)));
  }

  @Patch('documents/:id')
  @RequirePermission('HD_SUA')
  async update(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const out = await this.vb.update(
      actor,
      parseId(id),
      requireIfMatch(req),
      parseBody(DocumentPatchBody, body),
      requestContext(req),
    );
    setETag(reply, out.version);
    return out;
  }

  /** Nháp → Đã gửi (chỉ đổi trạng thái; nhân viên gửi file ra ngoài). */
  @Post('documents/:id([^:/]+)::send')
  @RequirePermission('HD_SUA')
  async send(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const docId = parseId(id);
    const version = requireIfMatch(req);
    const out = await this.idempotency.execute({
      actor,
      req,
      reply,
      status: 200,
      run: (tx) => this.vb.send(tx, actor, docId, version, requestContext(req)),
    });
    setETag(reply, out.version);
    return out;
  }

  /** Đã gửi muốn sửa: tạo phiên bản mới, bản cũ thành Thay thế. */
  @Post('documents/:id([^:/]+)::revise')
  @RequirePermission('HD_SUA')
  async revise(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const docId = parseId(id);
    const version = requireIfMatch(req);
    const out = await this.idempotency.execute({
      actor,
      req,
      reply,
      status: 201,
      run: (tx) => this.vb.revise(tx, actor, docId, version, requestContext(req)),
    });
    setETag(reply, out.version);
    return out;
  }

  /** Ký: khóa văn bản. Không có đường mở khóa; đổi nội dung bằng phụ lục. */
  @Post('documents/:id([^:/]+)::sign')
  @RequirePermission('HD_SUA')
  async sign(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const docId = parseId(id);
    const version = requireIfMatch(req);
    const input = parseBody(DocumentSignBody, body ?? {});
    const out = await this.idempotency.execute({
      actor,
      req,
      reply,
      status: 200,
      run: (tx) => this.vb.sign(tx, actor, docId, version, input, requestContext(req)),
    });
    setETag(reply, out.version);
    return out;
  }

  @Get('contracts/:id/addenda')
  @RequirePermission('HD_XEM')
  listPl(@CurrentActor() actor: UserActor, @Param('id') id: string) {
    return this.vb.listPl(actor, parseId(id));
  }

  @Post('contracts/:id/addenda')
  @RequirePermission('HD_SUA')
  async createPl(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const hdId = parseId(id);
    const input = parseBody(AddendumCreateBody, body);
    return this.idempotency.execute({
      actor,
      req,
      reply,
      status: 201,
      run: (tx) => this.vb.createPl(tx, actor, hdId, input, requestContext(req)),
    });
  }

  @Post('addenda/:id([^:/]+)::sign')
  @RequirePermission('HD_SUA')
  async signPl(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const plId = parseId(id);
    const version = requireIfMatch(req);
    const input = parseBody(DocumentSignBody, body ?? {});
    const out = await this.idempotency.execute({
      actor,
      req,
      reply,
      status: 200,
      run: (tx) => this.vb.signPl(tx, actor, plId, version, input, requestContext(req)),
    });
    setETag(reply, out.version);
    return out;
  }
}
