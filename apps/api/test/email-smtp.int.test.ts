/**
 * S7-M3 lát a: `jobs:daily` gửi thư nhắc nợ qua cổng SMTP vào máy SMTP giả, đếm hạn mức bằng Redis.
 * Dữ liệu giả, địa chỉ `example.*`.
 */
import { cong_ngay, EMAIL_DU_TRU, ngay_viet_nam } from '@dnl/domain';
import { eq } from 'drizzle-orm';
import { Redis } from 'ioredis';
import { randomBytes } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { loadEmailEnv } from '../src/config/env.js';
import {
  congNo,
  khachHang,
  nhacNo,
  ruiRoNo,
  ruiRoNoNhatKy,
  thongBao,
} from '../src/db/schema/index.js';
import { chayHangNgay } from '../src/jobs/daily.js';
import type { EmailSender } from '../src/tich-hop/email/email-sender.js';
import { chayJobHangNgay, guiThuThu } from '../src/tich-hop/email/lenh-cli.js';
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

const xoaNhatKy = () => w.tdb.db.delete(nhacNo).where(eq(nhacNo.loai, 'tu_dong'));
const datEmail = (id: string, email: string) =>
  w.tdb.db.update(khachHang).set({ email }).where(eq(khachHang.id, id));
const TAT_CA = { EMAIL_CHO_PHEP: 'chu@example.com,k1@example.net,k2@example.net' };
const nguoiNhan = () => smtp.thu.flatMap((t) => t.rcpt).sort();

describe('không mất mốc khi chưa gửi được', () => {
  beforeEach(async () => {
    smtp.thu.length = 0;
    await xoaNhatKy();
    await datEmail(w.kh.K1!, 'k1@example.net');
    await datEmail(w.kh.K2!, 'k2@example.net');
  });

  it('T1: lần chạy thứ hai chen vào lúc lần đầu đang gửi không ghi khách mà nó không có chỗ gửi', async () => {
    const goc = cong({ ...TAT_CA, EMAIL_GIOI_HAN_NGAY: String(EMAIL_DU_TRU + 1) });
    let chen: Awaited<ReturnType<typeof chayHangNgay>> | undefined;
    const email: EmailSender = {
      quotaConLai: () => goc.quotaConLai(),
      sanSang: () => goc.sanSang(),
      gui: (t) => goc.gui(t),
      giuCho: async (den, duTru) => {
        const giu = await goc.giuCho(den, duTru);
        if (!giu.ok) return giu;
        return {
          ok: true,
          gui: async (t) => {
            chen = await chayHangNgay(w.tdb.db, HOM_NAY, { email: goc });
            return giu.gui(t);
          },
        };
      },
    };
    const r = await chayHangNgay(w.tdb.db, HOM_NAY, { email });
    expect(r).toMatchObject({ nhac_no_da_gui: 1, nhac_no_loi: false });
    expect(chen).toMatchObject({ nhac_no_da_gui: 0, nhac_no_loi: false });
    expect((await ghiTuDong()).map((g) => g.ketQua)).toEqual(['Đã gửi']);

    const sau = await chayHangNgay(w.tdb.db, HOM_NAY, { email: cong(TAT_CA) });
    expect(sau.nhac_no_da_gui).toBe(1);
    expect(nguoiNhan()).toEqual(['k1@example.net', 'k2@example.net']);
  });

  it('T2: địa chỉ sai không ghi mốc, báo NV một lần, sửa xong thì gửi', async () => {
    await datEmail(w.kh.K1!, 'khong-phai-email');
    const email = cong(TAT_CA);
    for (const daGui of [1, 0]) {
      const r = await chayHangNgay(w.tdb.db, HOM_NAY, { email });
      expect(r).toMatchObject({ nhac_no_da_gui: daGui, nhac_no_loi: true });
    }
    expect((await ghiTuDong()).map((g) => g.khachHangId)).toEqual([w.kh.K2]);
    const bao = (await w.tdb.db.select().from(thongBao)).filter((t) =>
      t.tieuDe.startsWith('Chưa gửi được nhắc nợ'),
    );
    expect(new Set(bao.map((t) => t.userId)).size).toBe(bao.length);
    expect(bao.length).toBeGreaterThanOrEqual(1);

    await datEmail(w.kh.K1!, 'k1@example.net');
    const sau = await chayHangNgay(w.tdb.db, HOM_NAY, { email });
    expect(sau).toMatchObject({ nhac_no_da_gui: 1, nhac_no_loi: false });
  });

  it('T2: máy chủ SMTP không kết nối được, hoặc Redis lỗi lúc giữ chỗ: không ghi mốc, lần sau gửi', async () => {
    const tat = await taoSmtpGia();
    await tat.dong();
    const hongSmtp = cong({ ...TAT_CA, SMTP_PORT: String(tat.port) });
    const goc = cong(TAT_CA);
    const hongRedis: EmailSender = {
      quotaConLai: () => goc.quotaConLai(),
      sanSang: () => goc.sanSang(),
      gui: (t) => goc.gui(t),
      giuCho: () => Promise.resolve({ ok: false, loi: 'redis_loi' }),
    };
    for (const email of [hongSmtp, hongRedis]) {
      const r = await chayHangNgay(w.tdb.db, HOM_NAY, { email });
      expect(r).toMatchObject({ nhac_no_da_gui: 0, nhac_no_loi: true });
      expect(await ghiTuDong()).toHaveLength(0);
    }
    const sau = await chayHangNgay(w.tdb.db, HOM_NAY, { email: goc });
    expect(sau).toMatchObject({ nhac_no_da_gui: 2, nhac_no_loi: false });
  });
});

describe('nối dây lệnh CLI', () => {
  const moiTruong = (them: Record<string, string> = {}) => ({
    EMAIL_CHE_DO: 'danh_sach',
    SMTP_HOST: '127.0.0.1',
    SMTP_PORT: String(smtp.port),
    EMAIL_FROM: 'ketoan@gui.example.com',
    EMAIL_CHO_PHEP: 'chu@example.com',
    EMAIL_CHUYEN_HUONG: 'chu@example.com',
    REDIS_URL: TEST_REDIS_URL,
    REDIS_PREFIX: `dnl-test:${randomBytes(6).toString('hex')}:`,
    ...them,
  });

  it('jobs:daily: dựng cổng từ env và gửi qua hàng rào; tat thì không gửi, không ghi', async () => {
    await xoaNhatKy();
    smtp.thu.length = 0;
    const tat = await chayJobHangNgay(w.tdb.db, moiTruong({ EMAIL_CHE_DO: 'tat' }));
    expect(tat).toMatchObject({ nhac_no_bat: true, nhac_no_da_gui: 0 });
    expect(await ghiTuDong()).toHaveLength(0);

    const r = await chayJobHangNgay(w.tdb.db, moiTruong());
    expect(r).toMatchObject({ nhac_no_da_gui: 2, nhac_no_loi: false });
    expect(nguoiNhan()).toEqual(['chu@example.com', 'chu@example.com']);
  });

  it('jobs:daily: cấu hình sai hoặc thiếu REDIS_URL thì dừng cả job', async () => {
    await expect(chayJobHangNgay(w.tdb.db, moiTruong({ EMAIL_CHO_PHEP: '' }))).rejects.toThrow(
      /EMAIL_CHO_PHEP/,
    );
    await expect(chayJobHangNgay(w.tdb.db, moiTruong({ REDIS_URL: '' }))).rejects.toThrow(
      /REDIS_URL/,
    );
  });

  it('email:thu: gửi một thư qua hàng rào; chế độ không gửi ra ngoài, thiếu địa chỉ, lỗi gửi đều báo lỗi', async () => {
    smtp.thu.length = 0;
    expect(await guiThuThu('khach@example.net', moiTruong())).toMatch(/chuyển hướng.*Message-ID/s);
    expect(nguoiNhan()).toEqual(['chu@example.com']);
    await expect(guiThuThu(undefined, moiTruong())).rejects.toThrow(/Cú pháp/);
    for (const EMAIL_CHE_DO of ['tat', 'gia']) {
      await expect(guiThuThu('a@example.net', moiTruong({ EMAIL_CHE_DO }))).rejects.toThrow(
        /không gửi thư ra ngoài/,
      );
    }
    await expect(guiThuThu('rac', moiTruong())).rejects.toThrow(/dia_chi_sai/);
    expect(smtp.thu).toHaveLength(1);
  });
});

describe('rủi ro nợ qua hàng rào', () => {
  let so = 0;
  const khachRuiRo = async () => {
    const [k] = await w.tdb.db
      .insert(khachHang)
      .values({
        code: `KHRR${++so}`,
        tenDn: `Khách rủi ro ${so}`,
        email: `rr${so}@example.net`,
        nvPhuTrach: w.id.NV1!,
      })
      .returning({ id: khachHang.id });
    await w.tdb.db.insert(congNo).values({
      code: `CNRR${so}`,
      khachHangId: k!.id,
      nguon: 'no_cu',
      ky: '2026-01',
      loaiKy: 'thang',
      ngayDauKy: '2026-01-01',
      soTien: '4000000',
      tongTien: '4000000',
      hanTt: cong_ngay(HOM_NAY, -200),
      trangThai: 'chua_thu',
    });
    return k!.id;
  };
  const nhatKy = async (khach: string) => {
    const [hs] = await w.tdb.db.select().from(ruiRoNo).where(eq(ruiRoNo.khachHangId, khach));
    expect(hs).toBeTruthy();
    const nk = await w.tdb.db
      .select()
      .from(ruiRoNoNhatKy)
      .where(eq(ruiRoNoNhatKy.ruiRoNoId, hs!.id));
    return nk.map((n) => n.noiDung).join('\n');
  };
  const thongBaoNo = (khach: string) =>
    w.tdb.db.select().from(nhacNo).where(eq(nhacNo.khachHangId, khach));

  beforeAll(async () => {
    await w.call('AD', 'PUT', '/v1/settings/dunning', {
      body: { bat: false, moc: [7, 15, 30], han_don: 30, kem_qr: false, toi_da_thang: 3 },
    });
    const g = await w.call('AD', 'GET', '/v1/settings/debt-risk');
    const r = await w.call('AD', 'PUT', '/v1/settings/debt-risk', {
      body: { ...g.body, bat: true, m1: 3, m2: 6, m3: 9, nguong: 0, gui_tb: true, tao_viec: true },
    });
    expect(r.status).toBe(200);
  });

  it('thư thông báo nợ đi qua hàng rào: chuyển hướng và ghi nhãn chuyển hướng', async () => {
    smtp.thu.length = 0;
    const khach = await khachRuiRo();
    const r = await chayHangNgay(w.tdb.db, HOM_NAY, { email: cong() });
    expect(r).toMatchObject({ rui_ro_bat: true, rui_ro_loi: false });
    expect(nguoiNhan()).toEqual(['chu@example.com']);
    expect((await thongBaoNo(khach)).map((n) => n.ketQua)).toEqual([
      'Đã gửi (chuyển hướng staging)',
    ]);
  });

  it('hết hạn mức: hồ sơ vẫn mở, không ghi thông báo đã gửi, ghi nhật ký hồ sơ và báo gửi tay', async () => {
    smtp.thu.length = 0;
    const email = cong({ EMAIL_GIOI_HAN_NGAY: '1' });
    const a = await khachRuiRo();
    const b = await khachRuiRo();
    const r = await chayHangNgay(w.tdb.db, HOM_NAY, { email });
    expect(r).toMatchObject({ rui_ro_bat: true, rui_ro_loi: true });
    expect(smtp.thu).toHaveLength(1);
    const ghi = [await thongBaoNo(a), await thongBaoNo(b)];
    expect(ghi.map((g) => g.length).sort()).toEqual([0, 1]);
    const khongGui = ghi[0]!.length ? b : a;
    expect(await nhatKy(khongGui)).toContain('chưa gửi thông báo nợ lần 2 (hết hạn mức');
    expect(
      (await w.tdb.db.select().from(thongBao)).filter((t) =>
        t.tieuDe.startsWith('Cần gửi tay thông báo nợ lần 2'),
      ).length,
    ).toBeGreaterThanOrEqual(1);
  });

  it('máy chủ SMTP không kết nối được: hồ sơ vẫn mở, không ghi thông báo đã gửi', async () => {
    const tat = await taoSmtpGia();
    await tat.dong();
    const khach = await khachRuiRo();
    const r = await chayHangNgay(w.tdb.db, HOM_NAY, {
      email: cong({ SMTP_PORT: String(tat.port) }),
    });
    expect(r).toMatchObject({ rui_ro_bat: true, rui_ro_loi: true });
    expect(await thongBaoNo(khach)).toHaveLength(0);
    expect(await nhatKy(khach)).toContain('máy chủ email lỗi');
  });
});
