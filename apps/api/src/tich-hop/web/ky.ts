/**
 * Chữ ký của plugin "DNL Connector" (`Web.js:web_hmac_`): `hex(HMAC-SHA256(ts + '.' + payload, khóa))`.
 * Dùng chung cho API và lệnh ký thử `web:ky-thu`.
 */
import { createHmac, timingSafeEqual } from 'node:crypto';

export const DUONG_DAN_WORDPRESS = '/v1/integrations/wordpress';
/** Lệch đồng hồ tối đa giữa máy chủ website và API (giây). */
export const LECH_TOI_DA_GIAY = 600;
/**
 * Giữ dấu chống lặp dài hơn cả cửa sổ chấp nhận: `ts` được sớm tới 600 giây nên một yêu cầu còn hợp lệ
 * tối đa 1200 giây (hệ cũ giữ 900, còn hở).
 */
export const GIU_CHONG_LAP_GIAY = 2 * LECH_TOI_DA_GIAY + 100;

export function kyWeb(ts: number, payload: string, khoa: string): string {
  return createHmac('sha256', khoa).update(`${ts}.${payload}`, 'utf8').digest('hex');
}

/** So bằng thời gian hằng số với từng khóa đang dùng; trả chữ ký đúng (chữ thường) hoặc null. */
export function chuKyWebDung(
  sig: unknown,
  ts: number,
  payload: string,
  khoa: readonly string[],
): string | null {
  if (typeof sig !== 'string') return null;
  const nhan = Buffer.from(sig.toLowerCase(), 'utf8');
  let dung: string | null = null;
  for (const k of khoa) {
    const mac = kyWeb(ts, payload, k);
    const b = Buffer.from(mac, 'utf8');
    if (nhan.length === b.length && timingSafeEqual(nhan, b)) dung = mac;
  }
  return dung;
}

/** Thân gửi đi như plugin: `{ts, payload, sig}`. */
export function goiYeuCauWeb(
  noiDung: Record<string, unknown>,
  khoa: string,
  ts = Math.floor(Date.now() / 1000),
): { ts: number; payload: string; sig: string } {
  const payload = JSON.stringify(noiDung);
  return { ts, payload, sig: kyWeb(ts, payload, khoa) };
}
