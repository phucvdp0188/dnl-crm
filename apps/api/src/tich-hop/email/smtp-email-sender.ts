/**
 * Cổng gửi thư thật qua SMTP chuẩn (ADR-010 mục 3.2). **Hàng rào gửi thư nằm trong `gui()`** nên mọi
 * đường gửi (job, thư thử) đều qua. Lỗi trả về chỉ là mã ngắn: message của máy chủ SMTP có thể chứa
 * địa chỉ người nhận.
 */
import { ngay_viet_nam } from '@dnl/domain';
import type { Redis } from 'ioredis';
import { createTransport } from 'nodemailer';
import type { EmailEnv } from '../../config/env.js';
import { duoc_phep, la_dia_chi, la_may_chu_noi_bo, tach_dia_chi } from './dia-chi.js';
import {
  HopThuGia,
  type EmailSender,
  type KetQuaGiuCho,
  type KetQuaGui,
  type ThuDiDen,
} from './email-sender.js';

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
      // Máy chủ trên chính máy này (Mailpit) được gửi không TLS. Không cho hạ xuống gửi trần khi máy chủ ở ngoài không chịu STARTTLS.
      requireTLS: !env.SMTP_SECURE && !la_may_chu_noi_bo(host),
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

  /**
   * Cộng vào bộ đếm trước khi gửi (kể cả khi gửi lỗi) để không bao giờ vượt hạn mức của nhà cung cấp.
   * Vượt trần thì trả lại chỗ vừa cộng: hai tiến trình cùng giữ chỗ có thể cùng bị từ chối, không bao giờ
   * cùng được quá.
   */
  private async dem(so: number, duTru: number): Promise<boolean> {
    const key = this.khoaDem();
    const kq = await this.redis.multi().incrby(key, so).expire(key, GIU_BO_DEM_GIAY).exec();
    const [loi, tong] = kq?.[0] ?? [new Error('Redis'), 0];
    if (loi) throw loi;
    if (Number(tong) <= this.env.EMAIL_GIOI_HAN_NGAY - duTru) return true;
    await this.redis.decrby(key, so);
    return false;
  }

  async sanSang(): Promise<{ ok: boolean; loi?: string }> {
    try {
      await this.transport.verify();
      return { ok: true };
    } catch (loi) {
      return { ok: false, loi: maLoi(loi) };
    }
  }

  async giuCho(chuoi: string, duTru = 0): Promise<KetQuaGiuCho> {
    const e = this.env;
    let den = tach_dia_chi(chuoi);
    if (!den) return { ok: false, loi: 'dia_chi_sai' };
    let chuyenHuong = false;
    // Chỉ chế độ `that` được gửi tự do; mọi chế độ khác qua danh sách cho phép (đóng khi nghi ngờ).
    if (e.EMAIL_CHE_DO !== 'that' && !den.every((d) => duoc_phep(d, e.EMAIL_CHO_PHEP))) {
      if (!e.EMAIL_CHUYEN_HUONG) return { ok: false, loi: 'bo_qua' };
      den = [e.EMAIL_CHUYEN_HUONG];
      chuyenHuong = true;
    }
    try {
      if (!(await this.dem(den.length, duTru))) return { ok: false, loi: 'het_han_muc' };
    } catch {
      return { ok: false, loi: 'redis_loi' };
    }
    const nguoiNhan = den;
    let daDung = false;
    return {
      ok: true,
      gui: (thu) => {
        // Một chỗ đã giữ chỉ gửi được một thư, để không gửi vượt số đã đếm.
        if (daDung) return Promise.resolve({ ok: false, loi: 'da_dung' });
        daDung = true;
        return this.giao(nguoiNhan, chuyenHuong, thu);
      },
    };
  }

  async gui(thu: ThuDiDen): Promise<KetQuaGui> {
    const cho = await this.giuCho(thu.den);
    return cho.ok ? cho.gui(thu) : cho;
  }

  private async giao(
    den: readonly string[],
    chuyenHuong: boolean,
    thu: Omit<ThuDiDen, 'den'>,
  ): Promise<KetQuaGui> {
    const e = this.env;
    const replyTo = thu.replyTo ?? e.EMAIL_REPLY_TO;
    if (replyTo && !la_dia_chi(replyTo)) return { ok: false, loi: 'dia_chi_sai' };
    try {
      const r = await this.transport.sendMail({
        from: { name: e.EMAIL_FROM_NAME ?? '', address: e.EMAIL_FROM! },
        to: den.map((address) => ({ name: '', address })),
        ...(replyTo ? { replyTo: { name: '', address: replyTo } } : {}),
        subject: chuyenHuong ? `[staging] ${thu.tieuDe}` : thu.tieuDe,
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
