/**
 * Giới hạn số yêu cầu mỗi phút theo IP cho các trang công khai (link báo giá, đối chiếu công nợ, duyệt báo
 * cáo). Một bộ đếm chung `public:ip:<ip>` cho mọi trang: đoán token ở trang này cũng tốn lượt ở trang kia.
 */
import type { Redis } from 'ioredis';
import { ProblemError } from './problem.js';

/** Số yêu cầu mỗi phút cho một IP trên trang công khai. */
export const GIOI_HAN_MOI_PHUT = 60;

export async function gioiHanIp(redis: Redis, ip: string): Promise<void> {
  const key = `public:ip:${ip}`;
  const n = await redis.incr(key);
  if (n === 1) await redis.expire(key, 60);
  if (n > GIOI_HAN_MOI_PHUT) {
    throw new ProblemError(429, 'rate_limited', 'Thử lại sau ít phút.', { 'retry-after': '60' });
  }
}
