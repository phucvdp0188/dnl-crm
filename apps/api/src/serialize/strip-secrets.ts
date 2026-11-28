/**
 * Lưới an toàn: xóa sâu mọi khóa bí mật (dạng camelCase hoặc snake_case) khỏi dữ liệu trả ra hoặc ghi nhật ký.
 * Tương đương danh sách luôn ẩn của `Auth.js:sanitize_` (`MatKhauHash`, `Salt`, `KH_Token`) cộng token mới.
 */
const SECRET_KEYS = new Set([
  'passwordhash',
  'passwordsalt',
  'salt',
  'tokenhash',
  'khtoken',
  'matkhauhash',
  'password',
  'oldpassword',
  'newpassword',
  'refreshtoken',
]);

/** Khóa có được phép xuất hiện ở response không (refresh_token cho mobile là ngoại lệ có chủ đích). */
export function isSecretKey(key: string, allow: ReadonlySet<string> = new Set()): boolean {
  if (allow.has(key)) return false;
  return SECRET_KEYS.has(key.replace(/_/g, '').toLowerCase());
}

export function stripSecrets<T>(value: T, allow: ReadonlySet<string> = new Set()): T {
  return strip(value, allow, 0) as T;
}

function strip(value: unknown, allow: ReadonlySet<string>, depth: number): unknown {
  if (depth > 32 || value === null || typeof value !== 'object') return value;
  if (Array.isArray(value)) return value.map((v) => strip(v, allow, depth + 1));
  if (Object.getPrototypeOf(value) !== Object.prototype && Object.getPrototypeOf(value) !== null) {
    return value;
  }
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value)) {
    if (!isSecretKey(k, allow)) out[k] = strip(v, allow, depth + 1);
  }
  return out;
}
