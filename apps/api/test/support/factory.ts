import { randomBytes } from 'node:crypto';
import type { MaVaiTro } from '@dnl/domain';
import { hash } from '@node-rs/argon2';
import type { Db } from '../../src/db/client.js';
import { roleIdByCode } from '../../src/db/seed.js';
import { khachHang, users } from '../../src/db/schema/index.js';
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
  mang?: 'tat_ca' | 'ke_toan' | 'phap_ly';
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
      mang: u.mang ?? 'tat_ca',
    })
    .returning({ id: users.id });
  return row!.id;
}

export interface NewKhachHang {
  id?: string;
  code?: string;
  nvPhuTrach?: string | null;
  truongNhom?: string | null;
  nvPhapLy?: string | null;
}

/** Tạo khách hàng giả tối thiểu trong crm.khach_hang. */
export async function createKhachHang(db: Db, k: NewKhachHang = {}): Promise<string> {
  const [row] = await db
    .insert(khachHang)
    .values({
      ...(k.id ? { id: k.id } : {}),
      code: k.code ?? `KH-${randomBytes(4).toString('hex')}`,
      tenDn: 'Khách thử',
      nvPhuTrach: k.nvPhuTrach ?? null,
      truongNhom: k.truongNhom ?? null,
      nvPhapLy: k.nvPhapLy ?? null,
    })
    .returning({ id: khachHang.id });
  return row!.id;
}
