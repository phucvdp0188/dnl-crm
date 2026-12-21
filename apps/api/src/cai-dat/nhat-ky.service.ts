/**
 * Xem nhật ký (`sys.audit_log`, S53): chỉ đọc, chỉ vai trò Admin. Không có lệnh sửa hay xóa (trigger cũng chặn).
 * Trả `before`/`after` đã loại khóa bí mật (lúc ghi và lúc đọc), IP chỉ giữ phần mạng.
 */
import { Inject, Injectable } from '@nestjs/common';
import { and, desc, eq, gte, ilike, lt, type SQL } from 'drizzle-orm';
import { z } from 'zod';
import type { UserActor } from '../auth/actor.js';
import { like } from '../common/chung.js';
import { chiNhanVien } from '../common/du-lieu.js';
import { ProblemError } from '../common/problem.js';
import { DB, type Db } from '../db/client.js';
import { auditLog } from '../db/schema/index.js';
import { stripSecrets } from '../serialize/strip-secrets.js';

export const NhatKyQuery = z.object({
  entity: z.string().trim().max(100).optional(),
  entity_id: z.string().trim().max(100).optional(),
  /** Khớp đầu chuỗi, ví dụ `role.` hay `user.quyen_rieng`. */
  action: z.string().trim().max(100).optional(),
  /** Tên đăng nhập của người làm. */
  actor: z.string().trim().max(100).optional(),
  tu: z.iso.datetime({ offset: true }).optional(),
  den: z.iso.datetime({ offset: true }).optional(),
  limit: z.coerce.number().int().min(1).max(200).default(50),
  cursor: z.string().max(40).optional(),
});

/** Giữ phần mạng của IP: `1.2.3.4` → `1.2.3.0/24`, IPv6 giữ 3 nhóm đầu. */
export function anIp(ip: string | null): string | null {
  if (!ip) return null;
  const v4 = /^(\d{1,3}\.\d{1,3}\.\d{1,3})\.\d{1,3}$/.exec(ip);
  if (v4) return `${v4[1]}.0/24`;
  return `${ip.split(':').slice(0, 3).join(':')}::/48`;
}

@Injectable()
export class NhatKyService {
  constructor(@Inject(DB) private readonly db: Db) {}

  async list(actor: UserActor, q: z.infer<typeof NhatKyQuery>) {
    chiNhanVien(actor);
    if (actor.roleCode !== 'AD') {
      throw new ProblemError(403, 'forbidden', 'Chỉ Admin xem nhật ký.');
    }
    let sau: number | undefined;
    if (q.cursor) {
      const n = Number(Buffer.from(q.cursor, 'base64url').toString('utf8'));
      if (!Number.isSafeInteger(n) || n < 1) {
        throw new ProblemError(400, 'validation', 'Dữ liệu không hợp lệ: cursor.');
      }
      sau = n;
    }
    const dk: (SQL | undefined)[] = [
      q.entity ? eq(auditLog.entity, q.entity) : undefined,
      q.entity_id ? eq(auditLog.entityId, q.entity_id) : undefined,
      q.action ? ilike(auditLog.action, `${like(q.action).slice(1, -1)}%`) : undefined,
      q.actor ? eq(auditLog.actorName, q.actor) : undefined,
      q.tu ? gte(auditLog.at, new Date(q.tu)) : undefined,
      q.den ? lt(auditLog.at, new Date(q.den)) : undefined,
      sau ? lt(auditLog.id, sau) : undefined,
    ];
    const rows = await this.db
      .select()
      .from(auditLog)
      .where(and(...dk))
      .orderBy(desc(auditLog.id))
      .limit(q.limit + 1);
    const trang = rows.slice(0, q.limit);
    return {
      rows: trang.map((r) => ({
        id: r.id,
        at: r.at.toISOString(),
        actor_type: r.actorType,
        actor_id: r.actorId,
        actor_name: r.actorName,
        action: r.action,
        entity: r.entity,
        entity_id: r.entityId,
        before: stripSecrets(r.before),
        after: stripSecrets(r.after),
        ip: anIp(r.ip),
        request_id: r.requestId,
      })),
      next_cursor:
        rows.length > q.limit && trang.at(-1)
          ? Buffer.from(String(trang.at(-1)!.id)).toString('base64url')
          : null,
    };
  }
}
