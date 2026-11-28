import { Inject, Injectable } from '@nestjs/common';
import { hash, verify } from '@node-rs/argon2';
import { ENV, type Env } from '../../config/env.js';
import { verifyLegacyPbkdf2, verifyLegacySha256 } from './legacy-verifier.js';

export type PasswordAlgo = 'legacy_sha256' | 'legacy_pbkdf2' | 'argon2id';

export interface StoredPassword {
  passwordHash: string | null;
  passwordSalt: string | null;
  passwordAlgo: PasswordAlgo | null;
}

/** `ok-upgrade`: đúng nhưng là hash cũ, phải băm lại ngay (như `Auth.js:pw_check_`). */
export type VerifyResult = 'ok' | 'ok-upgrade' | 'fail';

@Injectable()
export class PasswordService {
  private dummyHash: Promise<string> | undefined;

  constructor(@Inject(ENV) private readonly env: Env) {}

  private options() {
    // Thuật toán mặc định của @node-rs/argon2 là argon2id.
    return {
      memoryCost: this.env.ARGON2_MEMORY_KIB,
      timeCost: this.env.ARGON2_TIME_COST,
      parallelism: 1,
    };
  }

  hashNew(password: string): Promise<string> {
    return hash(password, this.options());
  }

  async verify(stored: StoredPassword, password: string): Promise<VerifyResult> {
    const { passwordHash, passwordSalt, passwordAlgo } = stored;
    if (!passwordHash || !passwordAlgo) {
      await this.dummyVerify(password);
      return 'fail';
    }
    switch (passwordAlgo) {
      case 'argon2id':
        try {
          return (await verify(passwordHash, password)) ? 'ok' : 'fail';
        } catch {
          return 'fail';
        }
      case 'legacy_pbkdf2':
        return verifyLegacyPbkdf2(passwordHash, passwordSalt ?? '', password)
          ? 'ok-upgrade'
          : 'fail';
      case 'legacy_sha256':
        return verifyLegacySha256(passwordHash, passwordSalt ?? '', password)
          ? 'ok-upgrade'
          : 'fail';
    }
  }

  /** Chạy argon2 trên hash giả để thời gian đáp ứng không lộ tên đăng nhập có tồn tại hay không. */
  async dummyVerify(password: string): Promise<void> {
    this.dummyHash ??= this.hashNew('dnl-dummy-password-for-timing');
    try {
      await verify(await this.dummyHash, password);
    } catch {
      // bỏ qua
    }
  }
}
