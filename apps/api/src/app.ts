import 'reflect-metadata';
import fastifyCookie from '@fastify/cookie';
import type { NestApplicationOptions, Type } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import type { FastifyInstance } from 'fastify';
import { AppModule } from './app.module.js';
import { loadEnv, type Env } from './config/env.js';
import { nhanMoiContentType } from './tich-hop/web/noi-dung.js';

export interface CreateAppOptions extends NestApplicationOptions {
  env?: Env;
  /** Module bổ sung cho test. */
  extraModules?: Type[];
}

export async function createApp(options: CreateAppOptions = {}): Promise<NestFastifyApplication> {
  const { env = loadEnv(), extraModules = [], ...nestOptions } = options;
  const app = await NestFactory.create<NestFastifyApplication>(
    AppModule.register(env, extraModules),
    new FastifyAdapter({
      // Tin đúng số proxy phía trước, để req.ip (dùng cho khóa tạm theo IP) không bị giả qua X-Forwarded-For.
      trustProxy: (_addr: string, hop: number) => hop < env.TRUST_PROXY_HOPS,
      bodyLimit: 64 * 1024,
    }),
    // `rawBody`: webhook Zalo ký trên chuỗi thân nguyên văn (chỉ giữ Buffer, không đổi cách parse JSON).
    { rawBody: true, ...nestOptions },
  );
  await app.register(fastifyCookie);
  nhanMoiContentType(app.getHttpAdapter().getInstance() as unknown as FastifyInstance);
  app.enableCors({
    origin: env.CORS_ORIGINS,
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
    exposedHeaders: ['ETag', 'Idempotency-Replayed', 'Retry-After'],
  });
  app.setGlobalPrefix('v1');
  app.enableShutdownHooks();
  return app;
}
