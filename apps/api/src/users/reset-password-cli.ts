import { hash } from '@node-rs/argon2';
import { and, eq, isNull, sql } from 'drizzle-orm';
import { randomPassword } from '../auth/password/random-password.js';
import { defineSystemActor } from '../auth/system-actor.js';
import type { Db } from '../db/client.js';
import { auditLog, pushToken, refreshTokens, users } from '../db/schema/index.js';

const CLI_RESET = defineSystemActor('cli-reset-password', ['ND_QL']);

/**
 * `node dist/cli.js reset-password <username>`: cứu hộ khi không còn ai đặt lại được trong app
 * (ví dụ Admin duy nhất quên mật khẩu). Như `POST /v1/user-accounts/{id}:reset-password`: mật khẩu
 * tạm, bắt đổi khi đăng nhập, mọi phiên mất hiệu lực. Không mở khóa tài khoản. Không cần Redis,
 * nên khóa tạm do nhập sai không bị xóa: tự hết sau tối đa 15 phút.
 */
export async function datLaiMatKhauCli(
  db: Db,
  username: string,
  argon2 = { memoryCost: 19456, timeCost: 2, parallelism: 1 },
): Promise<{ password: string; status: 'hoat_dong' | 'khoa' }> {
  const password = randomPassword();
  const passwordHash = await hash(password, argon2);
  return db.transaction(async (tx) => {
    const [u] = await tx
      .update(users)
      .set({
        passwordHash,
        passwordSalt: null,
        passwordAlgo: 'argon2id',
        mustChangePassword: true,
        sessionVersion: sql`${users.sessionVersion} + 1`,
        version: sql`${users.version} + 1`,
        updatedAt: new Date(),
      })
      .where(and(eq(users.username, username), isNull(users.deletedAt)))
      .returning({ id: users.id, status: users.status });
    if (!u) throw new Error(`Không tìm thấy tài khoản "${username}".`);
    await tx
      .update(refreshTokens)
      .set({ revokedAt: sql`now()`, revokeReason: 'password_reset' })
      .where(and(eq(refreshTokens.userId, u.id), isNull(refreshTokens.revokedAt)));
    await tx.delete(pushToken).where(eq(pushToken.userId, u.id));
    await tx.insert(auditLog).values({
      actorType: 'system',
      actorName: CLI_RESET.name,
      action: 'user.reset_password',
      entity: 'sys.users',
      entityId: u.id,
      after: { must_change_password: true },
    });
    return { password, status: u.status };
  });
}
