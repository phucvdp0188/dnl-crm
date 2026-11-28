import { createHash, pbkdf2Sync } from 'node:crypto';

/**
 * Tạo hash theo định dạng hệ cũ, chỉ để sinh dữ liệu giả và thay mật khẩu khi ẩn danh
 * (đăng nhập thử đường nâng cấp hash cũ → argon2id của S2).
 * `Auth.js:pbkdf2_` là PBKDF2-HMAC-SHA256 đúng một khối 32 byte, tức PBKDF2 chuẩn với dkLen = 32.
 */
export const PW_ITER = 3000;

export function hash_pbkdf2_cu(salt: string, mat_khau: string, so_vong = PW_ITER): string {
  const hex = pbkdf2Sync(
    Buffer.from(mat_khau, 'utf8'),
    Buffer.from(salt, 'utf8'),
    so_vong,
    32,
    'sha256',
  );
  return `pbkdf2$${so_vong}$${hex.toString('hex')}`;
}

/** `Auth.js:hash_`: SHA-256 của `salt + '|' + mật khẩu`. */
export function hash_sha256_cu(salt: string, mat_khau: string): string {
  return createHash('sha256').update(`${salt}|${mat_khau}`, 'utf8').digest('hex');
}
