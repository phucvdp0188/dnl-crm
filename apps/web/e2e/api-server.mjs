/**
 * API thật cho e2e: dựng lại database `dnl_e2e`, nạp dữ liệu giả bằng chính công cụ ETL, rồi chạy
 * `@dnl/api`. Playwright gọi file này (playwright.config.ts). Cần `pnpm db:up` và `pnpm build`.
 */
import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const GOC = path.resolve(import.meta.dirname, '../../..');
const TEN_DB = 'dnl_e2e';
const quanTri = new URL(
  process.env.TEST_DATABASE_URL ?? 'postgres://dnl:dnl_dev_only@127.0.0.1:5433/dnl_crm',
);
// Script xóa và tạo lại database: chỉ chấp nhận Postgres trên chính máy này.
if (!['127.0.0.1', 'localhost', '[::1]'].includes(quanTri.hostname)) {
  throw new Error('e2e chỉ chạy với Postgres trên máy này');
}
const dich = new URL(quanTri);
dich.pathname = `/${TEN_DB}`;

const API = path.join(GOC, 'apps/api/dist');
const MIGRATE = path.join(GOC, 'tools/migrate/dist/main.js');
for (const f of [path.join(API, 'main.js'), MIGRATE]) {
  if (!existsSync(f)) throw new Error(`Thiếu ${f}: chạy "pnpm build" trước`);
}

const env = { ...process.env, DATABASE_URL: dich.toString() };
const node = (...args) => execFileSync(process.execPath, args, { env, stdio: 'inherit' });

const pg = createRequire(path.join(GOC, 'apps/api/package.json'))('pg');
const client = new pg.Client({ connectionString: quanTri.toString() });
await client.connect();
await client.query(`drop database if exists ${TEN_DB} with (force)`);
await client.query(`create database ${TEN_DB}`);
await client.end();

node(path.join(API, 'cli.js'), 'migrate');
node(path.join(API, 'cli.js'), 'seed');

// Công cụ ETL từ chối thư mục dữ liệu trong repo.
const tam = mkdtempSync(path.join(tmpdir(), 'dnl-e2e-'));
try {
  const [gia, tho, ra] = ['fake', 'extract', 'transform'].map((x) => path.join(tam, x));
  node(MIGRATE, 'fake', '--out', gia, '--khach', '40', '--seed', '42', '--dinh-dang', 'csv');
  node(MIGRATE, 'extract', '--in', gia, '--out', tho);
  node(MIGRATE, 'transform', '--in', tho, '--out', ra);
  node(MIGRATE, 'load', '--in', ra, '--nguon', tho);
} finally {
  rmSync(tam, { recursive: true, force: true });
}

Object.assign(process.env, {
  NODE_ENV: 'test',
  PORT: '3001',
  DATABASE_URL: dich.toString(),
  REDIS_URL: process.env.TEST_REDIS_URL ?? 'redis://127.0.0.1:6379',
  REDIS_PREFIX: `dnl-e2e:${randomBytes(6).toString('hex')}:`,
  JWT_ACCESS_SECRET: randomBytes(32).toString('base64url'),
  CORS_ORIGINS: 'http://localhost:3000',
  WEB_BASE_URL: 'http://localhost:3000',
  COOKIE_SECURE: 'false',
  // Hộp thư giả và Zalo giả: không gì ra mạng. Vòng nền tắt khi NODE_ENV=test.
  EMAIL_CHE_DO: 'gia',
  ZALO_CHE_DO: 'gia',
  // Khóa giả của plugin website; website.spec.ts ký bằng đúng chuỗi này.
  WEB_KET_NOI_KHOA: 'khoa-web-gia-chi-de-e2e-khong-dung-that',
  ZALO_APP_ID: '360846524940903967',
  ZALO_OA_SECRET: 'oa-secret-gia-chi-de-e2e',
  TICH_HOP_KHOA: randomBytes(32).toString('base64'),
  // S3 giả của compose.yaml (`pnpm db:up`); khóa chỉ dùng trên máy và CI.
  FILE_S3_ENDPOINT: `http://127.0.0.1:${process.env.S3_PORT ?? '7070'}`,
  FILE_S3_REGION: 'us-east-1',
  FILE_S3_BUCKET: 'dnl-dev',
  FILE_S3_ACCESS_KEY_ID: 'dnl_dev_s3',
  FILE_S3_SECRET_ACCESS_KEY: 'dnl_dev_only_s3',
});
await import(pathToFileURL(path.join(API, 'main.js')).href);
