import {
  Global,
  Inject,
  Module,
  type DynamicModule,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { Redis } from 'ioredis';
import type pg from 'pg';
import { ENV, type Env } from '../config/env.js';
import { createDb, createPool, DB, PG_POOL } from '../db/client.js';

export const REDIS = Symbol('REDIS');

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
          useFactory: () =>
            // lazyConnect: chỉ kết nối khi có lệnh đầu tiên, để app khởi động được khi chưa cần Redis.
            new Redis(env.REDIS_URL, {
              keyPrefix: env.REDIS_PREFIX,
              maxRetriesPerRequest: 2,
              lazyConnect: true,
            }),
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
