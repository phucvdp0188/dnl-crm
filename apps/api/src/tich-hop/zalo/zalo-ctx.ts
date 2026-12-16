/** Phần dùng chung của mọi thứ Zalo: dựng từ env một lần, `null` khi `ZALO_CHE_DO=tat`. */
import type { Redis } from 'ioredis';
import type { Env, ZaloEnv } from '../../config/env.js';
import type { Db } from '../../db/client.js';
import { boKhoaTuEnv, type BoKhoa } from '../bi-mat/bi-mat.js';
import type { ZaloClient } from './zalo-client.js';
import { ZaloGia } from './zalo-gia.js';
import { ZaloThat } from './zalo-that.js';
import { ZaloTokenService } from './zalo-token.js';

export const ZALO_CTX = Symbol('ZALO_CTX');

export interface ZaloCtx {
  db: Db;
  /** Có thể không có (CLI `jobs:daily`, `zalo:test`); tính năng cần Redis kiểm riêng. */
  redis: Redis | null;
  client: ZaloClient;
  tokens: ZaloTokenService;
  khoa: BoKhoa;
  appId: string;
  oaSecret: string;
  che_do: 'gia' | 'that';
}

type EnvZalo = Pick<
  ZaloEnv | Env,
  | 'ZALO_CHE_DO'
  | 'ZALO_APP_ID'
  | 'ZALO_APP_SECRET'
  | 'ZALO_OA_SECRET'
  | 'TICH_HOP_KHOA'
  | 'TICH_HOP_KHOA_CU'
>;

export function taoZaloCtx(
  env: EnvZalo,
  db: Db,
  redis: Redis | null,
  client?: ZaloClient,
): ZaloCtx | null {
  if (env.ZALO_CHE_DO === 'tat') return null;
  const khoa = boKhoaTuEnv(env);
  const c: ZaloClient =
    client ??
    (env.ZALO_CHE_DO === 'gia'
      ? new ZaloGia()
      : new ZaloThat({ appId: env.ZALO_APP_ID!, appSecret: env.ZALO_APP_SECRET! }));
  return {
    db,
    redis,
    client: c,
    tokens: new ZaloTokenService(db, khoa, c),
    khoa,
    appId: env.ZALO_APP_ID!,
    oaSecret: env.ZALO_OA_SECRET!,
    che_do: env.ZALO_CHE_DO,
  };
}
