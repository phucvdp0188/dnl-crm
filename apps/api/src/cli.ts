import { hash } from '@node-rs/argon2';
import { z } from 'zod';
import { createDb, createPool } from './db/client.js';
import { runMigrations } from './db/migrate.js';
import { napCauHinhMang } from './cai-dat/phan-mang.service.js';
import { seedLoaiDeXuat } from './db/seed-loai-de-xuat.js';
import { seedHeThongTk } from './db/he-thong-tk.js';
import { roleIdByCode, seedRbac } from './db/seed.js';
import { auditLog, users } from './db/schema/index.js';
import { cauHinhKhoTuEnv } from './tep/kho-file.js';
import { KET_QUA_SAO_LUU, LOAI_SAO_LUU } from '@dnl/domain';
import { ghiSaoLuu } from './suc-khoe/trang-thai.js';
import { kiemKho } from './tep/kiem-kho.js';
import { defineSystemActor } from './auth/system-actor.js';
import { randomPassword } from './auth/password/random-password.js';
import { datLaiMatKhauCli } from './users/reset-password-cli.js';
import { chayJobHangNgay, guiThuThu } from './tich-hop/email/lenh-cli.js';
import { doiKhoaTichHop, zaloThu } from './tich-hop/zalo/lenh-cli.js';
import { kyThuWeb } from './tich-hop/web/ky-thu.js';
import { bao_cao_nap, doc_tham_so_nap, napMauVanBan } from './sales/nap-mau-van-ban.js';

/**
 * Lệnh quản trị:
 *   node dist/cli.js migrate
 *   node dist/cli.js seed
 *   node dist/cli.js seed-he-thong-tk   (danh mục tài khoản TT 133 / TT 99; chạy SAU khi nạp dữ liệu cũ)
 *   node dist/cli.js create-admin <username> [--ho-ten "Họ tên"] [--code AD001]
 *   node dist/cli.js reset-password <username>   (cứu hộ khi không còn ai đặt lại được trong app)
 *   node dist/cli.js jobs:daily      (chạy mỗi sáng; lập lịch do hạ tầng)
 *   node dist/cli.js email:thu <địa chỉ>   (một thư thử qua đúng cổng và hàng rào; cần thêm EMAIL_*)
 *   node dist/cli.js zalo:test        (gọi thông tin OA; cần ZALO_*, TICH_HOP_KHOA)
 *   node dist/cli.js tich-hop:doi-khoa (mã hóa lại bí mật Zalo bằng TICH_HOP_KHOA; khóa cũ ở TICH_HOP_KHOA_CU)
 *   node dist/cli.js web:ky-thu <ping|lead|woo|track> [--url …]   (gửi yêu cầu giả ký như plugin; cần
 *                                  WEB_KET_NOI_KHOA, không cần DATABASE_URL)
 *   node dist/cli.js nap-mau-van-ban <thư mục> [--xem-truoc] [--ghi-de] [--chua-nap-du-lieu-cu]
 *                                  (bộ mẫu `docs/mau-van-ban`; chạy SAU khi nạp dữ liệu cũ)
 *   node dist/cli.js check-storage   (thử kho file S3 bằng file giả; chỉ cần FILE_S3_*)
 * Còn lại chỉ cần DATABASE_URL (`jobs:daily` đọc thêm EMAIL_* để biết có xếp thư hay không).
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

const laTrong = <T extends string>(ds: readonly T[], v: string | undefined): v is T =>
  (ds as readonly string[]).includes(v ?? '');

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
        const loai = await seedLoaiDeXuat(createDb(pool));
        if (loai) process.stdout.write(`Seed ${loai} loại đề xuất mặc định.\n`);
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
    case 'nap-mau-van-ban': {
      const thamSo = doc_tham_so_nap(args);
      const pool = createPool(databaseUrl());
      try {
        const r = await napMauVanBan(createDb(pool), thamSo.thu_muc, thamSo);
        process.stdout.write(`${bao_cao_nap(r)}\n`);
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
    case 'sao-luu:ghi': {
      const [loai, ketQua] = args;
      if (!laTrong(LOAI_SAO_LUU, loai) || !laTrong(KET_QUA_SAO_LUU, ketQua)) {
        throw new Error('Cú pháp: sao-luu:ghi <db|tep> <ok|loi>');
      }
      const pool = createPool(databaseUrl());
      try {
        await ghiSaoLuu(createDb(pool), loai, ketQua);
      } finally {
        await pool.end();
      }
      return;
    }
    case 'jobs:daily': {
      const pool = createPool(databaseUrl());
      try {
        const db = createDb(pool);
        await napCauHinhMang(db);
        const r = await chayJobHangNgay(db);
        process.stdout.write(`Job hằng ngày xong: ${JSON.stringify(r)}\n`);
      } finally {
        await pool.end();
      }
      return;
    }
    case 'email:thu': {
      const pool = createPool(databaseUrl());
      try {
        process.stdout.write(`${await guiThuThu(createDb(pool), args[0])}\n`);
      } finally {
        await pool.end();
      }
      return;
    }
    case 'web:ky-thu':
      process.stdout.write(`${await kyThuWeb(args)}\n`);
      return;
    case 'zalo:test':
    case 'tich-hop:doi-khoa': {
      const pool = createPool(databaseUrl());
      try {
        const db = createDb(pool);
        process.stdout.write(
          `${command === 'zalo:test' ? await zaloThu(db) : await doiKhoaTichHop(db)}\n`,
        );
      } finally {
        await pool.end();
      }
      return;
    }
    default:
      throw new Error(
        'Lệnh: migrate | seed | seed-he-thong-tk | nap-mau-van-ban <thư mục> | create-admin <username> | reset-password <username> | jobs:daily | sao-luu:ghi <db|tep> <ok|loi> | email:thu <địa chỉ> | zalo:test | tich-hop:doi-khoa | web:ky-thu <ping|lead|woo|track>',
      );
  }
}

main(process.argv.slice(2)).catch((e: unknown) => {
  process.stderr.write(`${e instanceof Error ? e.message : String(e)}\n`);
  process.exit(1);
});
