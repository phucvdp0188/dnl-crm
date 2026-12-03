/** Đăng ký token push Expo của thiết bị (S6b). Chỉ lưu; chưa gửi push. Token không bao giờ vào log. */
import { Body, Controller, Delete, HttpCode, Inject, Post, Query } from '@nestjs/common';
import { and, eq, sql } from 'drizzle-orm';
import { z } from 'zod';
import type { UserActor } from '../auth/actor.js';
import { Authenticated, CurrentActor } from '../auth/decorators.js';
import { chiNhanVien } from '../common/du-lieu.js';
import { parseBody } from '../common/problem.js';
import { DB, type Db } from '../db/client.js';
import { pushToken } from '../db/schema/index.js';

export const TOI_DA_MOI_NGUOI = 20;

const tokenExpo = z
  .string()
  .max(200)
  .regex(/^Expo(nent)?PushToken\[[A-Za-z0-9_-]+\]$/, 'phải là token Expo');
const chuoi = (n: number) => z.string().trim().min(1).max(n).nullish();

export const PushTokenBody = z.strictObject({
  token: tokenExpo,
  platform: z.enum(['ios', 'android']),
  device_id: chuoi(200),
  device_name: chuoi(200),
  app_version: chuoi(50),
});
const DeleteQuery = z.object({ token: tokenExpo });

@Controller('me/push-tokens')
@Authenticated()
export class PushTokensController {
  constructor(@Inject(DB) private readonly db: Db) {}

  /** Idempotent theo token; token đang của người khác (cùng máy đổi tài khoản) chuyển sang người này. */
  @Post()
  @HttpCode(200)
  async register(@CurrentActor() actor: UserActor, @Body() raw: unknown) {
    chiNhanVien(actor);
    const b = parseBody(PushTokenBody, raw);
    return this.db.transaction(async (tx) => {
      const gio = new Date();
      const [row] = await tx
        .insert(pushToken)
        .values({
          userId: actor.id,
          token: b.token,
          platform: b.platform,
          deviceId: b.device_id ?? null,
          deviceName: b.device_name ?? null,
          appVersion: b.app_version ?? null,
        })
        .onConflictDoUpdate({
          target: pushToken.token,
          set: {
            userId: actor.id,
            platform: b.platform,
            deviceId: b.device_id ?? null,
            deviceName: b.device_name ?? null,
            appVersion: b.app_version ?? null,
            updatedAt: gio,
            lastSeenAt: gio,
          },
        })
        .returning();
      await tx.delete(pushToken).where(
        and(
          eq(pushToken.userId, actor.id),
          sql`${pushToken.id} not in (
            select id from ${pushToken} where ${pushToken.userId} = ${actor.id}
            order by ${pushToken.lastSeenAt} desc, ${pushToken.id} limit ${TOI_DA_MOI_NGUOI})`,
        ),
      );
      return {
        id: row!.id,
        platform: row!.platform,
        device_id: row!.deviceId,
        device_name: row!.deviceName,
        app_version: row!.appVersion,
        created_at: row!.createdAt.toISOString(),
        last_seen_at: row!.lastSeenAt.toISOString(),
      };
    });
  }

  /** Chỉ xóa token của chính mình; không có thì vẫn 204. */
  @Delete()
  @HttpCode(204)
  async remove(@CurrentActor() actor: UserActor, @Query() raw: unknown): Promise<void> {
    chiNhanVien(actor);
    const q = parseBody(DeleteQuery, raw);
    await this.db
      .delete(pushToken)
      .where(and(eq(pushToken.userId, actor.id), eq(pushToken.token, q.token)));
  }
}
