import { Injectable, type CanActivate, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { MaQuyen } from '@dnl/domain';
import type { FastifyRequest } from 'fastify';
import { ProblemError } from '../common/problem.js';
import { can } from './actor.js';
import { ActorLoader } from './actor-loader.service.js';
import {
  ALLOW_PASSWORD_CHANGE_REQUIRED,
  ALLOW_SUPPLIER,
  AUTHENTICATED,
  PUBLIC,
  REQUIRE_PERMISSIONS,
} from './decorators.js';
import { TokenService } from './token.service.js';

const UNAUTHENTICATED = () =>
  new ProblemError(401, 'unauthenticated', 'Chưa đăng nhập hoặc phiên đã hết hạn.');

function meta<T>(reflector: Reflector, key: string, ctx: ExecutionContext): T | undefined {
  return reflector.getAllAndOverride<T>(key, [ctx.getHandler(), ctx.getClass()]);
}

/**
 * Guard toàn cục thứ nhất: xác thực access token và nạp actor từ DB ở mỗi request,
 * để khóa tài khoản hay đổi mật khẩu có hiệu lực ngay (không chờ token hết 15 phút).
 */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly tokens: TokenService,
    private readonly loader: ActorLoader,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    if (meta<boolean>(this.reflector, PUBLIC, ctx)) return true;
    const req = ctx.switchToHttp().getRequest<FastifyRequest>();
    const header = req.headers.authorization;
    const match = typeof header === 'string' ? /^Bearer ([A-Za-z0-9._-]+)$/.exec(header) : null;
    if (!match) throw UNAUTHENTICATED();
    const claims = await this.tokens.verifyAccess(match[1]!);
    if (!claims) throw UNAUTHENTICATED();
    const actor = await this.loader.loadActive(claims.sub, claims.sv);
    if (!actor) throw UNAUTHENTICATED();

    if (actor.actorType === 'supplier' && !meta<boolean>(this.reflector, ALLOW_SUPPLIER, ctx)) {
      throw new ProblemError(
        403,
        'forbidden',
        'Tài khoản nhà cung cấp không dùng được chức năng này.',
      );
    }
    if (
      actor.mustChangePassword &&
      !meta<boolean>(this.reflector, ALLOW_PASSWORD_CHANGE_REQUIRED, ctx)
    ) {
      throw new ProblemError(
        403,
        'password_change_required',
        'Vui lòng đổi mật khẩu trước khi tiếp tục.',
      );
    }
    req.actor = actor;
    return true;
  }
}

/**
 * Guard toàn cục thứ hai: kiểm mã quyền (`Auth.js:need_`). Admin được kiểm như mọi vai trò.
 * Route không khai báo `@Public`, `@Authenticated` hay `@RequirePermission` bị từ chối (đóng mặc định).
 */
@Injectable()
export class PermissionGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(ctx: ExecutionContext): boolean {
    if (meta<boolean>(this.reflector, PUBLIC, ctx)) return true;
    const actor = ctx.switchToHttp().getRequest<FastifyRequest>().actor;
    if (!actor) throw UNAUTHENTICATED();
    const codes = meta<MaQuyen[]>(this.reflector, REQUIRE_PERMISSIONS, ctx);
    if (codes) {
      const missing = codes.filter((c) => !can(actor, c));
      if (missing.length > 0) {
        throw new ProblemError(403, 'forbidden', `Bạn không có quyền: ${missing.join(', ')}.`);
      }
      return true;
    }
    if (meta<boolean>(this.reflector, AUTHENTICATED, ctx)) return true;
    throw new ProblemError(403, 'route_not_declared', 'Chức năng chưa khai báo quyền truy cập.');
  }
}
