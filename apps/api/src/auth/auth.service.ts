import { Inject, Injectable } from '@nestjs/common';
import { DO_DAI_MAT_KHAU_TOI_THIEU } from '@dnl/domain';
import { and, eq, sql } from 'drizzle-orm';
import { AuditService, type RequestContext } from '../audit/audit.service.js';
import { ProblemError } from '../common/problem.js';
import { DB, type Db, type DbOrTx } from '../db/client.js';
import { users } from '../db/schema/index.js';
import type { UserActor } from './actor.js';
import { ActorLoader, type UserRecord } from './actor-loader.service.js';
import { LoginThrottleService } from './login-throttle.service.js';
import { PasswordService } from './password/password.service.js';
import { TokenService, type ClientKind, type IssuedRefresh } from './token.service.js';

export interface Session {
  accessToken: string;
  expiresIn: number;
  refresh: IssuedRefresh;
  actor: UserActor;
}

const INVALID_REFRESH = () =>
  new ProblemError(
    401,
    'invalid_refresh_token',
    'Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.',
  );

/** Chuẩn hóa tên đăng nhập như `Auth.js:auth_login_` (trim, chữ thường). */
export function normalizeUsername(username: string): string {
  return username.trim().toLowerCase();
}

/** Tài khoản còn hoạt động và chưa bị đổi phiên kể từ lúc đọc. */
const unchanged = (id: string, sessionVersion: number) =>
  and(eq(users.id, id), eq(users.sessionVersion, sessionVersion), eq(users.status, 'hoat_dong'));

@Injectable()
export class AuthService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly loader: ActorLoader,
    private readonly passwords: PasswordService,
    private readonly throttle: LoginThrottleService,
    private readonly tokens: TokenService,
    private readonly audit: AuditService,
  ) {}

  async login(
    input: { username: string; password: string; client: ClientKind },
    ctx: RequestContext & { ip: string },
  ): Promise<Session> {
    const username = normalizeUsername(input.username);
    return this.throttle.withAttemptLock(username, () => this.loginLocked(username, input, ctx));
  }

  private async loginLocked(
    username: string,
    input: { password: string; client: ClientKind },
    ctx: RequestContext & { ip: string },
  ): Promise<Session> {
    await this.throttle.assertNotLocked(username, ctx.ip);

    const user = await this.loader.findByUsername(username);
    let result: 'ok' | 'ok-upgrade' | 'fail' = 'fail';
    if (user && user.status === 'hoat_dong') {
      result = await this.passwords.verify(user, input.password);
    } else {
      await this.passwords.dummyVerify(input.password);
    }

    if (result === 'fail' || !user) {
      const { fails, waitSec, byIp } = await this.throttle.recordFailure(username, ctx.ip);
      await this.audit.record({
        actor: null,
        action: waitSec > 0 ? 'auth.login_locked' : 'auth.login_failed',
        entity: user ? 'sys.users' : undefined,
        entityId: user?.id ?? null,
        after: { fails, by_ip: byIp },
        ctx,
      });
      // Cùng một thông báo cho tên không tồn tại, sai mật khẩu và tài khoản bị khóa (như hệ cũ).
      const minutes = Math.round(waitSec / 60);
      throw new ProblemError(
        401,
        waitSec > 0 ? 'login_locked' : 'invalid_credentials',
        waitSec === 0
          ? 'Sai tên đăng nhập hoặc mật khẩu.'
          : byIp
            ? `Đăng nhập sai nhiều lần từ địa chỉ này. Tạm khóa ${minutes} phút.`
            : `Sai mật khẩu ${fails} lần. Tạm khóa ${minutes} phút.`,
        waitSec > 0 ? { 'retry-after': String(waitSec) } : {},
      );
    }

    await this.throttle.clear(username);
    const newHash = result === 'ok-upgrade' ? await this.passwords.hashNew(input.password) : null;

    return this.db.transaction(async (tx) => {
      const patch: Partial<typeof users.$inferInsert> = { lastLoginAt: new Date() };
      if (newHash) {
        Object.assign(patch, {
          passwordHash: newHash,
          passwordSalt: null,
          passwordAlgo: 'argon2id',
          updatedAt: new Date(),
        });
      }
      // Chỉ ghi khi tài khoản vẫn như lúc kiểm mật khẩu: khóa hay đặt lại xen vào thì không mở
      // phiên, và không ghi đè mật khẩu tạm bằng bản băm lại của mật khẩu cũ.
      const [still] = await tx
        .update(users)
        .set(patch)
        .where(unchanged(user.id, user.sessionVersion))
        .returning({ id: users.id });
      if (!still) {
        throw new ProblemError(401, 'invalid_credentials', 'Sai tên đăng nhập hoặc mật khẩu.');
      }
      const actor = await this.loader.toActor(user, tx);
      if (newHash) {
        await this.audit.record(
          {
            actor,
            action: 'auth.password_upgraded',
            entity: 'sys.users',
            entityId: user.id,
            before: { password_algo: user.passwordAlgo },
            after: { password_algo: 'argon2id' },
            ctx,
          },
          tx,
        );
      }
      const session = await this.openSession(tx, actor, input.client, ctx);
      await this.audit.record(
        {
          actor,
          action: 'auth.login',
          entity: 'sys.users',
          entityId: user.id,
          after: { client: input.client },
          ctx,
        },
        tx,
      );
      return session;
    });
  }

  async refresh(token: string, ctx: RequestContext): Promise<Session> {
    let sessionVersion = 0;
    const result = await this.tokens.rotate(token, ctx, async (tx, userId) => {
      const u = await this.loader.findById(userId, tx);
      sessionVersion = u?.sessionVersion ?? 0;
      return !!u && u.status === 'hoat_dong';
    });
    if (!result.ok) {
      if (result.reason === 'reuse') {
        await this.audit.record({
          actor: null,
          action: 'auth.refresh_reuse',
          entity: 'sys.users',
          entityId: result.userId ?? null,
          ctx,
        });
      }
      throw INVALID_REFRESH();
    }
    const user = await this.loader.findById(result.userId);
    if (!user) throw INVALID_REFRESH();
    const actor = await this.loader.toActor(user);
    // Không lấy từ `actor`: khóa hay đặt lại ngay sau khi xoay thì token này phải chết theo.
    const access = await this.tokens.signAccess({ sub: actor.id, sv: sessionVersion });
    return {
      accessToken: access.token,
      expiresIn: access.expiresIn,
      refresh: result.refresh,
      actor,
    };
  }

  async logout(token: string | undefined, ctx: RequestContext): Promise<void> {
    if (!token) return;
    const userId = await this.tokens.revokeByToken(token, 'logout');
    if (userId) {
      const user = await this.loader.findById(userId);
      if (user) {
        await this.audit.record({
          actor: await this.loader.toActor(user),
          action: 'auth.logout',
          entity: 'sys.users',
          entityId: userId,
          ctx,
        });
      }
    }
  }

  /**
   * `Auth.js:auth_changePassword_`: kiểm mật khẩu cũ, mới ≥ 8 ký tự.
   * Thu hồi mọi refresh token và tăng session_version (thiết bị khác đăng xuất ngay),
   * rồi cấp phiên mới cho thiết bị đang dùng (hệ cũ giữ phiên hiện tại).
   */
  async changePassword(
    actor: UserActor,
    input: { oldPassword: string; newPassword: string; client: ClientKind },
    ctx: RequestContext & { ip: string },
  ): Promise<Session> {
    return this.throttle.withAttemptLock(actor.username, () =>
      this.changePasswordLocked(actor, input, ctx),
    );
  }

  private async changePasswordLocked(
    actor: UserActor,
    input: { oldPassword: string; newPassword: string; client: ClientKind },
    ctx: RequestContext & { ip: string },
  ): Promise<Session> {
    await this.throttle.assertNotLocked(actor.username, ctx.ip);
    const user = await this.loader.findById(actor.id);
    if (!user) throw new ProblemError(401, 'unauthenticated', 'Tài khoản không còn hoạt động.');
    if ((await this.passwords.verify(user, input.oldPassword)) === 'fail') {
      await this.throttle.recordFailure(actor.username, ctx.ip);
      await this.audit.record({
        actor,
        action: 'auth.change_password_failed',
        entity: 'sys.users',
        entityId: actor.id,
        ctx,
      });
      throw new ProblemError(400, 'wrong_old_password', 'Mật khẩu cũ không đúng.');
    }
    if ([...input.newPassword].length < DO_DAI_MAT_KHAU_TOI_THIEU) {
      throw new ProblemError(
        400,
        'weak_password',
        `Mật khẩu mới tối thiểu ${DO_DAI_MAT_KHAU_TOI_THIEU} ký tự.`,
      );
    }
    await this.throttle.clear(actor.username);
    const newHash = await this.passwords.hashNew(input.newPassword);

    return this.db.transaction(async (tx) => {
      const [updated] = await tx
        .update(users)
        .set({
          passwordHash: newHash,
          passwordSalt: null,
          passwordAlgo: 'argon2id',
          mustChangePassword: false,
          sessionVersion: sql`${users.sessionVersion} + 1`,
          updatedAt: new Date(),
        })
        .where(unchanged(actor.id, actor.sessionVersion))
        .returning({ id: users.id });
      if (!updated)
        throw new ProblemError(401, 'unauthenticated', 'Tài khoản không còn hoạt động.');
      await this.tokens.revokeAllForUser(tx, actor.id, 'password_changed');
      const fresh = (await this.loader.findById(actor.id, tx)) as UserRecord;
      const nextActor = await this.loader.toActor(fresh, tx);
      await this.audit.record(
        {
          actor: nextActor,
          action: 'auth.password_changed',
          entity: 'sys.users',
          entityId: actor.id,
          ctx,
        },
        tx,
      );
      return this.openSession(tx, nextActor, input.client, ctx);
    });
  }

  private async openSession(
    tx: DbOrTx,
    actor: UserActor,
    client: ClientKind,
    ctx: RequestContext,
  ): Promise<Session> {
    const refresh = await this.tokens.issueRefresh(tx, {
      userId: actor.id,
      client,
      ip: ctx.ip,
      userAgent: ctx.userAgent,
    });
    const access = await this.tokens.signAccess({ sub: actor.id, sv: actor.sessionVersion });
    return { accessToken: access.token, expiresIn: access.expiresIn, refresh, actor };
  }
}
