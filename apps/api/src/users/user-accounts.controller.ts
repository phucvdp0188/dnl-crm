import { Body, Controller, Get, Param, Patch, Post, Put, Query, Req, Res } from '@nestjs/common';
import type { FastifyReply, FastifyRequest } from 'fastify';
import type { UserActor } from '../auth/actor.js';
import { requestContext } from '../auth/auth.controller.js';
import { CurrentActor, RequirePermission } from '../auth/decorators.js';
import { LoginThrottleService } from '../auth/login-throttle.service.js';
import { parseId } from '../common/chung.js';
import { chiNhanVien } from '../common/du-lieu.js';
import { IdempotencyService } from '../common/idempotency.service.js';
import { parseBody } from '../common/problem.js';
import { requireIfMatch, setETag } from '../common/version.js';
import {
  AccountQuery,
  anMatKhau,
  CreateBody,
  PermissionBody,
  UpdateBody,
  UserAccountsService,
} from './user-accounts.service.js';

/**
 * Tài khoản đăng nhập (ND_QL). Khác `GET /v1/users` (danh bạ cho ô chọn, mọi nhân viên).
 * ND_QL thấy mọi tài khoản như hệ cũ (`TABLE_ACL.NguoiDung`), không lọc theo phạm vi.
 */
@Controller('user-accounts')
@RequirePermission('ND_QL')
export class UserAccountsController {
  constructor(
    private readonly accounts: UserAccountsService,
    private readonly idempotency: IdempotencyService,
    private readonly throttle: LoginThrottleService,
  ) {}

  @Get()
  list(@CurrentActor() actor: UserActor, @Query() query: unknown) {
    chiNhanVien(actor);
    return this.accounts.list(parseBody(AccountQuery, query));
  }

  @Get(':id')
  async get(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    chiNhanVien(actor);
    const out = await this.accounts.get(parseId(id));
    setETag(reply, out.version);
    return out;
  }

  @Get(':id/permissions')
  permissions(@CurrentActor() actor: UserActor, @Param('id') id: string) {
    chiNhanVien(actor);
    return this.accounts.permissions(actor, parseId(id));
  }

  @Put(':id/permissions/:ma')
  setPermission(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Param('ma') ma: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
  ) {
    chiNhanVien(actor);
    const { hieu_luc } = parseBody(PermissionBody, body);
    return this.accounts.setPermission(actor, parseId(id), ma, hieu_luc, requestContext(req));
  }

  @Post()
  async create(
    @CurrentActor() actor: UserActor,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    chiNhanVien(actor);
    const input = parseBody(CreateBody, body);
    const out = await this.idempotency.execute({
      actor,
      req,
      reply,
      status: 201,
      run: (tx) => this.accounts.create(tx, actor, input, requestContext(req)),
      stored: anMatKhau,
    });
    // Có mật khẩu tạm: không để trình duyệt hay proxy giữ lại.
    void reply.header('cache-control', 'no-store');
    setETag(reply, out.user.version);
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
    chiNhanVien(actor);
    const out = await this.accounts.update(
      actor,
      parseId(id),
      requireIfMatch(req),
      parseBody(UpdateBody, body),
      requestContext(req),
    );
    setETag(reply, out.version);
    return out;
  }

  @Post(':id([^:/]+)::lock')
  async lock(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    chiNhanVien(actor);
    const uid = parseId(id);
    const out = await this.idempotency.execute({
      actor,
      req,
      reply,
      status: 200,
      run: (tx) => this.accounts.lock(tx, actor, uid, requestContext(req)),
    });
    setETag(reply, out.version);
    return out;
  }

  @Post(':id([^:/]+)::unlock')
  async unlock(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    chiNhanVien(actor);
    const uid = parseId(id);
    const out = await this.idempotency.execute({
      actor,
      req,
      reply,
      status: 200,
      run: (tx) => this.accounts.unlock(tx, actor, uid, requestContext(req)),
    });
    // Sau khi transaction xong: mở khóa thì xóa luôn khóa tạm do nhập sai.
    await this.throttle.clear(out.username);
    setETag(reply, out.version);
    return out;
  }

  @Post(':id([^:/]+)::reset-password')
  async resetPassword(
    @CurrentActor() actor: UserActor,
    @Param('id') id: string,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    chiNhanVien(actor);
    const uid = parseId(id);
    const out = await this.idempotency.execute({
      actor,
      req,
      reply,
      status: 200,
      run: (tx) => this.accounts.resetPassword(tx, actor, uid, requestContext(req)),
      stored: anMatKhau,
    });
    await this.throttle.clear(out.user.username);
    // Có mật khẩu tạm: không để trình duyệt hay proxy giữ lại.
    void reply.header('cache-control', 'no-store');
    setETag(reply, out.user.version);
    return out;
  }
}
