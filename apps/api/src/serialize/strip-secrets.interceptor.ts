import {
  Injectable,
  SetMetadata,
  type CallHandler,
  type ExecutionContext,
  type NestInterceptor,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { map, type Observable } from 'rxjs';
import { stripSecrets } from './strip-secrets.js';

const ALLOW_RESPONSE_KEYS = 'dnl:allow-response-keys';

/** Cho phép một khóa thường bị coi là bí mật xuất hiện trong response của route này (vd `refresh_token` cho mobile). */
export const AllowResponseKeys = (...keys: string[]) => SetMetadata(ALLOW_RESPONSE_KEYS, keys);

/** Lưới an toàn toàn cục: không response nào chứa hash mật khẩu, salt hay token. */
@Injectable()
export class StripSecretsInterceptor implements NestInterceptor {
  constructor(private readonly reflector: Reflector) {}

  intercept(ctx: ExecutionContext, next: CallHandler): Observable<unknown> {
    const allow = new Set(
      this.reflector.getAllAndOverride<string[] | undefined>(ALLOW_RESPONSE_KEYS, [
        ctx.getHandler(),
        ctx.getClass(),
      ]) ?? [],
    );
    return next.handle().pipe(map((data: unknown) => stripSecrets(data, allow)));
  }
}
