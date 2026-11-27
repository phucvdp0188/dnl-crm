import { describe, expect, it } from 'vitest';
import { testEnv } from '../../../test/support/test-env.js';
import { legacyPbkdf2, legacySha256 } from './legacy-verifier.js';
import { PasswordService } from './password.service.js';

const service = new PasswordService(testEnv());

describe('PasswordService', () => {
  it('băm mới bằng argon2id', async () => {
    const h = await service.hashNew('mật khẩu mới');
    expect(h.startsWith('$argon2id$')).toBe(true);
    const stored = { passwordHash: h, passwordSalt: null, passwordAlgo: 'argon2id' as const };
    expect(await service.verify(stored, 'mật khẩu mới')).toBe('ok');
    expect(await service.verify(stored, 'mật khẩu cũ')).toBe('fail');
  });

  it('hash cũ đúng → ok-upgrade (phải băm lại)', async () => {
    const pb = {
      passwordHash: `pbkdf2$600$${legacyPbkdf2('abc', 'pw', 600)}`,
      passwordSalt: 'abc',
      passwordAlgo: 'legacy_pbkdf2' as const,
    };
    expect(await service.verify(pb, 'pw')).toBe('ok-upgrade');
    expect(await service.verify(pb, 'PW')).toBe('fail');
    const sh = {
      passwordHash: legacySha256('abc', 'pw'),
      passwordSalt: 'abc',
      passwordAlgo: 'legacy_sha256' as const,
    };
    expect(await service.verify(sh, 'pw')).toBe('ok-upgrade');
    expect(await service.verify(sh, 'pw2')).toBe('fail');
  });

  it('không có hash hoặc hash hỏng → fail, không ném lỗi', async () => {
    expect(
      await service.verify({ passwordHash: null, passwordSalt: null, passwordAlgo: null }, ''),
    ).toBe('fail');
    expect(
      await service.verify(
        { passwordHash: 'rác', passwordSalt: null, passwordAlgo: 'argon2id' },
        'x',
      ),
    ).toBe('fail');
    // Thuật toán ghi sai so với hash: không được nhận nhầm.
    const sh = legacySha256('abc', 'pw');
    expect(
      await service.verify(
        { passwordHash: sh, passwordSalt: 'abc', passwordAlgo: 'legacy_pbkdf2' },
        'pw',
      ),
    ).toBe('fail');
  });
});
