import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { taoSmtpGia, tieuDeCua, type SmtpGia } from '../../../test/support/smtp-gia.js';
import { loadEmailEnv } from '../../config/env.js';
import { HopThuGia } from './email-sender.js';
import { phan_loai_loi, SmtpEmailSender, taoCongGui } from './smtp-email-sender.js';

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
const cong = (them: Record<string, string> = {}) => new SmtpEmailSender(cauHinh(them));
const thu = (den: string) => ({ den, tieuDe: 'Nhac no', noiDung: 'Noi dung thu' });

describe('chế độ gửi', () => {
  it('tat: không có cổng; gia: hộp thư giả; còn lại: SMTP với trần ngày', () => {
    expect(taoCongGui(loadEmailEnv({}))).toBeUndefined();
    expect(taoCongGui(loadEmailEnv({ EMAIL_CHE_DO: 'gia' }))).toBeInstanceOf(HopThuGia);
    const c = taoCongGui(cauHinh({ EMAIL_GIOI_HAN_NGAY: '7' }));
    expect(c).toBeInstanceOf(SmtpEmailSender);
    expect(c!.gioiHanNgay).toBe(7);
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
    expect(r).toEqual({ ok: false, loi: 'bo_qua', kieu: 'chan' });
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
      expect(await c.gui(thu(den)), den).toEqual({ ok: false, loi: 'dia_chi_sai', kieu: 'chan' });
    }
    expect(smtp.thu).toHaveLength(0);
  });
});

describe('kiểm người nhận trước khi xếp tin', () => {
  it('đếm người thực nhận, không mở kết nối', () => {
    expect(cong({ EMAIL_CHE_DO: 'that' }).kiemNguoiNhan('a@example.org; b@example.org')).toEqual({
      ok: true,
      so: 2,
    });
    // Chuyển hướng gộp về một hộp nên chỉ tốn một lượt.
    expect(cong().kiemNguoiNhan('a@example.org; b@example.org')).toEqual({ ok: true, so: 1 });
    expect(cong().kiemNguoiNhan('rac')).toEqual({ ok: false, loi: 'dia_chi_sai' });
    expect(cong({ EMAIL_CHUYEN_HUONG: '' }).kiemNguoiNhan('a@example.org')).toEqual({
      ok: false,
      loi: 'bo_qua',
    });
    expect(smtp.thu).toHaveLength(0);
  });

  it('gửi kèm bản HTML khi có', async () => {
    await cong().gui({ ...thu('chu@example.com'), html: '<p>Noi dung thu</p>' });
    expect(smtp.thu[0]!.data).toContain('multipart/alternative');
  });
});

describe('phân loại lỗi: chỉ thử lại khi chắc thư chưa đi', () => {
  it.each([
    [{ code: 'ESOCKET', syscall: 'connect', command: 'CONN' }, 'ket_noi'],
    [{ code: 'EDNS', command: 'CONN' }, 'ket_noi'],
    [{ code: 'ETIMEDOUT', timeoutType: 'GREETING_TIMEOUT', command: 'CONN' }, 'ket_noi'],
    [{ code: 'EAUTH', responseCode: 535, command: 'AUTH PLAIN' }, 'ket_noi'],
    [{ code: 'EENVELOPE', responseCode: 450, command: 'RCPT TO' }, 'tam'],
    [{ code: 'EMESSAGE', responseCode: 550, command: 'DATA' }, 'tu_choi'],
    // Quá giờ hoặc đứt giữa lúc truyền: nodemailer cũng ghi `CONN`, thư có thể đã đi.
    [{ code: 'ETIMEDOUT', timeoutType: 'SOCKET_TIMEOUT', command: 'CONN' }, 'khong_ro'],
    [{ code: 'ECONNECTION', command: 'CONN' }, 'khong_ro'],
    [{ code: 'ESOCKET', syscall: 'read', command: 'CONN' }, 'khong_ro'],
    [new Error('lạ'), 'khong_ro'],
  ])('%o → %s', (loi, kieu) => {
    expect(phan_loai_loi(loi).kieu).toBe(kieu);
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
    expect(r).toMatchObject({ ok: false, loi: 'smtp_550', kieu: 'tu_choi' });
    expect(JSON.stringify(r)).not.toContain('@');
  });

  it('không kết nối được: mã ngắn', async () => {
    const dong = await taoSmtpGia();
    await dong.dong();
    const r = await cong({ SMTP_PORT: String(dong.port) }).gui(thu('chu@example.com'));
    expect(r).toMatchObject({ ok: false, kieu: 'ket_noi' });
    expect(r.loi).toMatch(/^[A-Z_]+$/);
  });
});
