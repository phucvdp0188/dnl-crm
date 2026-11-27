import { createParamDecorator, SetMetadata, type ExecutionContext } from '@nestjs/common';
import type { MaQuyen } from '@dnl/domain';
import type { FastifyRequest } from 'fastify';
import type { UserActor } from './actor.js';

export const PUBLIC = 'dnl:public';
export const AUTHENTICATED = 'dnl:authenticated';
export const REQUIRE_PERMISSIONS = 'dnl:require-permissions';
export const ALLOW_SUPPLIER = 'dnl:allow-supplier';
export const ALLOW_PASSWORD_CHANGE_REQUIRED = 'dnl:allow-password-change-required';

/** Không cần đăng nhập. */
export const Public = () => SetMetadata(PUBLIC, true);

/** Chỉ cần đăng nhập, không cần mã quyền cụ thể (ví dụ /v1/me). */
export const Authenticated = () => SetMetadata(AUTHENTICATED, true);

/** Cần đủ mọi mã quyền liệt kê. */
export const RequirePermission = (...codes: [MaQuyen, ...MaQuyen[]]) =>
  SetMetadata(REQUIRE_PERMISSIONS, codes);

/** Nhà cung cấp bị chặn mặc định; chỉ các route như `NCC_ACTIONS` mới mở (`Supplier.js:17`). */
export const AllowSupplier = () => SetMetadata(ALLOW_SUPPLIER, true);

/** Khi tài khoản phải đổi mật khẩu, chỉ các route có decorator này được gọi. */
export const AllowWhenPasswordChangeRequired = () =>
  SetMetadata(ALLOW_PASSWORD_CHANGE_REQUIRED, true);

export const CurrentActor = createParamDecorator((_: unknown, ctx: ExecutionContext): UserActor => {
  const actor = ctx.switchToHttp().getRequest<FastifyRequest>().actor;
  if (!actor) throw new Error('CurrentActor dùng trên route không xác thực');
  return actor;
});
