/**
 * Cổng gửi thư thật qua SMTP chuẩn (ADR-010 mục 3.2). **Hàng rào gửi thư nằm trong `gui()`** nên mọi
 * đường gửi (job, thư thử) đều qua. Lỗi trả về chỉ là mã ngắn: message của máy chủ SMTP có thể chứa
 * địa chỉ người nhận.
 */
import { ngay_viet_nam } from '@dnl/domain';
import type { Redis } from 'ioredis';
import { createTransport } from 'nodemailer';
import type { EmailEnv } from '../../config/env.js';
import { duoc_phep, la_dia_chi, tach_dia_chi } from './dia-chi.js';
import { HopThuGia, type EmailSender, type KetQuaGui, type ThuDiDen } from './email-sender.js';

/** Máy chủ SMTP trên chính máy này (Mailpit khi dev) được gửi không TLS. */
const NOI_BO = new Set(['localhost', '127.0.0.1', '::1']);
const GIU_BO_DEM_GIAY = 48 * 3600;

const maLoi = (e: unknown): string => {
  const { responseCode, code } = (e ?? {}) as { responseCode?: unknown; code?: unknown };
  if (typeof responseCode === 'number') return `smtp_${responseCode}`;
  return typeof code === 'string' && /^[A-Z_]{1,30}$/.test(code) ? code : 'smtp_loi';
};

export class SmtpEmailSender implements EmailSender {
  private readonly transport;

  constructor(
    private readonly env: EmailEnv,
    private readonly redis: Redis,
    private readonly homNay: () => string = ngay_viet_nam,
  ) {
    const host = env.SMTP_HOST!;
    this.transport = createTransport({
      host,
      port: env.SMTP_PORT,
      secure: env.SMTP_SECURE,
      // Không cho hạ xuống gửi trần khi máy chủ ở ngoài không chịu STARTTLS.
      requireTLS: !env.SMTP_SECURE && !NOI_BO.has(host),
      ...(env.SMTP_USER ? { auth: { user: env.SMTP_USER, pass: env.SMTP_PASS! } } : {}),
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 20_000,
      disableFileAccess: true,
      disableUrlAccess: true,
    });
  }

  /** Bộ đếm theo ngày Việt Nam. Chưa có `sys.tin_di` nên đếm ở Redis; Redis lỗi thì ném, không gửi. */
  private khoaDem(): string {
    return `email:dem:${this.homNay()}`;
  }

  async quotaConLai(): Promise<number> {
    const daDung = Number((await this.redis.get(this.khoaDem())) ?? 0);
    return Math.max(0, this.env.EMAIL_GIOI_HAN_NGAY - daDung);
  }

  /** Giữ chỗ trước khi gửi (kể cả khi gửi lỗi) để không bao giờ vượt hạn mức của nhà cung cấp. */
  private async giuCho(so: number): Promise<boolean> {
    const key = this.khoaDem();
    const kq = await this.redis.multi().incrby(key, so).expire(key, GIU_BO_DEM_GIAY).exec();
    const [loi, tong] = kq?.[0] ?? [new Error('Redis'), 0];
    if (loi) throw loi;
    return Number(tong) <= this.env.EMAIL_GIOI_HAN_NGAY;
  }

  async gui(thu: ThuDiDen): Promise<KetQuaGui> {
    const e = this.env;
    let den = tach_dia_chi(thu.den);
    const replyTo = thu.replyTo ?? e.EMAIL_REPLY_TO;
    if (!den || (replyTo && !la_dia_chi(replyTo))) return { ok: false, loi: 'dia_chi_sai' };
    let tieuDe = thu.tieuDe;
    let chuyenHuong = false;
    // Chỉ chế độ `that` được gửi tự do; mọi chế độ khác qua danh sách cho phép (đóng khi nghi ngờ).
    if (e.EMAIL_CHE_DO !== 'that' && !den.every((d) => duoc_phep(d, e.EMAIL_CHO_PHEP))) {
      if (!e.EMAIL_CHUYEN_HUONG) return { ok: false, loi: 'bo_qua' };
      den = [e.EMAIL_CHUYEN_HUONG];
      tieuDe = `[staging] ${tieuDe}`;
      chuyenHuong = true;
    }
    try {
      if (!(await this.giuCho(den.length))) return { ok: false, loi: 'het_han_muc' };
    } catch {
      return { ok: false, loi: 'redis_loi' };
    }
    try {
      const r = await this.transport.sendMail({
        from: { name: e.EMAIL_FROM_NAME ?? '', address: e.EMAIL_FROM! },
        to: den.map((address) => ({ name: '', address })),
        ...(replyTo ? { replyTo: { name: '', address: replyTo } } : {}),
        subject: tieuDe,
        text: thu.noiDung,
      });
      return { ok: true, id: r.messageId, chuyenHuong };
    } catch (loi) {
      return { ok: false, loi: maLoi(loi), chuyenHuong };
    }
  }
}

/** `tat` → không có cổng; `gia` → hộp thư giả; `danh_sach`, `that` → SMTP (mới cần Redis). */
export function taoCongGui(env: EmailEnv, redis: () => Redis): EmailSender | undefined {
  if (env.EMAIL_CHE_DO === 'tat') return undefined;
  if (env.EMAIL_CHE_DO === 'gia') return new HopThuGia();
  return new SmtpEmailSender(env, redis());
}
