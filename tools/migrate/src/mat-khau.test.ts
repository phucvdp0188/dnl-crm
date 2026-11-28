import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { hash_pbkdf2_cu, hash_sha256_cu } from './mat-khau.js';

interface Vector {
  salt: string;
  password: string;
  iterations?: number;
  stored: string;
}
// Vector sinh bằng cách chạy nguyên văn Auth.js (S2), dữ liệu giả.
const V = JSON.parse(
  readFileSync(
    fileURLToPath(
      new URL('../../../apps/api/test/fixtures/legacy-password-vectors.json', import.meta.url),
    ),
    'utf8',
  ),
) as { pbkdf2: Vector[]; sha256: Vector[] };

describe('hash mật khẩu kiểu hệ cũ', () => {
  it.each(V.pbkdf2)('pbkdf2 $iterations vòng khớp Auth.js', (v) => {
    expect(hash_pbkdf2_cu(v.salt, v.password, v.iterations)).toBe(v.stored);
  });
  it.each(V.sha256)('sha256 khớp Auth.js:hash_', (v) => {
    expect(hash_sha256_cu(v.salt, v.password)).toBe(v.stored);
  });
});
