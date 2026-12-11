import { randomUUID } from 'node:crypto';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { expect } from 'vitest';
import { createKhachHang, createUser, DEFAULT_PASSWORD, type NewUser } from './factory.js';
import { login, startApp } from './http.js';
import { createTestDatabase, type TestDatabase } from './test-db.js';
import { testEnv } from './test-env.js';

/**
 * Cây quản lý và khách giả dùng chung cho test CRM:
 *   QL ─┬─ TN1 ─┬─ NV1 (khách K1)
 *       │       └─ NV2 (khách K2)
 *       └─ TN2 ─── NV3 (khách K3)
 *   AD, PL (Nhân viên mảng Pháp lý, quản lý TN2), KE (mảng Kế toán, quản lý TN1),
 *   KHA (khách hàng của K1), NCC
 */
export interface CrmWorld {
  tdb: TestDatabase;
  app: NestFastifyApplication;
  id: Record<string, string>;
  kh: Record<string, string>;
  token: Record<string, string>;
  call: Call;
  close(): Promise<void>;
}

export interface CallOptions {
  body?: unknown;
  headers?: Record<string, string>;
  /** POST: mặc định tạo Idempotency-Key mới; `null` để không gửi. */
  key?: string | null;
  /** PATCH: giá trị If-Match. */
  version?: number;
}

export type Call = (
  who: string | null,
  method: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE',
  url: string,
  opts?: CallOptions,
) => Promise<Res>;

export interface Res {
  status: number;
  // Test đọc nhiều hình dạng response khác nhau; hợp đồng được kiểm ở contract test.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  body: any;
  headers: Record<string, unknown>;
}

export async function createCrmWorld(env: Record<string, string> = {}): Promise<CrmWorld> {
  const tdb = await createTestDatabase();
  const app = await startApp(testEnv({ DATABASE_URL: tdb.url, ...env }));
  const id: Record<string, string> = {};
  const kh: Record<string, string> = {};
  const token: Record<string, string> = {};

  const mk = async (name: string, u: Omit<NewUser, 'username'>) => {
    id[name] = await createUser(tdb.db, { username: name.toLowerCase(), ...u });
  };
  await mk('AD', { role: 'AD' });
  await mk('QL', { role: 'QL' });
  await mk('TN1', { role: 'TN', manager: id.QL });
  await mk('TN2', { role: 'TN', manager: id.QL });
  await mk('NV1', { role: 'NV', manager: id.TN1 });
  await mk('NV2', { role: 'NV', manager: id.TN1 });
  await mk('NV3', { role: 'NV', manager: id.TN2 });
  await mk('PL', { role: 'NV', manager: id.TN2, mang: 'phap_ly' });
  await mk('KE', { role: 'NV', manager: id.TN1, mang: 'ke_toan' });
  await mk('NCC', { role: 'NCC' });
  kh.K1 = await createKhachHang(tdb.db, { code: 'KH9001', nvPhuTrach: id.NV1 });
  kh.K2 = await createKhachHang(tdb.db, { code: 'KH9002', nvPhuTrach: id.NV2 });
  kh.K3 = await createKhachHang(tdb.db, { code: 'KH9003', nvPhuTrach: id.NV3 });
  await mk('KHA', { role: 'KH', khachHangId: kh.K1 });

  let ip = 0;
  for (const name of Object.keys(id)) {
    const res = await login(app, name.toLowerCase(), DEFAULT_PASSWORD, { ip: `10.3.0.${++ip}` });
    expect(res.statusCode, res.body).toBe(200);
    token[name] = res.json<{ access_token: string }>().access_token;
  }

  const call: Call = async (who, method, url, opts = {}) => {
    const headers: Record<string, string> = { ...opts.headers };
    if (who) headers.authorization = `Bearer ${token[who]}`;
    if (method === 'POST' && opts.key !== null) {
      headers['idempotency-key'] = opts.key ?? randomUUID();
    }
    if (opts.version !== undefined) headers['if-match'] = `"${opts.version}"`;
    const res = await app.inject({
      method,
      url,
      headers,
      ...(opts.body === undefined ? {} : { payload: opts.body as object }),
    });
    return {
      status: res.statusCode,
      body: res.body ? res.json() : null,
      headers: res.headers,
    };
  };

  return {
    tdb,
    app,
    id,
    kh,
    token,
    call,
    async close() {
      await app.close();
      await tdb.drop();
    },
  };
}
