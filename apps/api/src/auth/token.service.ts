import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { and, eq, isNull, sql } from 'drizzle-orm';
import { jwtVerify, SignJWT } from 'jose';
import { ENV, type Env } from '../config/env.js';
import { DB, type Db, type DbOrTx } from '../db/client.js';
import { pushToken, refreshTokens, users } from '../db/schema/index.js';

export type ClientKind = 'web' | 'mobile';

export interface AccessClaims {
  sub: string;
  sv: number;
}

export interface IssuedRefresh {
  token: string;
  id: string;
  familyId: string;
  expiresAt: Date;
  client: ClientKind;
}

export type RotateResult =
  | { ok: true; userId: string; refresh: IssuedRefresh }
  | { ok: false; reason: 'not_found' | 'expired' | 'revoked' | 'reuse'; userId?: string };

export function hashToken(token: string): string {
  return createHash('sha256').update(token, 'utf8').digest('hex');
}

/**
 * Access JWT 15 phút (HS256) và refresh token xoay vòng lưu hash trong `sys.refresh_tokens` (ADR-004 mục 2).
 */
@Injectable()
export class TokenService {
  private readonly key: Uint8Array;

  constructor(
    @Inject(ENV) private readonly env: Env,
    @Inject(DB) private readonly db: Db,
  ) {
    this.key = new TextEncoder().encode(env.JWT_ACCESS_SECRET);
  }

  async signAccess(claims: AccessClaims): Promise<{ token: string; expiresIn: number }> {
    const expiresIn = this.env.ACCESS_TOKEN_TTL_SEC;
    const token = await new SignJWT({ sv: claims.sv, typ: 'access' })
      .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
      .setSubject(claims.sub)
      .setIssuer(this.env.JWT_ISSUER)
      .setAudience(this.env.JWT_AUDIENCE)
      .setIssuedAt()
      .setExpirationTime(Math.floor(Date.now() / 1000) + expiresIn)
      .setJti(randomUUID())
      .sign(this.key);
    return { token, expiresIn };
  }

  /** Trả claims nếu token hợp lệ, ngược lại null. */
  async verifyAccess(token: string): Promise<AccessClaims | null> {
    try {
      const { payload } = await jwtVerify(token, this.key, {
        algorithms: ['HS256'],
        issuer: this.env.JWT_ISSUER,
        audience: this.env.JWT_AUDIENCE,
        requiredClaims: ['sub', 'exp', 'iat'],
      });
      if (payload.typ !== 'access' || typeof payload.sv !== 'number' || !payload.sub) return null;
      return { sub: payload.sub, sv: payload.sv };
    } catch {
      return null;
    }
  }

  private lifetimes(client: ClientKind): { idle: number; max: number } {
    return client === 'web'
      ? { idle: this.env.REFRESH_WEB_IDLE_SEC, max: this.env.REFRESH_WEB_MAX_SEC }
      : { idle: this.env.REFRESH_MOBILE_IDLE_SEC, max: this.env.REFRESH_MOBILE_MAX_SEC };
  }

  /** Cấp refresh token mới; không truyền `family` là một lần đăng nhập mới. */
  async issueRefresh(
    tx: DbOrTx,
    input: {
      userId: string;
      client: ClientKind;
      ip?: string | null;
      userAgent?: string | null;
      family?: { id: string; expiresAt: Date };
    },
  ): Promise<IssuedRefresh> {
    const now = Date.now();
    const { idle, max } = this.lifetimes(input.client);
    const familyId = input.family?.id ?? randomUUID();
    const familyExpiresAt = input.family?.expiresAt ?? new Date(now + max * 1000);
    const expiresAt = new Date(Math.min(now + idle * 1000, familyExpiresAt.getTime()));
    const token = randomBytes(32).toString('base64url');
    const [row] = await tx
      .insert(refreshTokens)
      .values({
        userId: input.userId,
        familyId,
        tokenHash: hashToken(token),
        client: input.client,
        expiresAt,
        familyExpiresAt,
        ip: input.ip ?? null,
        userAgent: input.userAgent?.slice(0, 512) ?? null,
      })
      .returning({ id: refreshTokens.id });
    return { token, id: row!.id, familyId, expiresAt, client: input.client };
  }

  /**
   * Xoay vòng: token hợp lệ thì đánh dấu đã dùng và cấp token mới cùng family.
   * Token đã xoay mà bị dùng lại → coi như bị lộ, thu hồi cả family.
   * `isUserActive` chạy trong cùng giao dịch để không cấp token cho tài khoản vừa bị khóa.
   */
  async rotate(
    token: string,
    ctx: { ip?: string | null; userAgent?: string | null },
    isUserActive: (tx: DbOrTx, userId: string) => Promise<boolean>,
  ): Promise<RotateResult> {
    return this.db.transaction(async (tx) => {
      // Khóa người dùng trước rồi mới khóa token, cùng thứ tự với khóa và đặt lại mật khẩu:
      // lệnh đang chạy thì chờ nó xong rồi mới đọc, không sinh token sót và không deadlock.
      const [owner] = await tx
        .select({ userId: refreshTokens.userId })
        .from(refreshTokens)
        .where(eq(refreshTokens.tokenHash, hashToken(token)));
      if (owner) {
        await tx
          .select({ id: users.id })
          .from(users)
          .where(eq(users.id, owner.userId))
          .for('share');
      }
      const [row] = await tx
        .select()
        .from(refreshTokens)
        .where(eq(refreshTokens.tokenHash, hashToken(token)))
        .for('update');
      if (!row) return { ok: false, reason: 'not_found' } as const;
      if (row.revokedAt) return { ok: false, reason: 'revoked', userId: row.userId } as const;
      if (row.usedAt) {
        await this.revokeFamily(tx, row.familyId, 'reuse');
        return { ok: false, reason: 'reuse', userId: row.userId } as const;
      }
      if (row.expiresAt.getTime() <= Date.now()) {
        return { ok: false, reason: 'expired', userId: row.userId } as const;
      }
      if (!(await isUserActive(tx, row.userId))) {
        await this.revokeFamily(tx, row.familyId, 'user_inactive');
        await tx.delete(pushToken).where(eq(pushToken.userId, row.userId));
        return { ok: false, reason: 'revoked', userId: row.userId } as const;
      }
      const refresh = await this.issueRefresh(tx, {
        userId: row.userId,
        client: row.client,
        ip: ctx.ip,
        userAgent: ctx.userAgent,
        family: { id: row.familyId, expiresAt: row.familyExpiresAt },
      });
      await tx
        .update(refreshTokens)
        .set({ usedAt: new Date(), replacedBy: refresh.id })
        .where(eq(refreshTokens.id, row.id));
      return { ok: true, userId: row.userId, refresh } as const;
    });
  }

  /** Thu hồi family của token (đăng xuất). Trả userId nếu tìm thấy. */
  async revokeByToken(token: string, reason: string): Promise<string | null> {
    return this.db.transaction(async (tx) => {
      const [row] = await tx
        .select({ familyId: refreshTokens.familyId, userId: refreshTokens.userId })
        .from(refreshTokens)
        .where(eq(refreshTokens.tokenHash, hashToken(token)));
      if (!row) return null;
      await this.revokeFamily(tx, row.familyId, reason);
      return row.userId;
    });
  }

  async revokeFamily(tx: DbOrTx, familyId: string, reason: string): Promise<void> {
    await tx
      .update(refreshTokens)
      .set({ revokedAt: sql`now()`, revokeReason: reason })
      .where(and(eq(refreshTokens.familyId, familyId), isNull(refreshTokens.revokedAt)));
  }

  /**
   * Đổi mật khẩu, khóa tài khoản: thu hồi mọi refresh token của người dùng và xóa token push của họ
   * (refresh token không gắn với thiết bị; mobile tự đăng ký lại ở lần mở app sau khi đăng nhập).
   */
  async revokeAllForUser(tx: DbOrTx, userId: string, reason: string): Promise<void> {
    await tx.delete(pushToken).where(eq(pushToken.userId, userId));
    await tx
      .update(refreshTokens)
      .set({ revokedAt: sql`now()`, revokeReason: reason })
      .where(and(eq(refreshTokens.userId, userId), isNull(refreshTokens.revokedAt)));
  }
}
