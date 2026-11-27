import { Inject, Injectable } from '@nestjs/common';
import { SO_LAN_SAI_TOI_DA, THOI_GIAN_GIU_BO_DEM_GIAY, thoi_gian_khoa } from '@dnl/domain';
import type { Redis } from 'ioredis';
import { ENV, type Env } from '../config/env.js';
import { ProblemError } from '../common/problem.js';
import { REDIS } from '../infra/infra.module.js';

/** Đặt `t` = max(t hiện tại, giá trị mới), để các lần sai đồng thời không rút ngắn thời gian khóa. */
const SET_MAX_UNTIL = `
local cur = tonumber(redis.call('HGET', KEYS[1], 't') or '0')
local nxt = tonumber(ARGV[1])
if nxt > cur then redis.call('HSET', KEYS[1], 't', ARGV[1]) end
return 1`;

export interface FailureResult {
  /** Số lần sai của tên đăng nhập. */
  fails: number;
  waitSec: number;
  /** Khóa do bộ đếm theo IP (không phải do tên đăng nhập). */
  byIp: boolean;
}

/**
 * Khóa tạm khi đăng nhập sai (`Auth.js:auth_login_`, `auth_lockWait_`).
 * Đếm theo tên đăng nhập (ngưỡng 5 như hệ cũ) và theo IP (ngưỡng cao hơn, ADR-004 bổ sung S2).
 * Bộ đếm sống 6 giờ kể từ lần sai cuối, như `cache.put(failKey, …, 6 * 3600)`.
 */
@Injectable()
export class LoginThrottleService {
  constructor(
    @Inject(REDIS) private readonly redis: Redis,
    @Inject(ENV) private readonly env: Env,
  ) {}

  private userKey(username: string): string {
    return `auth:fail:u:${username}`;
  }

  private ipKey(ip: string): string {
    return `auth:fail:ip:${ip}`;
  }

  /** Ném 429 nếu tên đăng nhập hoặc IP đang bị khóa tạm. Kiểm trước khi xác minh mật khẩu, như hệ cũ. */
  async assertNotLocked(username: string, ip: string): Promise<void> {
    const [u, i] = await Promise.all([
      this.redis.hget(this.userKey(username), 't'),
      this.redis.hget(this.ipKey(ip), 't'),
    ]);
    const until = Math.max(Number(u ?? 0), Number(i ?? 0));
    const now = Date.now();
    if (until > now) {
      const sec = Math.ceil((until - now) / 1000);
      throw new ProblemError(
        429,
        'login_locked',
        `Đăng nhập sai nhiều lần. Vui lòng thử lại sau ${Math.ceil(sec / 60)} phút.`,
        { 'retry-after': String(sec) },
      );
    }
  }

  async recordFailure(username: string, ip: string): Promise<FailureResult> {
    const user = await this.bump(this.userKey(username), SO_LAN_SAI_TOI_DA);
    const byIp = await this.bump(this.ipKey(ip), this.env.LOGIN_IP_THRESHOLD);
    return {
      fails: user.fails,
      waitSec: Math.max(user.waitSec, byIp.waitSec),
      byIp: byIp.waitSec > user.waitSec,
    };
  }

  async clear(username: string): Promise<void> {
    // Bộ đếm theo IP không xóa khi đăng nhập đúng, để một tài khoản đúng không "rửa" được lượt dò từ cùng IP.
    await this.redis.del(this.userKey(username));
  }

  private async bump(key: string, threshold: number): Promise<{ fails: number; waitSec: number }> {
    const [[, n]] = (await this.redis
      .multi()
      .hincrby(key, 'n', 1)
      .expire(key, THOI_GIAN_GIU_BO_DEM_GIAY)
      .exec()) as [[Error | null, number]];
    const fails = Number(n);
    const waitSec = thoi_gian_khoa(fails, threshold);
    if (waitSec > 0) {
      await this.redis.eval(SET_MAX_UNTIL, 1, key, String(Date.now() + waitSec * 1000));
    }
    return { fails, waitSec };
  }
}
