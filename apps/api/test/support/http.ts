import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { createApp } from '../../src/app.js';
import type { Env } from '../../src/config/env.js';
import { ProbeModule } from './probe.js';

export async function startApp(env: Env): Promise<NestFastifyApplication> {
  const app = await createApp({ env, logger: false, extraModules: [ProbeModule] });
  await app.init();
  await app.getHttpAdapter().getInstance().ready();
  return app;
}

export interface LoginOptions {
  client?: 'web' | 'mobile';
  ip?: string;
}

export function login(
  app: NestFastifyApplication,
  username: string,
  password: string,
  opts: LoginOptions = {},
) {
  return app.inject({
    method: 'POST',
    url: '/v1/auth/login',
    remoteAddress: opts.ip ?? '10.0.0.1',
    payload: { username, password, client: opts.client ?? 'mobile' },
  });
}

export function get(app: NestFastifyApplication, url: string, accessToken?: string) {
  return app.inject({
    method: 'GET',
    url,
    headers: accessToken ? { authorization: `Bearer ${accessToken}` } : {},
  });
}
