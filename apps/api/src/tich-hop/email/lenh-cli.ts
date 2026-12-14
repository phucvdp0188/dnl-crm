/**
 * Phần gửi thư của các lệnh `jobs:daily` và `email:thu` (`cli.ts`), tách riêng để test được nối dây mà
 * không phải chạy `dist/`.
 */
import { Redis } from 'ioredis';
import { z } from 'zod';
import { loadEmailEnv, type EmailEnv } from '../../config/env.js';
import type { Db } from '../../db/client.js';
import { chayHangNgay, type KetQuaHangNgay } from '../../jobs/daily.js';
import { taoCongGui } from './smtp-email-sender.js';

/** Cổng gửi theo `EMAIL_*`; Redis (đếm hạn mức ngày) chỉ mở khi gửi qua SMTP. */
function congGui(env: EmailEnv, source: NodeJS.ProcessEnv) {
  let redis: Redis | undefined;
  const email = taoCongGui(env, () => {
    const url = z.url({ protocol: /^rediss?$/ }).safeParse(source.REDIS_URL);
    if (!url.success) throw new Error('Gửi email cần REDIS_URL (đếm hạn mức ngày)');
    redis = new Redis(url.data, {
      keyPrefix: source.REDIS_PREFIX ?? 'dnl:',
      maxRetriesPerRequest: 2,
      lazyConnect: true,
    });
    // Lỗi được báo qua lệnh gọi; không in chuỗi kết nối.
    redis.on('error', () => {});
    return redis;
  });
  return { email, dong: () => redis?.disconnect() };
}

export async function chayJobHangNgay(
  db: Db,
  source: NodeJS.ProcessEnv = process.env,
): Promise<KetQuaHangNgay> {
  // Cấu hình email sai thì dừng cả job: systemd báo lỗi, không lặng lẽ bỏ nhắc nợ.
  const { email, dong } = congGui(loadEmailEnv(source), source);
  try {
    return await chayHangNgay(db, undefined, email ? { email } : {});
  } finally {
    dong();
  }
}

/** Một thư thử qua đúng cổng và hàng rào; trả câu báo cho người vận hành. */
export async function guiThuThu(
  diaChi: string | undefined,
  source: NodeJS.ProcessEnv = process.env,
): Promise<string> {
  const den = (diaChi ?? '').trim();
  if (!den) throw new Error('Cú pháp: email:thu <địa chỉ>');
  const env = loadEmailEnv(source);
  if (env.EMAIL_CHE_DO === 'tat' || env.EMAIL_CHE_DO === 'gia') {
    throw new Error(`EMAIL_CHE_DO=${env.EMAIL_CHE_DO}: không gửi thư ra ngoài`);
  }
  const { email, dong } = congGui(env, source);
  try {
    const r = await email!.gui({
      den,
      tieuDe: 'Thư thử DNL CRM',
      noiDung: 'Thư thử từ hệ thống DNL CRM. Nội dung không chứa dữ liệu khách.',
    });
    if (!r.ok) throw new Error(`Không gửi được (${r.loi})`);
    const huong = r.chuyenHuong ? ' (đã chuyển hướng về EMAIL_CHUYEN_HUONG)' : '';
    return `Đã giao cho máy chủ SMTP${huong}. Message-ID: ${r.id}`;
  } finally {
    dong();
  }
}
