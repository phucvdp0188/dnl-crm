import type { Redis } from 'ioredis';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { taoSmtpGia, tieuDeCua, type SmtpGia } from '../../../test/support/smtp-gia.js';
import { loadEmailEnv } from '../../config/env.js';
import { HopThuGia } from './email-sender.js';
import { SmtpEmailSender, taoCongGui } from './smtp-email-sender.js';

let smtp: SmtpGia;
beforeAll(async () => {
  smtp = await taoSmtpGia();
});
afterAll(async () => {
  await smtp.dong();
});
beforeEach(() => {
  smtp.thu.length = 0;
  smtp.tuChoi = false;
});

/** Redis giả đủ cho bộ đếm: `get` và `multi().incrby().expire().exec()`. */
function redisGia(hong = false) {
  const kho = new Map<string, number>();
  const hetHan = new Map<string, number>();
  const redis = {
    get: (k: string) => Promise.resolve(kho.has(k) ? String(kho.get(k)) : null),
    decrby(k: string, n: number) {
      kho.set(k, (kho.get(k) ?? 0) - n);
      return Promise.resolve(kho.get(k)!);
    },
    multi() {
      let tong = 0;
      const chuoi = {
        incrby(k: string, n: number) {
          tong = (kho.get(k) ?? 0) + n;
          kho.set(k, tong);
          return chuoi;
        },
        expire(k: string, giay: number) {
          hetHan.set(k, giay);
          return chuoi;
        },
        exec: () =>
          hong
            ? Promise.reject(new Error('Redis hỏng'))
            : Promise.resolve([
                [null, tong],
                [null, 1],
              ]),
      };
      return chuoi;
    },
  };
  return { redis: redis as unknown as Redis, kho, hetHan };
}

const cauHinh = (them: Record<string, string> = {}) =>
  loadEmailEnv({
    EMAIL_CHE_DO: 'danh_sach',
    SMTP_HOST: '127.0.0.1',
    SMTP_PORT: String(smtp.port),
    EMAIL_FROM: 'ketoan@gui.example.com',
    EMAIL_FROM_NAME: 'Kế toán thử',
    EMAIL_REPLY_TO: 'tra-loi@example.com',
    EMAIL_CHO_PHEP: 'chu@example.com, ban@noibo.example.com',
    EMAIL_CHUYEN_HUONG: 'chu@example.com',
    ...them,
  });
const cong = (them: Record<string, string> = {}, r = redisGia(), homNay?: () => string) =>
  new SmtpEmailSender(cauHinh(them), r.redis, homNay);
const thu = (den: string) => ({ den, tieuDe: 'Nhac no', noiDung: 'Noi dung thu' });

describe('chế độ gửi', () => {
  it('tat: không có cổng; gia: hộp thư giả; cả hai không đụng Redis', () => {
    const khongGoi = () => {
      throw new Error('không được mở Redis');
    };
    expect(taoCongGui(loadEmailEnv({}), khongGoi)).toBeUndefined();
    expect(taoCongGui(loadEmailEnv({ EMAIL_CHE_DO: 'gia' }), khongGoi)).toBeInstanceOf(HopThuGia);
    expect(taoCongGui(cauHinh(), () => redisGia().redis)).toBeInstanceOf(SmtpEmailSender);
  });

  it('danh_sach: địa chỉ được phép (không phân biệt hoa thường) nhận đúng thư', async () => {
    for (const den of ['Chu@Example.com', 'ban@noibo.example.com']) {
      const r = await cong().gui(thu(den));
      expect(r).toMatchObject({ ok: true, chuyenHuong: false });
      expect(r.id).toBeTruthy();
    }
    expect(smtp.thu.map((t) => t.rcpt)).toEqual([['Chu@example.com'], ['ban@noibo.example.com']]);
    expect(tieuDeCua(smtp.thu[0]!.data)).toBe('Nhac no');
    expect(smtp.thu[0]!.data).toContain('Reply-To: tra-loi@example.com');
  });

  it('danh_sach: địa chỉ khác chuyển hướng, tiêu đề [staging], thư không còn địa chỉ gốc', async () => {
    for (const den of [
      'khach@khach-that.example.net',
      'chu@example.com, khach@khach-that.example.net',
      'khac@noibo.example.com',
      'chu@example.com.khach.example.net',
    ]) {
      expect(await cong().gui(thu(den))).toMatchObject({ ok: true, chuyenHuong: true });
    }
    for (const t of smtp.thu) {
      expect(t.rcpt).toEqual(['chu@example.com']);
      expect(tieuDeCua(t.data)).toBe('[staging] Nhac no');
      expect(t.data).not.toMatch(/khach-that|khac@|khach\.example/);
    }
  });

  it('danh_sach không đặt chuyển hướng: bỏ qua, không mở kết nối', async () => {
    const r = await cong({ EMAIL_CHUYEN_HUONG: '' }).gui(thu('khach@khach-that.example.net'));
    expect(r).toEqual({ ok: false, loi: 'bo_qua' });
    expect(smtp.thu).toHaveLength(0);
  });

  it('that: gửi thẳng, kể cả nhiều địa chỉ trong một ô', async () => {
    const c = cong({ EMAIL_CHE_DO: 'that' });
    expect(await c.gui(thu('a@example.org; b@example.org'))).toMatchObject({ ok: true });
    expect(smtp.thu[0]!.rcpt).toEqual(['a@example.org', 'b@example.org']);
  });

  it('địa chỉ sai dạng: không gửi cho ai', async () => {
    const c = cong({ EMAIL_CHE_DO: 'that' });
    for (const den of [
      '',
      'khong-phai-email',
      'chu@example.com <khach@example.org>',
      '"a,b"@example.org',
      'a@example.org\r\nBcc: b@example.org',
      'chu@example.com, rac',
      'a%b@example.org',
    ]) {
      expect(await c.gui(thu(den)), den).toEqual({ ok: false, loi: 'dia_chi_sai' });
    }
    expect(smtp.thu).toHaveLength(0);
  });
});

describe('hạn mức ngày', () => {
  it('đếm theo người nhận, hết thì không gửi; sang ngày mới đếm lại; khóa tự hết hạn 48 giờ', async () => {
    const r = redisGia();
    let ngay = '2026-12-11';
    const c = cong({ EMAIL_GIOI_HAN_NGAY: '2' }, r, () => ngay);
    expect(await c.quotaConLai()).toBe(2);
    expect((await c.gui(thu('chu@example.com'))).ok).toBe(true);
    expect(await c.quotaConLai()).toBe(1);
    expect((await c.gui(thu('chu@example.com'))).ok).toBe(true);
    expect(await c.gui(thu('chu@example.com'))).toEqual({ ok: false, loi: 'het_han_muc' });
    expect(await c.quotaConLai()).toBe(0);
    expect(smtp.thu).toHaveLength(2);
    expect(r.hetHan.get('email:dem:2026-12-11')).toBe(172_800);

    ngay = '2026-12-12';
    expect(await c.quotaConLai()).toBe(2);
    expect((await c.gui(thu('chu@example.com'))).ok).toBe(true);
  });

  it('Redis lỗi: không gửi', async () => {
    const r = await cong({}, redisGia(true)).gui(thu('chu@example.com'));
    expect(r).toEqual({ ok: false, loi: 'redis_loi' });
    expect(smtp.thu).toHaveLength(0);
  });
});

describe('giữ chỗ (T1)', () => {
  it('giữ chỗ tính ngay, không gửi gì; hai lần giữ song song không vượt trần, chỗ bị từ chối được trả lại', async () => {
    const r = redisGia();
    const c = cong({ EMAIL_GIOI_HAN_NGAY: '3' }, r);
    const [a, b] = await Promise.all([
      c.giuCho('chu@example.com', 2),
      c.giuCho('chu@example.com', 2),
    ]);
    expect([a.ok, b.ok].filter(Boolean)).toHaveLength(1);
    expect(await c.quotaConLai()).toBe(2);
    expect(await c.giuCho('chu@example.com', 2)).toEqual({ ok: false, loi: 'het_han_muc' });
    expect(await c.quotaConLai()).toBe(2);
    expect(smtp.thu).toHaveLength(0);
  });

  it('ô nhiều địa chỉ tốn đủ lượt; không đủ chỗ thì không gửi cho ai', async () => {
    const c = cong({ EMAIL_GIOI_HAN_NGAY: '1' });
    expect(await c.giuCho('chu@example.com; ban@noibo.example.com')).toEqual({
      ok: false,
      loi: 'het_han_muc',
    });
    expect(await c.quotaConLai()).toBe(1);
  });

  it('chỗ đã giữ gửi đúng một thư qua hàng rào, không đếm thêm', async () => {
    const c = cong({ EMAIL_GIOI_HAN_NGAY: '5' });
    const giu = await c.giuCho('khach@khach-that.example.net');
    if (!giu.ok) throw new Error(giu.loi);
    expect(await c.quotaConLai()).toBe(4);
    expect(await giu.gui({ tieuDe: 'Nhac no', noiDung: 'x' })).toMatchObject({
      ok: true,
      chuyenHuong: true,
    });
    expect(await giu.gui({ tieuDe: 'Nhac no', noiDung: 'x' })).toEqual({
      ok: false,
      loi: 'da_dung',
    });
    expect(smtp.thu.map((t) => t.rcpt)).toEqual([['chu@example.com']]);
    expect(await c.quotaConLai()).toBe(4);
  });

  it('địa chỉ sai, hàng rào, Redis lỗi: báo ngay lúc giữ chỗ', async () => {
    expect(await cong().giuCho('rac')).toEqual({ ok: false, loi: 'dia_chi_sai' });
    expect(await cong({ EMAIL_CHUYEN_HUONG: '' }).giuCho('a@example.org')).toEqual({
      ok: false,
      loi: 'bo_qua',
    });
    expect(await cong({}, redisGia(true)).giuCho('chu@example.com')).toEqual({
      ok: false,
      loi: 'redis_loi',
    });
  });
});

describe('kiểm máy chủ', () => {
  it('sanSang: kết nối được thì ok, không gửi gì; không kết nối được thì mã ngắn', async () => {
    expect(await cong().sanSang()).toEqual({ ok: true });
    expect(smtp.thu).toHaveLength(0);
    const tat = await taoSmtpGia();
    await tat.dong();
    const r = await cong({ SMTP_PORT: String(tat.port) }).sanSang();
    expect(r.ok).toBe(false);
    expect(r.loi).toMatch(/^[A-Z_]+$/);
  });

  it('máy chủ ngoài danh sách nội bộ không chịu STARTTLS: không gửi trần', async () => {
    // 127.0.0.2 vẫn là máy này nhưng không thuộc danh sách được miễn TLS.
    const ngoai = await taoSmtpGia('127.0.0.2');
    try {
      const c = cong({
        EMAIL_CHE_DO: 'that',
        SMTP_HOST: '127.0.0.2',
        SMTP_PORT: String(ngoai.port),
        EMAIL_XAC_NHAN_GUI_THAT: 'gui-that-toi-khach-hang',
      });
      expect(await c.sanSang()).toEqual({ ok: false, loi: 'smtp_502' });
      expect(await c.gui(thu('a@example.org'))).toMatchObject({ ok: false, loi: 'smtp_502' });
      expect(ngoai.thu).toHaveLength(0);
    } finally {
      await ngoai.dong();
    }
  });
});

describe('lỗi SMTP', () => {
  it('chỉ trả mã ngắn, không lộ địa chỉ hay message của máy chủ', async () => {
    smtp.tuChoi = true;
    const r = await cong().gui(thu('chu@example.com'));
    expect(r).toMatchObject({ ok: false, loi: 'smtp_550' });
    expect(JSON.stringify(r)).not.toContain('@');
  });

  it('không kết nối được: mã ngắn', async () => {
    const dong = await taoSmtpGia();
    await dong.dong();
    const r = await cong({ SMTP_PORT: String(dong.port) }).gui(thu('chu@example.com'));
    expect(r.ok).toBe(false);
    expect(r.loi).toMatch(/^[A-Z_]+$/);
  });
});
