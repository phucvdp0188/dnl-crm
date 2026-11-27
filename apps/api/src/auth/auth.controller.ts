import type { components } from '@dnl/contracts';
import { Body, Controller, Get, HttpCode, Inject, Post, Req, Res } from '@nestjs/common';
import { DO_DAI_MAT_KHAU_TOI_DA } from '@dnl/domain';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import type { RequestContext } from '../audit/audit.service.js';
import { parseBody, ProblemError } from '../common/problem.js';
import { ENV, type Env } from '../config/env.js';
import { AllowResponseKeys } from '../serialize/strip-secrets.interceptor.js';
import type { UserActor } from './actor.js';
import { AuthService, type Session } from './auth.service.js';
import {
  AllowSupplier,
  AllowWhenPasswordChangeRequired,
  Authenticated,
  CurrentActor,
  Public,
} from './decorators.js';
import { toMe } from './me.js';

export const REFRESH_COOKIE = 'dnl_rt';
const COOKIE_PATH = '/v1/auth';

const client = z.enum(['web', 'mobile']).default('web');
const password = z.string().max(DO_DAI_MAT_KHAU_TOI_DA);

const LoginBody = z.object({
  username: z.string().trim().min(1).max(128),
  password,
  client,
});
const RefreshBody = z.object({ refresh_token: z.string().min(1).max(200).optional() });
const ChangePasswordBody = z.object({
  old_password: password,
  new_password: password,
  client,
});

export function requestContext(req: FastifyRequest): RequestContext & { ip: string } {
  const ua = req.headers['user-agent'];
  return { ip: req.ip, userAgent: typeof ua === 'string' ? ua : null, requestId: String(req.id) };
}

@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    @Inject(ENV) private readonly env: Env,
  ) {}

  @Post('login')
  @Public()
  @HttpCode(200)
  @AllowResponseKeys('refresh_token')
  async login(
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const input = parseBody(LoginBody, body);
    const session = await this.auth.login(input, requestContext(req));
    return this.respond(session, reply);
  }

  @Post('refresh')
  @Public()
  @HttpCode(200)
  @AllowResponseKeys('refresh_token')
  async refresh(
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const token = this.readRefreshToken(req, parseBody(RefreshBody, body).refresh_token);
    if (!token) {
      throw new ProblemError(
        401,
        'invalid_refresh_token',
        'Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.',
      );
    }
    try {
      return this.respond(await this.auth.refresh(token, requestContext(req)), reply);
    } catch (e) {
      this.clearCookie(reply);
      throw e;
    }
  }

  @Post('logout')
  @Public()
  @HttpCode(204)
  async logout(
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<void> {
    const token = this.readRefreshToken(req, parseBody(RefreshBody, body).refresh_token);
    await this.auth.logout(token, requestContext(req));
    this.clearCookie(reply);
  }

  @Post('change-password')
  @Authenticated()
  @AllowSupplier()
  @AllowWhenPasswordChangeRequired()
  @HttpCode(200)
  @AllowResponseKeys('refresh_token')
  async changePassword(
    @CurrentActor() actor: UserActor,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const input = parseBody(ChangePasswordBody, body);
    const session = await this.auth.changePassword(
      actor,
      { oldPassword: input.old_password, newPassword: input.new_password, client: input.client },
      requestContext(req),
    );
    return this.respond(session, reply);
  }

  /**
   * Token trong body (mobile) hoặc cookie (web). Khi dùng cookie thì `Origin` phải nằm trong
   * CORS_ORIGINS: chặn CSRF kể cả khi trình duyệt không áp SameSite.
   */
  private readRefreshToken(req: FastifyRequest, fromBody: string | undefined): string | undefined {
    if (fromBody) return fromBody;
    const fromCookie = req.cookies[REFRESH_COOKIE];
    if (!fromCookie) return undefined;
    const origin = req.headers.origin;
    if (!origin || !this.env.CORS_ORIGINS.includes(origin)) {
      throw new ProblemError(403, 'origin_not_allowed', 'Yêu cầu không đến từ ứng dụng được phép.');
    }
    return fromCookie;
  }

  private respond(session: Session, reply: FastifyReply): components['schemas']['Session'] {
    const { refresh } = session;
    if (refresh.client === 'web') {
      void reply.setCookie(REFRESH_COOKIE, refresh.token, {
        httpOnly: true,
        secure: this.env.COOKIE_SECURE,
        sameSite: 'lax',
        path: COOKIE_PATH,
        expires: refresh.expiresAt,
      });
    }
    return {
      access_token: session.accessToken,
      token_type: 'Bearer',
      expires_in: session.expiresIn,
      ...(refresh.client === 'mobile' ? { refresh_token: refresh.token } : {}),
      refresh_expires_at: refresh.expiresAt.toISOString(),
      user: toMe(session.actor),
    };
  }

  private clearCookie(reply: FastifyReply): void {
    void reply.clearCookie(REFRESH_COOKIE, {
      path: COOKIE_PATH,
      httpOnly: true,
      secure: this.env.COOKIE_SECURE,
      sameSite: 'lax',
    });
  }
}

@Controller('me')
export class MeController {
  @Get()
  @Authenticated()
  @AllowSupplier()
  @AllowWhenPasswordChangeRequired()
  me(@CurrentActor() actor: UserActor) {
    return toMe(actor);
  }
}
