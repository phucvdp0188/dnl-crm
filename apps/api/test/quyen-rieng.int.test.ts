/** S35: quyền cấp riêng theo tài khoản (ADR-004, bổ sung). Dữ liệu giả từ `support/crm.ts`. */
import { randomUUID } from 'node:crypto';
import { and, eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { auditLog } from '../src/db/schema/index.js';
import { createCrmWorld, type CrmWorld, type Res } from './support/crm.js';
import { expectSchema } from './support/openapi.js';

let w: CrmWorld;

beforeAll(async () => {
  w = await createCrmWorld();
});

afterAll(() => w?.close());

const loi = (res: Res, status: number, code: string) => {
  expect(res.status, JSON.stringify(res.body)).toBe(status);
  expect(res.body.code).toBe(code);
};

describe('quyền cấp riêng (S35)', () => {
  const dat = (who: string, userId: string, ma: string, hieu_luc: string | null) =>
    w.call(who, 'PUT', `/v1/user-accounts/${userId}/permissions/${ma}`, { body: { hieu_luc } });
  const coQuyen = async (who: string) =>
    ((await w.call(who, 'GET', '/v1/me')).body.permissions as string[]).includes('KH_PHI');

  it('Admin cấp, thu hồi, bỏ ghi đè; có hiệu lực ngay ở request sau và ghi nhật ký', async () => {
    expect(await coQuyen('TN1')).toBe(false);
    expect(await coQuyen('QL')).toBe(true);

    const cap = await dat('AD', w.id.TN1!, 'KH_PHI', 'cap');
    expect(cap.status, JSON.stringify(cap.body)).toBe(200);
    expectSchema('UserPermissions', cap, 200);
    expect(cap.body.rows).toEqual([
      expect.objectContaining({ ma: 'KH_PHI', theo_vai_tro: false, ghi_de: 'cap', hieu_luc: true }),
    ]);
    expect(await coQuyen('TN1')).toBe(true);

    expect((await dat('AD', w.id.QL!, 'KH_PHI', 'thu_hoi')).status).toBe(200);
    expect(await coQuyen('QL')).toBe(false);

    expect((await dat('AD', w.id.TN1!, 'KH_PHI', null)).status).toBe(200);
    expect((await dat('AD', w.id.QL!, 'KH_PHI', null)).status).toBe(200);
    expect(await coQuyen('TN1')).toBe(false);
    expect(await coQuyen('QL')).toBe(true);

    const nk = await w.tdb.db
      .select()
      .from(auditLog)
      .where(and(eq(auditLog.action, 'user.quyen_rieng'), eq(auditLog.entityId, w.id.TN1!)));
    expect(nk).toHaveLength(2);
  });

  it('chỉ Admin, chỉ mã trong danh sách cho phép, chỉ tài khoản nhân viên', async () => {
    for (const who of ['QL', 'TN1', 'NV1', 'KHA']) {
      expect((await dat(who, w.id.NV1!, 'KH_PHI', 'cap')).status, who).toBe(403);
    }
    expect((await w.call('QL', 'GET', `/v1/user-accounts/${w.id.NV1}/permissions`)).status).toBe(
      403,
    );
    loi(await dat('AD', w.id.NV1!, 'ND_QL', 'cap'), 400, 'quyen_khong_cap_rieng');
    loi(await dat('AD', w.id.NV1!, 'CAIDAT', 'cap'), 400, 'quyen_khong_cap_rieng');
    loi(await dat('AD', w.id.KHA!, 'KH_PHI', 'cap'), 400, 'khong_phai_nhan_vien');
    loi(await dat('AD', w.id.NCC!, 'KH_PHI', 'cap'), 400, 'khong_phai_nhan_vien');
    expect((await dat('AD', randomUUID(), 'KH_PHI', 'cap')).status).toBe(404);
  });
});
