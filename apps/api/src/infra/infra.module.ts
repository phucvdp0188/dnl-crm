import {
  Global,
  Inject,
  Logger,
  Module,
  type DynamicModule,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { Redis } from 'ioredis';
import type pg from 'pg';
import { ENV, type Env } from '../config/env.js';
import { createDb, createPool, DB, PG_POOL } from '../db/client.js';

export const REDIS = Symbol('REDIS');

export function createRedis(url: string, keyPrefix?: string): Redis {
  // lazyConnect: chỉ kết nối khi có lệnh đầu tiên, để app khởi động được khi chưa cần Redis.
  const redis = new Redis(url, { keyPrefix, maxRetriesPerRequest: 2, lazyConnect: true });
  const log = new Logger('Redis');
  // ioredis tự nối lại và phát `error` mỗi lần thử: chỉ ghi một dòng cho mỗi đợt mất kết nối.
  let daGhi = false;
  redis.on('error', (e: Error & { code?: string }) => {
    if (!daGhi) log.warn(`Lỗi kết nối Redis (${e.code ?? e.name})`);
    daGhi = true;
  });
  redis.on('ready', () => {
    daGhi = false;
  });
  return redis;
}

/** Cấu hình, Postgres và Redis dùng chung toàn ứng dụng. */
@Global()
@Module({})
export class InfraModule implements OnApplicationShutdown {
  constructor(
    @Inject(PG_POOL) private readonly pool: pg.Pool,
    @Inject(REDIS) private readonly redis: Redis,
  ) {}

  static register(env: Env): DynamicModule {
    return {
      module: InfraModule,
      providers: [
        { provide: ENV, useValue: env },
        { provide: PG_POOL, useFactory: () => createPool(env.DATABASE_URL) },
        { provide: DB, useFactory: (pool: pg.Pool) => createDb(pool), inject: [PG_POOL] },
        {
          provide: REDIS,
          useFactory: () => createRedis(env.REDIS_URL, env.REDIS_PREFIX),
        },
      ],
      exports: [ENV, PG_POOL, DB, REDIS],
    };
  }

  async onApplicationShutdown(): Promise<void> {
    await Promise.allSettled([
      this.pool.end(),
      this.redis.status === 'wait' ? this.redis.disconnect() : this.redis.quit(),
    ]);
  }
}
