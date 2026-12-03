import type { components } from '@dnl/contracts';
import { Controller, Get, Inject, Logger, Res } from '@nestjs/common';
import type { FastifyReply } from 'fastify';
import type { Redis } from 'ioredis';
import type pg from 'pg';
import { Public } from '../auth/decorators.js';
import { PG_POOL } from '../db/client.js';
import { REDIS } from '../infra/infra.module.js';

const TIMEOUT_MS = 2000;

/** Chạy `fn` với hạn chót; lỗi hay quá hạn đều thành `'fail'` (chi tiết chỉ ghi log). */
async function kiem(ten: string, log: Logger, fn: () => Promise<unknown>): Promise<'ok' | 'fail'> {
  let timer: NodeJS.Timeout | undefined;
  try {
    await Promise.race([
      fn(),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error('quá hạn')), TIMEOUT_MS);
      }),
    ]);
    return 'ok';
  } catch (err) {
    log.warn(`readiness: ${ten} lỗi: ${err instanceof Error ? err.message : 'không rõ'}`);
    return 'fail';
  } finally {
    clearTimeout(timer);
  }
}

@Controller('health')
export class HealthController {
  private readonly log = new Logger('Health');

  constructor(
    @Inject(PG_POOL) private readonly pool: pg.Pool,
    @Inject(REDIS) private readonly redis: Redis,
  ) {}

  /** Liveness: tiến trình còn chạy, không kiểm phụ thuộc. */
  @Get()
  @Public()
  get(): components['schemas']['Health'] {
    return { status: 'ok', service: 'api' };
  }

  /** Readiness: một truy vấn nhẹ tới Postgres và `PING` tới Redis. 503 khi một trong hai lỗi. */
  @Get('ready')
  @Public()
  async ready(
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<components['schemas']['Ready']> {
    const [database, redis] = await Promise.all([
      kiem('database', this.log, () => this.pool.query('select 1')),
      kiem('redis', this.log, () => this.redis.ping()),
    ]);
    const ok = database === 'ok' && redis === 'ok';
    if (!ok) reply.status(503);
    return { status: ok ? 'ok' : 'unavailable', checks: { database, redis } };
  }
}
