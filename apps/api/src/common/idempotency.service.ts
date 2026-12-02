import { createHash } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { and, eq, lt, sql } from 'drizzle-orm';
import type { FastifyReply, FastifyRequest } from 'fastify';
import type { UserActor } from '../auth/actor.js';
import { DB, type Db, type DbOrTx } from '../db/client.js';
import { idempotencyKey } from '../db/schema/index.js';
import { ProblemError } from './problem.js';

const KEY_PATTERN = /^[A-Za-z0-9._:-]{8,200}$/;

/** JSON với khóa object đã sắp xếp, để cùng nội dung cho cùng hash. */
function stable(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value) ?? 'null';
  if (Array.isArray(value)) return `[${value.map(stable).join(',')}]`;
  const entries = Object.entries(value)
    .filter(([, v]) => v !== undefined)
    .sort(([a], [b]) => (a < b ? -1 : 1));
  return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${stable(v)}`).join(',')}}`;
}

export interface Command<T> {
  actor: UserActor;
  req: FastifyRequest;
  reply: FastifyReply;
  /** Mã trạng thái khi thành công. */
  status: 200 | 201;
  run: (tx: DbOrTx) => Promise<T>;
  /**
   * Bản lưu lại để trả khi gửi lại cùng key; mặc định là chính body.
   * Dùng để không lưu bí mật chỉ được trả một lần (mật khẩu tạm).
   */
  stored?: (body: T) => T;
}

/**
 * Chạy một lệnh POST trong transaction, gắn với `Idempotency-Key` của người gửi.
 * Gửi lại cùng key và cùng nội dung thì nhận đúng response cũ; lệnh lỗi thì rollback cả key.
 * Hai request đồng thời cùng key: request sau chờ ở khóa chính đến khi request trước xong.
 */
@Injectable()
export class IdempotencyService {
  constructor(@Inject(DB) private readonly db: Db) {}

  async execute<T extends object>(cmd: Command<T>): Promise<T> {
    const key = cmd.req.headers['idempotency-key'];
    if (typeof key !== 'string' || !KEY_PATTERN.test(key)) {
      throw new ProblemError(
        400,
        'idempotency_key_required',
        'Thiếu header Idempotency-Key (8–200 ký tự chữ, số, . _ : -).',
      );
    }
    const requestHash = createHash('sha256')
      .update(`${cmd.req.method} ${cmd.req.url} ${stable(cmd.req.body ?? {})}`)
      .digest('hex');
    const mine = and(eq(idempotencyKey.userId, cmd.actor.id), eq(idempotencyKey.key, key));

    // Dọn mọi dòng quá 24 giờ (response có dữ liệu cá nhân). Câu lệnh riêng, ngoài transaction
    // của lệnh, để không giữ khóa dòng của người khác.
    await this.db
      .delete(idempotencyKey)
      .where(lt(idempotencyKey.createdAt, sql`now() - interval '24 hours'`));

    const result = await this.db.transaction(async (tx) => {
      const inserted = await tx
        .insert(idempotencyKey)
        .values({ userId: cmd.actor.id, key, requestHash })
        .onConflictDoNothing()
        .returning({ key: idempotencyKey.key });

      if (inserted.length === 0) {
        const [old] = await tx.select().from(idempotencyKey).where(mine);
        if (!old || old.requestHash !== requestHash) {
          throw new ProblemError(
            422,
            'idempotency_key_reused',
            'Idempotency-Key này đã dùng cho một yêu cầu khác.',
          );
        }
        return { status: old.status ?? cmd.status, body: old.response as T, replayed: true };
      }

      const body = await cmd.run(tx);
      await tx
        .update(idempotencyKey)
        .set({ status: cmd.status, response: cmd.stored ? cmd.stored(body) : body })
        .where(mine);
      return { status: cmd.status, body, replayed: false };
    });

    void cmd.reply.status(result.status);
    if (result.replayed) void cmd.reply.header('idempotency-replayed', 'true');
    return result.body;
  }
}
