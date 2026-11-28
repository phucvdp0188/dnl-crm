import { pbkdf2Sync } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  legacyPbkdf2,
  legacySha256,
  parseLegacyPbkdf2,
  verifyLegacyPbkdf2,
  verifyLegacySha256,
} from './legacy-verifier.js';

interface Vectors {
  source: { PW_ITER: number };
  pbkdf2: { salt: string; password: string; iterations: number; stored: string }[];
  sha256: { salt: string; password: string; stored: string }[];
}

// Sinh bằng tools/legacy/gen-auth-vectors.mjs: chạy nguyên văn Auth.js (hệ cũ) với Utilities giả lập.
const vectors = JSON.parse(
  readFileSync(
    new URL('../../../test/fixtures/legacy-password-vectors.json', import.meta.url),
    'utf8',
  ),
) as Vectors;

describe('Auth.js:pbkdf2_', () => {
  it('có vector cho số vòng hiện hành 3000', () => {
    expect(vectors.source.PW_ITER).toBe(3000);
    expect(vectors.pbkdf2.some((v) => v.iterations === 3000)).toBe(true);
  });

  it.each(vectors.pbkdf2)('salt=$salt iter=$iterations', (v) => {
    expect(`pbkdf2$${v.iterations}$${legacyPbkdf2(v.salt, v.password, v.iterations)}`).toBe(
      v.stored,
    );
    expect(verifyLegacyPbkdf2(v.stored, v.salt, v.password)).toBe(true);
    expect(verifyLegacyPbkdf2(v.stored, v.salt, v.password + 'x')).toBe(false);
    expect(verifyLegacyPbkdf2(v.stored, v.salt + 'x', v.password)).toBe(false);
  });

  it('trùng PBKDF2-HMAC-SHA256 chuẩn với dkLen 32 (một khối)', () => {
    for (const v of vectors.pbkdf2) {
      const std = pbkdf2Sync(
        Buffer.from(v.password, 'utf8'),
        Buffer.from(v.salt, 'utf8'),
        v.iterations,
        32,
        'sha256',
      );
      expect(v.stored.endsWith(std.toString('hex'))).toBe(true);
    }
  });
});

describe('Auth.js:hash_', () => {
  it.each(vectors.sha256)('salt=$salt', (v) => {
    expect(legacySha256(v.salt, v.password)).toBe(v.stored);
    expect(verifyLegacySha256(v.stored, v.salt, v.password)).toBe(true);
    expect(verifyLegacySha256(v.stored, v.salt, v.password + ' ')).toBe(false);
  });
});

describe('định dạng hash cũ (Auth.js:pw_check_)', () => {
  const hex = 'a'.repeat(64);
  it.each([
    [`pbkdf2$3000$${hex}`, { iterations: 3000, hex }],
    [`pbkdf2$600$${hex}`, { iterations: 600, hex }],
  ])('nhận %s', (s, r) => {
    expect(parseLegacyPbkdf2(s)).toEqual(r);
  });

  it.each([
    `pbkdf2$3000$${'A'.repeat(64)}`, // chữ hoa: regex cũ không nhận
    `pbkdf2$3000$${'a'.repeat(63)}`,
    `pbkdf2$$${hex}`,
    `pbkdf2$0$${hex}`,
    `pbkdf2$99999999$${hex}`, // chặn số vòng bất thường
    `pbkdf2$3000$${hex}\n`,
    hex,
    '',
  ])('từ chối %j', (s) => {
    expect(parseLegacyPbkdf2(s)).toBeNull();
    expect(verifyLegacyPbkdf2(s, 'salt', 'pw')).toBe(false);
  });

  it('sha256 chỉ nhận 64 ký tự hex thường', () => {
    expect(verifyLegacySha256('', 's', 'p')).toBe(false);
    expect(verifyLegacySha256(legacySha256('s', 'p').toUpperCase(), 's', 'p')).toBe(false);
  });
});
