/**
 * S7-M3 lát a: `jobs:daily` gửi thư nhắc nợ qua cổng SMTP vào máy SMTP giả, đếm hạn mức bằng Redis.
 * Dữ liệu giả, địa chỉ `example.*`.
 */
import { cong_ngay, EMAIL_DU_TRU, ngay_viet_nam } from '@dnl/domain';
import { eq } from 'drizzle-orm';
import { Redis } from 'ioredis';
import { randomBytes } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { loadEmailEnv } from '../src/config/env.js';
import { congNo, khachHang, nhacNo } from '../src/db/schema/index.js';
import { chayHangNgay } from '../src/jobs/daily.js';
import { SmtpEmailSender } from '../src/tich-hop/email/smtp-email-sender.js';
import { createCrmWorld, type CrmWorld } from './support/crm.js';
import { taoSmtpGia, tieuDeCua, type SmtpGia } from './support/smtp-gia.js';
import { TEST_REDIS_URL } from './support/test-env.js';

let w: CrmWorld;
let smtp: SmtpGia;
const HOM_NAY = ngay_viet_nam();
const moRedis: Redis[] = [];

const cong = (them: Record<string, string> = {}) => {
  const redis = new Redis(TEST_REDIS_URL, {
    keyPrefix: `dnl-test:${randomBytes(6).toString('hex')}:`,
  });
  moRedis.push(redis);
  return new SmtpEmailSender(
    loadEmailEnv({
      EMAIL_CHE_DO: 'danh_sach',
      SMTP_HOST: '127.0.0.1',
      SMTP_PORT: String(smtp.port),
      EMAIL_FROM: 'ketoan@gui.example.com',
      EMAIL_CHO_PHEP: 'chu@example.com',
      EMAIL_CHUYEN_HUONG: 'chu@example.com',
      ...them,
    }),
    redis,
  );
};
const ghiTuDong = () => w.tdb.db.select().from(nhacNo).where(eq(nhacNo.loai, 'tu_dong'));

beforeAll(async () => {
  smtp = await taoSmtpGia();
  w = await createCrmWorld();
  let seq = 0;
  for (const [khach, email] of [
    [w.kh.K1!, 'k1@example.net'],
    [w.kh.K2!, 'k2@example.net'],
  ] as const) {
    await w.tdb.db.update(khachHang).set({ email }).where(eq(khachHang.id, khach));
    await w.tdb.db.insert(congNo).values({
      code: `CNE${++seq}`,
      khachHangId: khach,
      nguon: 'no_cu',
      ky: '2026-04',
      loaiKy: 'thang',
      ngayDauKy: '2026-04-01',
      soTien: '1000000',
      tongTien: '1000000',
      hanTt: cong_ngay(HOM_NAY, -20),
      trangThai: 'chua_thu',
    });
  }
  const r = await w.call('AD', 'PUT', '/v1/settings/dunning', {
    body: { bat: true, moc: [7, 15, 30], han_don: 30, kem_qr: false, toi_da_thang: 3 },
  });
  expect(r.status).toBe(200);
});
afterAll(async () => {
  for (const r of moRedis) r.disconnect();
  await w.close();
  await smtp.dong();
});

describe('nhắc nợ qua SMTP', () => {
  it('hạn mức chỉ đủ một thư: gửi một, khách còn lại không bị ghi nên không mất mốc', async () => {
    // Cả hai địa chỉ khách nằm trong danh sách nên thư đi thẳng, không chuyển hướng.
    const email = cong({
      EMAIL_GIOI_HAN_NGAY: String(EMAIL_DU_TRU + 1),
      EMAIL_CHO_PHEP: 'chu@example.com,k1@example.net,k2@example.net',
    });
    const r = await chayHangNgay(w.tdb.db, HOM_NAY, { email });
    expect(r).toMatchObject({ nhac_no_bat: true, nhac_no_da_gui: 1, nhac_no_loi: false });
    expect(smtp.thu).toHaveLength(1);
    const ghi = await ghiTuDong();
    expect(ghi.map((g) => g.ketQua)).toEqual(['Đã gửi']);
    expect(await email.quotaConLai()).toBe(EMAIL_DU_TRU);
  });

  it('còn hạn mức: khách còn lại nhận thư, chuyển hướng về hộp được phép, ghi nhãn chuyển hướng', async () => {
    smtp.thu.length = 0;
    const r = await chayHangNgay(w.tdb.db, HOM_NAY, { email: cong() });
    expect(r).toMatchObject({ nhac_no_da_gui: 1, nhac_no_loi: false });
    expect(smtp.thu.map((t) => t.rcpt)).toEqual([['chu@example.com']]);
    expect(tieuDeCua(smtp.thu[0]!.data)).toMatch(/^\[staging\] /);
    expect(smtp.thu[0]!.data).not.toContain('@example.net');
    const ghi = await ghiTuDong();
    expect(ghi.map((g) => g.ketQua)).toEqual(['Đã gửi', 'Đã gửi (chuyển hướng staging)']);
    expect(new Set(ghi.map((g) => g.khachHangId))).toEqual(new Set([w.kh.K1, w.kh.K2]));
  });
});
