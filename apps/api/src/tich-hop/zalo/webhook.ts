/**
 * Kiểm chữ ký và đọc sự kiện webhook Zalo OA.
 * Công thức theo tài liệu Zalo ("Sự kiện người dùng gửi tin nhắn", đọc 2026-12-15):
 *   header `X-ZEvent-Signature`, `mac = sha256(appId + data + timeStamp + OAsecretKey)`,
 *   `data` là chuỗi JSON của thân request, `timeStamp` là trường `timestamp` trong thân (mili-giây).
 * Chưa xác nhận được mã hóa của giá trị header: nhận hex (chữ thường hoặc hoa), kể cả có tiền tố `mac=`.
 */
import { createHash, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';

export const HEADER_CHU_KY = 'x-zevent-signature';
/** Quá hạn này là bỏ (chống phát lại); bản gửi lại muộn của Zalo do đối soát bù. */
export const CUA_SO_THOI_GIAN_MS = 10 * 60_000;
export const GIOI_HAN_THAN_BYTE = 64 * 1024;

export function tinhMac(appId: string, data: string, timestamp: string, oaSecret: string): string {
  return createHash('sha256')
    .update(appId)
    .update(data)
    .update(timestamp)
    .update(oaSecret)
    .digest('hex');
}

export function chuKyDung(header: unknown, macTinh: string): boolean {
  if (typeof header !== 'string') return false;
  const goc = header.trim().replace(/^mac=/i, '').toLowerCase();
  const a = Buffer.from(goc, 'utf8');
  const b = Buffer.from(macTinh, 'utf8');
  // Cùng độ dài mới so được; độ dài mac cố định nên không lộ gì.
  return a.length === b.length && timingSafeEqual(a, b);
}

const ThanSuKien = z.object({
  app_id: z.coerce.string(),
  event_name: z.string().max(60),
  sender: z.object({ id: z.coerce.string().min(1).max(40) }),
  recipient: z.object({ id: z.coerce.string().max(40) }).optional(),
  message: z
    .object({
      text: z.string().max(20_000).optional(),
      msg_id: z.coerce.string().min(1).max(80),
      attachments: z.array(z.unknown()).max(20).optional(),
    })
    .optional(),
  timestamp: z.coerce.string().regex(/^\d{1,16}$/),
});

export type SuKienTho = z.infer<typeof ThanSuKien>;

export function docSuKien(
  thanJson: string,
): { ok: true; su_kien: SuKienTho; timestamp: string } | { ok: false } {
  let tho: unknown;
  try {
    tho = JSON.parse(thanJson);
  } catch {
    return { ok: false };
  }
  // Giữ nguyên chuỗi timestamp như Zalo gửi (có thể là số hoặc chuỗi): mac tính trên chuỗi đó.
  const ts = (tho as { timestamp?: unknown } | null)?.timestamp;
  const p = ThanSuKien.safeParse(tho);
  if (!p.success || (typeof ts !== 'string' && typeof ts !== 'number')) return { ok: false };
  return { ok: true, su_kien: p.data, timestamp: String(ts) };
}

/** Z73: nhãn cho tin không phải chữ. */
const NHAN: Record<string, string> = {
  user_send_image: 'Ảnh',
  user_send_link: 'Liên kết',
  user_send_audio: 'Ghi âm',
  user_send_video: 'Video',
  user_send_sticker: 'Sticker',
  user_send_location: 'Vị trí',
  user_send_business_card: 'Danh thiếp',
  user_send_file: 'File',
  user_send_gif: 'GIF',
};

export const LOAI_TIN_KHACH = ['user_send_text', ...Object.keys(NHAN)] as const;

export function laTinKhach(eventName: string): boolean {
  return eventName === 'user_send_text' || Object.hasOwn(NHAN, eventName);
}

function urlDau(att: unknown[] | undefined): string | null {
  for (const a of att ?? []) {
    const u = (a as { payload?: { url?: unknown } } | null)?.payload?.url;
    if (typeof u === 'string' && /^https?:\/\//i.test(u)) return u.slice(0, 500);
  }
  return null;
}

/** Nội dung đã chuẩn hóa (Z73), tối đa 1000 ký tự như `ZaloLog`. */
export function chuanHoaNoiDung(ev: SuKienTho): string {
  const text = ev.message?.text ?? '';
  const nhan = NHAN[ev.event_name];
  if (!nhan) return text.slice(0, 1000);
  const url = urlDau(ev.message?.attachments);
  return `${text ? `${text} ` : ''}[${nhan} gửi qua Zalo]${url ? ` ${url}` : ''}`.slice(0, 1000);
}

/** Nhãn cho kết quả `listrecentchat` (`type`). */
export function nhanTheoType(type: string, message: string, url: string | null): string {
  if (type === 'text') return message.slice(0, 1000);
  const ten: Record<string, string> = {
    photo: 'Ảnh',
    image: 'Ảnh',
    file: 'File',
    sticker: 'Sticker',
    link: 'Liên kết',
    links: 'Liên kết',
    voice: 'Ghi âm',
    gif: 'GIF',
    location: 'Vị trí',
  };
  const n = ten[type.toLowerCase()] ?? 'Tin';
  const u = url && /^https?:\/\//i.test(url) ? ` ${url.slice(0, 500)}` : '';
  return `${message ? `${message} ` : ''}[${n} gửi qua Zalo]${u}`.slice(0, 1000);
}
