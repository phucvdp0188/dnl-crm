import { Inject, Injectable } from '@nestjs/common';
import { DB, type Db, type DbOrTx } from '../db/client.js';
import { auditLog } from '../db/schema/index.js';
import type { Actor } from '../auth/actor.js';
import { stripSecrets } from '../serialize/strip-secrets.js';

export interface RequestContext {
  ip?: string | null;
  userAgent?: string | null;
  requestId?: string | null;
}

export interface AuditEntry {
  /** null = chưa xác định được người (đăng nhập sai với tên không tồn tại). */
  actor: Actor | null;
  action: string;
  entity?: string;
  entityId?: string | null;
  before?: unknown;
  after?: unknown;
  ctx?: RequestContext;
}

/** Ghi `sys.audit_log` (thay sheet NhatKy). Không bao giờ ghi mật khẩu, hash hay token. */
@Injectable()
export class AuditService {
  constructor(@Inject(DB) private readonly db: Db) {}

  async record(entry: AuditEntry, tx: DbOrTx = this.db): Promise<void> {
    const { actor } = entry;
    await tx.insert(auditLog).values({
      actorType: actor === null ? 'anonymous' : actor.kind,
      actorId: actor?.kind === 'user' ? actor.id : null,
      actorName: actor === null ? 'anonymous' : actor.kind === 'user' ? actor.username : actor.name,
      action: entry.action,
      entity: entry.entity ?? null,
      entityId: entry.entityId ?? null,
      before: entry.before === undefined ? null : stripSecrets(entry.before),
      after: entry.after === undefined ? null : stripSecrets(entry.after),
      ip: entry.ctx?.ip ?? null,
      userAgent: entry.ctx?.userAgent?.slice(0, 512) ?? null,
      requestId: entry.ctx?.requestId ?? null,
    });
  }
}
