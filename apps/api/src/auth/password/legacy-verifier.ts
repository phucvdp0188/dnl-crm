import { createHash, createHmac, timingSafeEqual } from 'node:crypto';

/**
 * Kiểm tra hash mật khẩu của hệ cũ. Chỉ dùng để xác minh rồi băm lại bằng argon2id, không dùng để tạo hash mới.
 *
 * - `Auth.js:pbkdf2_`: PBKDF2-HMAC-SHA256 một khối. Khóa HMAC = UTF-8 của mật khẩu,
 *   U1 = HMAC(pw, salt || 00 00 00 01), Ui = HMAC(pw, U(i-1)), kết quả = XOR các Ui, lưu dạng `pbkdf2$<iter>$<hex>`.
 * - `Auth.js:hash_`: SHA-256 của chuỗi UTF-8 `salt + '|' + pw`, 64 ký tự hex.
 * - `Auth.js:pw_check_`: định dạng pbkdf2 phải khớp `^pbkdf2\$(\d+)\$([0-9a-f]{64})$`.
 */

const PBKDF2_FORMAT = /^pbkdf2\$(\d+)\$([0-9a-f]{64})$/;
const SHA256_FORMAT = /^[0-9a-f]{64}$/;
/** Hệ cũ dùng 600 rồi 3000 vòng; chặn giá trị bất thường để không treo CPU. */
const MAX_LEGACY_ITERATIONS = 100_000;

/** Viết lại đúng vòng lặp của `Auth.js:pbkdf2_`, trả hex. */
export function legacyPbkdf2(salt: string, password: string, iterations: number): string {
  const key = Buffer.from(String(password), 'utf8');
  let u = createHmac('sha256', key)
    .update(Buffer.concat([Buffer.from(String(salt), 'utf8'), Buffer.from([0, 0, 0, 1])]))
    .digest();
  const out = Buffer.from(u);
  for (let i = 1; i < iterations; i++) {
    u = createHmac('sha256', key).update(u).digest();
    for (let j = 0; j < out.length; j++) out[j]! ^= u[j]!;
  }
  return out.toString('hex');
}

/** Viết lại `Auth.js:hash_`. */
export function legacySha256(salt: string, password: string): string {
  return createHash('sha256')
    .update(String(salt) + '|' + String(password), 'utf8')
    .digest('hex');
}

function safeEqualHex(a: string, b: string): boolean {
  const x = Buffer.from(a, 'hex');
  const y = Buffer.from(b, 'hex');
  return x.length === y.length && x.length > 0 && timingSafeEqual(x, y);
}

export function parseLegacyPbkdf2(stored: string): { iterations: number; hex: string } | null {
  const m = PBKDF2_FORMAT.exec(stored);
  if (!m) return null;
  const iterations = Number(m[1]);
  if (!Number.isSafeInteger(iterations) || iterations < 1 || iterations > MAX_LEGACY_ITERATIONS) {
    return null;
  }
  return { iterations, hex: m[2]! };
}

export function verifyLegacyPbkdf2(stored: string, salt: string, password: string): boolean {
  const parsed = parseLegacyPbkdf2(stored);
  if (!parsed) return false;
  return safeEqualHex(legacyPbkdf2(salt, password, parsed.iterations), parsed.hex);
}

export function verifyLegacySha256(stored: string, salt: string, password: string): boolean {
  if (!SHA256_FORMAT.test(stored)) return false;
  return safeEqualHex(legacySha256(salt, password), stored);
}
