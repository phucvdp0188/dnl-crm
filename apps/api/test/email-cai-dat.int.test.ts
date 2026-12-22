/** S61: Cài đặt → Email (`/v1/integrations/email`). Dữ liệu giả, địa chỉ `example.*`, SMTP giả trong tiến trình. */
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { auditLog, tinDi } from '../src/db/schema/index.js';
import { createCrmWorld, type CrmWorld } from './support/crm.js';
import { expectSchema } from './support/openapi.js';
import { taoSmtpGia, type SmtpGia } from './support/smtp-gia.js';

let tat: CrmWorld;
let w: CrmWorld;
let smtp: SmtpGia;

beforeAll(async () => {
  smtp = await taoSmtpGia();
  tat = await createCrmWorld();
});
afterAll(async () => {
  await tat.close();
  await smtp.dong();
});

const thu = (world: CrmWorld, den: string, who = 'AD') =>
  world.call(who, 'POST', '/v1/integrations/email:test', { body: { den } });

describe('email đang tắt', () => {
  it('chỉ CAIDAT; xem được trạng thái; thư thử bị từ chối', async () => {
    for (const ai of ['QL', 'NV1', 'KHA']) {
      expect((await tat.call(ai, 'GET', '/v1/integrations/email')).status).toBe(403);
      expect(
        (await tat.call(ai, 'PATCH', '/v1/integrations/email', { body: { du_tru: 1 } })).status,
      ).toBe(403);
      expect((await thu(tat, 'a@example.net', ai)).status).toBe(403);
    }
    const r = await tat.call('AD', 'GET', '/v1/integrations/email');
    expect(r.status).toBe(200);
    expectSchema('EmailStatus', r, 200);
    expect(r.body).toMatchObject({ che_do: 'tat', may_chu: null, du_tru: 30 });
    const t = await thu(tat, 'a@example.net');
    expect([t.status, t.body.code]).toEqual([409, 'email_chua_bat']);
    expect(await tat.tdb.db.select().from(tinDi)).toHaveLength(0);
  });
});

describe('danh sách cho phép', () => {
  beforeAll(async () => {
    w = await createCrmWorld({
      EMAIL_CHE_DO: 'danh_sach',
      SMTP_HOST: '127.0.0.1',
      SMTP_PORT: String(smtp.port),
      SMTP_USER: 'nguoi-dung-smtp',
      SMTP_PASS: 'mat-khau-gia-chi-de-test',
      EMAIL_FROM: 'ketoan@example.com',
      EMAIL_CHO_PHEP: 'toi@example.com',
      EMAIL_CHUYEN_HUONG: 'toi@example.com',
      EMAIL_GIOI_HAN_NGAY: '3',
    });
  });
  afterAll(async () => {
    await w.close();
  });
  beforeEach(async () => {
    await w.tdb.db.delete(tinDi);
    smtp.thu.length = 0;
  });

  it('không lộ tài khoản, mật khẩu SMTP; sửa dự trữ có nhật ký', async () => {
    const r = await w.call('AD', 'PATCH', '/v1/integrations/email', { body: { du_tru: 5 } });
    expect(r.status).toBe(200);
    expectSchema('EmailStatus', r, 200);
    expect(r.body).toMatchObject({
      che_do: 'danh_sach',
      may_chu: `127.0.0.1:${smtp.port}`,
      cho_phep: ['toi@example.com'],
      gioi_han_ngay: 3,
      du_tru: 5,
      con_lai: 3,
    });
    expect(JSON.stringify(r.body)).not.toMatch(/nguoi-dung-smtp|mat-khau-gia/);
    expect(
      await w.tdb.db.select().from(auditLog).where(eq(auditLog.action, 'cai_dat.email')),
    ).toHaveLength(1);
    for (const body of [{ du_tru: -1 }, { du_tru: 1, gioi_han_ngay: 999 }]) {
      expect((await w.call('AD', 'PATCH', '/v1/integrations/email', { body })).status).toBe(400);
    }
  });

  it('thư thử qua hàng rào: ghi hàng đợi, hết hạn mức thì không gửi, quá lượt thì 429', async () => {
    for (const den of ['a@example.net, b@example.net', 'khong-phai-email', '']) {
      expect((await thu(w, den)).status).toBe(400);
    }
    const r = await thu(w, 'khach@example.net');
    expect(r.status).toBe(200);
    expectSchema('EmailTestResult', r, 200);
    expect(r.body).toMatchObject({ ok: true, loi: null, chuyen_huong: true, gia: false });
    expect(smtp.thu).toHaveLength(1);
    const [t] = await w.tdb.db.select().from(tinDi).where(eq(tinDi.id, r.body.tin_id));
    expect(t).toMatchObject({ trangThai: 'da_gui', loai: 'thu_he_thong' });
    const audit = await w.tdb.db.select().from(auditLog).where(eq(auditLog.action, 'email.thu'));
    expect(JSON.stringify(audit)).not.toContain('khach@example.net');

    await thu(w, 'toi@example.com');
    await thu(w, 'toi@example.com');
    const het = await thu(w, 'toi@example.com');
    expect(het.body).toMatchObject({ ok: false, loi: 'het_han_muc', tin_id: null });
    expect(smtp.thu).toHaveLength(3);
    await thu(w, 'toi@example.com');
    expect((await thu(w, 'toi@example.com')).status).toBe(429);
  });
});

describe('hộp thư giả', () => {
  let gia: CrmWorld;
  beforeAll(async () => {
    gia = await createCrmWorld({ EMAIL_CHE_DO: 'gia' });
  });
  afterAll(async () => {
    await gia.close();
  });

  it('thư thử chạy được và ghi `gia`', async () => {
    const r = await thu(gia, 'a@example.net');
    expect(r.body).toMatchObject({ ok: true, gia: true });
    const [t] = await gia.tdb.db.select().from(tinDi).where(eq(tinDi.id, r.body.tin_id));
    expect(t!.ketQuaMa).toBe('gia');
  });
});
