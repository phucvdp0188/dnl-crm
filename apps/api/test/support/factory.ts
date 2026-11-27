import { randomBytes } from 'node:crypto';
import type { MaVaiTro } from '@dnl/domain';
import { hash } from '@node-rs/argon2';
import type { Db } from '../../src/db/client.js';
import { roleIdByCode } from '../../src/db/seed.js';
import { users } from '../../src/db/schema/index.js';
import { legacyPbkdf2, legacySha256 } from '../../src/auth/password/legacy-verifier.js';

export interface NewUser {
  username: string;
  role: MaVaiTro;
  password?: string;
  algo?: 'argon2id' | 'legacy_pbkdf2' | 'legacy_sha256';
  /** Số vòng cho legacy_pbkdf2 (hệ cũ: 600 hoặc 3000). */
  iterations?: number;
  manager?: string | null;
  status?: 'hoat_dong' | 'khoa';
  khachHangId?: string | null;
  mustChangePassword?: boolean;
}

export const DEFAULT_PASSWORD = 'matkhau-test-123';

/** Tạo người dùng giả. Hash cũ sinh bằng đúng thuật toán của Auth.js với salt ngẫu nhiên. */
export async function createUser(db: Db, u: NewUser): Promise<string> {
  const password = u.password ?? DEFAULT_PASSWORD;
  const algo = u.algo ?? 'argon2id';
  const salt = randomBytes(8).toString('hex');
  let passwordHash: string;
  let passwordSalt: string | null = null;
  if (algo === 'argon2id') {
    passwordHash = await hash(password, { memoryCost: 8192, timeCost: 1, parallelism: 1 });
  } else if (algo === 'legacy_pbkdf2') {
    const iter = u.iterations ?? 3000;
    passwordHash = `pbkdf2$${iter}$${legacyPbkdf2(salt, password, iter)}`;
    passwordSalt = salt;
  } else {
    passwordHash = legacySha256(salt, password);
    passwordSalt = salt;
  }
  const [row] = await db
    .insert(users)
    .values({
      code: `ND-${u.username}`,
      username: u.username,
      hoTen: `Người dùng ${u.username}`,
      roleId: await roleIdByCode(db, u.role),
      passwordHash,
      passwordSalt,
      passwordAlgo: algo,
      quanLyTrucTiep: u.manager ?? null,
      status: u.status ?? 'hoat_dong',
      khachHangId: u.khachHangId ?? null,
      mustChangePassword: u.mustChangePassword ?? false,
    })
    .returning({ id: users.id });
  return row!.id;
}
