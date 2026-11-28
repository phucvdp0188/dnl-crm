import { randomUUID } from 'node:crypto';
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

/** Chỉ xóa khóa nếu vẫn là của mình (khóa có thể đã hết hạn và bị người khác lấy). */
const RELEASE_IF_OWNER = `
if redis.call('GET', KEYS[1]) == ARGV[1] then return redis.call('DEL', KEYS[1]) end
return 0`;

/** Giữ khóa tối đa chừng này mili giây, phòng tiến trình chết giữa chừng. */
const ATTEMPT_LOCK_MS = 15_000;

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

  /**
   * Mỗi tên đăng nhập chỉ có một lần thử mật khẩu tại một thời điểm.
   * Không có khóa này, gửi nhiều yêu cầu song song sẽ cùng qua `assertNotLocked` trước khi lần sai nào kịp ghi,
   * vượt giới hạn 5 lần. Yêu cầu chen vào lúc đang xử lý nhận 429 ngay, không được thử mật khẩu.
   */
  async withAttemptLock<T>(username: string, fn: () => Promise<T>): Promise<T> {
    const key = `auth:attempt:u:${username}`;
    const owner = randomUUID();
    const ok = await this.redis.set(key, owner, 'PX', ATTEMPT_LOCK_MS, 'NX');
    if (ok !== 'OK') {
      throw new ProblemError(
        429,
        'login_in_progress',
        'Đang xử lý một lần đăng nhập khác của tài khoản này, vui lòng thử lại.',
        { 'retry-after': '1' },
      );
    }
    try {
      return await fn();
    } finally {
      await this.redis.eval(RELEASE_IF_OWNER, 1, key, owner).catch(() => undefined);
    }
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
