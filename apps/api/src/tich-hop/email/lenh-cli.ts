/**
 * Phần email của các lệnh `jobs:daily` và `email:thu` (`cli.ts`), tách riêng để test được nối dây mà
 * không phải chạy `dist/`.
 */
import { loadEmailEnv } from '../../config/env.js';
import type { Db } from '../../db/client.js';
import { chayHangNgay, type KetQuaHangNgay } from '../../jobs/daily.js';
import { zaloTuEnv } from '../zalo/lenh-cli.js';
import { taoCongGui } from './smtp-email-sender.js';
import { guiThuNgay } from './thu-thu.js';

/** Job chỉ xếp tin, không kết nối SMTP: tiến trình API gửi. */
export async function chayJobHangNgay(
  db: Db,
  source: NodeJS.ProcessEnv = process.env,
): Promise<KetQuaHangNgay> {
  // Cấu hình email sai thì dừng cả job: systemd báo lỗi, không lặng lẽ bỏ nhắc nợ.
  const email = taoCongGui(loadEmailEnv(source));
  // Cấu hình Zalo sai thì cũng dừng cả job, như email.
  const zalo = zaloTuEnv(db, source);
  return chayHangNgay(db, undefined, {
    ...(email ? { email } : {}),
    ...(zalo ? { zalo } : {}),
    ...(source.WEB_BASE_URL ? { webUrl: source.WEB_BASE_URL } : {}),
    ...(source.JWT_ACCESS_SECRET ? { linkSecret: source.JWT_ACCESS_SECRET } : {}),
  });
}

/** Một thư thử từ dòng lệnh (`thu-thu.ts`), để người vận hành thấy message-id. Trả câu báo. */
export async function guiThuThu(
  db: Db,
  diaChi: string | undefined,
  source: NodeJS.ProcessEnv = process.env,
): Promise<string> {
  const den = (diaChi ?? '').trim();
  if (!den) throw new Error('Cú pháp: email:thu <địa chỉ>');
  const env = loadEmailEnv(source);
  if (env.EMAIL_CHE_DO === 'tat' || env.EMAIL_CHE_DO === 'gia') {
    throw new Error(`EMAIL_CHE_DO=${env.EMAIL_CHE_DO}: không gửi thư ra ngoài`);
  }
  const r = await guiThuNgay(db, env, taoCongGui(env)!, den);
  if (!r.ok) throw new Error(`Không gửi được (${r.loi})`);
  const huong = r.chuyen_huong ? ' (đã chuyển hướng về EMAIL_CHUYEN_HUONG)' : '';
  return `Đã giao cho máy chủ SMTP${huong}. Message-ID: ${r.message_id}`;
}
