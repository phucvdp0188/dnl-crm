import { hash } from '@node-rs/argon2';
import { Redis } from 'ioredis';
import { z } from 'zod';
import { loadEmailEnv, type EmailEnv } from './config/env.js';
import { createDb, createPool } from './db/client.js';
import { runMigrations } from './db/migrate.js';
import { seedHeThongTk } from './db/he-thong-tk.js';
import { roleIdByCode, seedRbac } from './db/seed.js';
import { auditLog, users } from './db/schema/index.js';
import { chayHangNgay } from './jobs/daily.js';
import { cauHinhKhoTuEnv } from './tep/kho-file.js';
import { kiemKho } from './tep/kiem-kho.js';
import { defineSystemActor } from './auth/system-actor.js';
import { randomPassword } from './auth/password/random-password.js';
import { datLaiMatKhauCli } from './users/reset-password-cli.js';
import { taoCongGui } from './tich-hop/email/smtp-email-sender.js';

/**
 * Lệnh quản trị:
 *   node dist/cli.js migrate
 *   node dist/cli.js seed
 *   node dist/cli.js seed-he-thong-tk   (danh mục tài khoản TT 133 / TT 99; chạy SAU khi nạp dữ liệu cũ)
 *   node dist/cli.js create-admin <username> [--ho-ten "Họ tên"] [--code AD001]
 *   node dist/cli.js reset-password <username>   (cứu hộ khi không còn ai đặt lại được trong app)
 *   node dist/cli.js jobs:daily      (chạy mỗi sáng; lập lịch do hạ tầng)
 *   node dist/cli.js email:thu <địa chỉ>   (một thư thử qua đúng cổng và hàng rào; cần EMAIL_*, REDIS_URL)
 *   node dist/cli.js check-storage   (thử kho file S3 bằng file giả; chỉ cần FILE_S3_*)
 * Còn lại chỉ cần DATABASE_URL (`jobs:daily` thêm REDIS_URL khi EMAIL_CHE_DO gửi qua SMTP).
 */
const CLI_ACTOR = defineSystemActor('cli-create-admin', ['ND_QL']);
const ARGON2 = { memoryCost: 19456, timeCost: 2, parallelism: 1 };

function databaseUrl(): string {
  const url = z.url({ protocol: /^postgres(ql)?$/ }).safeParse(process.env.DATABASE_URL);
  if (!url.success) throw new Error('Thiếu hoặc sai DATABASE_URL');
  return url.data;
}

function option(args: string[], name: string): string | undefined {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
}

async function createAdmin(args: string[]): Promise<void> {
  const username = (args[0] ?? '').trim().toLowerCase();
  if (!/^[a-z0-9._-]{3,64}$/.test(username)) {
    throw new Error('Tên đăng nhập 3-64 ký tự: chữ thường, số, dấu chấm, gạch dưới, gạch ngang');
  }
  const hoTen = option(args, '--ho-ten') ?? 'Quản trị hệ thống';
  const code = option(args, '--code') ?? `AD-${username}`;
  const pool = createPool(databaseUrl());
  try {
    const db = createDb(pool);
    await seedRbac(db);
    const roleId = await roleIdByCode(db, 'AD');
    const password = randomPassword();
    const passwordHash = await hash(password, ARGON2);
    await db.transaction(async (tx) => {
      const [row] = await tx
        .insert(users)
        .values({
          code,
          username,
          hoTen,
          roleId,
          passwordHash,
          passwordAlgo: 'argon2id',
          mustChangePassword: true,
        })
        .returning({ id: users.id });
      await tx.insert(auditLog).values({
        actorType: 'system',
        actorName: CLI_ACTOR.name,
        action: 'user.create_admin',
        entity: 'sys.users',
        entityId: row!.id,
        after: { username, code, role: 'AD' },
      });
    });
    // In một lần duy nhất; không ghi vào log hay file.
    process.stdout.write(
      `Đã tạo Admin "${username}". Mật khẩu tạm (bắt buộc đổi ở lần đăng nhập đầu): ${password}\n`,
    );
  } finally {
    await pool.end();
  }
}

async function resetPassword(args: string[]): Promise<void> {
  const username = (args[0] ?? '').trim().toLowerCase();
  if (!username) throw new Error('Cú pháp: reset-password <username>');
  const pool = createPool(databaseUrl());
  try {
    const r = await datLaiMatKhauCli(createDb(pool), username);
    // In một lần duy nhất; không ghi vào log hay file.
    process.stdout.write(
      `Đã đặt lại mật khẩu "${username}". Mật khẩu tạm (bắt buộc đổi ở lần đăng nhập đầu): ${r.password}\n`,
    );
    if (r.status === 'khoa') {
      process.stdout.write('Lưu ý: tài khoản đang bị khóa, cần mở khóa mới đăng nhập được.\n');
    }
  } finally {
    await pool.end();
  }
}

/** Cổng gửi theo `EMAIL_*`; Redis (đếm hạn mức ngày) chỉ mở khi gửi qua SMTP. */
function congGui(env: EmailEnv) {
  let redis: Redis | undefined;
  const email = taoCongGui(env, () => {
    const url = z.url({ protocol: /^rediss?$/ }).safeParse(process.env.REDIS_URL);
    if (!url.success) throw new Error('Gửi email cần REDIS_URL (đếm hạn mức ngày)');
    redis = new Redis(url.data, {
      keyPrefix: process.env.REDIS_PREFIX ?? 'dnl:',
      maxRetriesPerRequest: 2,
      lazyConnect: true,
    });
    // Lỗi được báo qua lệnh gọi; không in chuỗi kết nối.
    redis.on('error', () => {});
    return redis;
  });
  return { email, dong: () => redis?.disconnect() };
}

async function thuEmail(args: string[]): Promise<void> {
  const den = (args[0] ?? '').trim();
  if (!den) throw new Error('Cú pháp: email:thu <địa chỉ>');
  const env = loadEmailEnv();
  if (env.EMAIL_CHE_DO === 'tat' || env.EMAIL_CHE_DO === 'gia') {
    throw new Error(`EMAIL_CHE_DO=${env.EMAIL_CHE_DO}: không gửi thư ra ngoài`);
  }
  const { email, dong } = congGui(env);
  try {
    const r = await email!.gui({
      den,
      tieuDe: 'Thư thử DNL CRM',
      noiDung: 'Thư thử từ hệ thống DNL CRM. Nội dung không chứa dữ liệu khách.',
    });
    if (!r.ok) throw new Error(`Không gửi được (${r.loi})`);
    const huong = r.chuyenHuong ? ' (đã chuyển hướng về EMAIL_CHUYEN_HUONG)' : '';
    process.stdout.write(`Đã giao cho máy chủ SMTP${huong}. Message-ID: ${r.id}\n`);
  } finally {
    dong();
  }
}

async function main(argv: string[]): Promise<void> {
  const [command, ...args] = argv;
  switch (command) {
    case 'migrate':
      await runMigrations(databaseUrl());
      process.stdout.write('Đã chạy migration.\n');
      return;
    case 'seed': {
      const pool = createPool(databaseUrl());
      try {
        const r = await seedRbac(createDb(pool));
        process.stdout.write(
          `Seed xong: ${r.newRoles.length} vai trò mới, ${r.newPermissions.length} mã quyền mới, ${r.grantsAdded} quyền gán thêm.\n`,
        );
      } finally {
        await pool.end();
      }
      return;
    }
    case 'seed-he-thong-tk': {
      const pool = createPool(databaseUrl());
      try {
        const r = await seedHeThongTk(createDb(pool));
        process.stdout.write(
          `Danh mục tài khoản: thêm ${r.tt_133} (TT 133), ${r.tt_99} (TT 99).\n`,
        );
      } finally {
        await pool.end();
      }
      return;
    }
    case 'create-admin':
      await createAdmin(args);
      return;
    case 'reset-password':
      await resetPassword(args);
      return;
    case 'check-storage': {
      const cauHinh = cauHinhKhoTuEnv(process.env);
      if (!cauHinh) throw new Error('Chưa đặt FILE_S3_*');
      if (!(await kiemKho(cauHinh, (d) => console.log(d)))) {
        throw new Error('Kho file không đạt, không dùng cho file thật.');
      }
      break;
    }
    case 'jobs:daily': {
      // Cấu hình email sai thì dừng cả job: systemd báo lỗi, không lặng lẽ bỏ nhắc nợ.
      const { email, dong } = congGui(loadEmailEnv());
      const pool = createPool(databaseUrl());
      try {
        const r = await chayHangNgay(createDb(pool), undefined, email ? { email } : {});
        process.stdout.write(`Job hằng ngày xong: ${JSON.stringify(r)}\n`);
      } finally {
        dong();
        await pool.end();
      }
      return;
    }
    case 'email:thu':
      await thuEmail(args);
      return;
    default:
      throw new Error(
        'Lệnh: migrate | seed | seed-he-thong-tk | create-admin <username> | reset-password <username> | jobs:daily | email:thu <địa chỉ>',
      );
  }
}

main(process.argv.slice(2)).catch((e: unknown) => {
  process.stderr.write(`${e instanceof Error ? e.message : String(e)}\n`);
  process.exit(1);
});
