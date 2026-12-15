/**
 * Cổng gửi thư thật qua SMTP chuẩn (ADR-010 mục 3.2). **Hàng rào gửi thư nằm trong `gui()`** nên mọi
 * đường gửi (hàng đợi, thư thử) đều qua. Lỗi trả về chỉ là mã ngắn: message của máy chủ SMTP có thể chứa
 * địa chỉ người nhận.
 */
import { createTransport } from 'nodemailer';
import type { EmailEnv } from '../../config/env.js';
import { duoc_phep, la_dia_chi, la_may_chu_noi_bo, tach_dia_chi } from './dia-chi.js';
import {
  HopThuGia,
  type EmailSender,
  type KetQuaGui,
  type KetQuaKiemNguoiNhan,
  type KieuLoiGui,
  type ThuDiDen,
} from './email-sender.js';

interface LoiSmtp {
  responseCode?: unknown;
  code?: unknown;
  command?: unknown;
  syscall?: unknown;
  timeoutType?: unknown;
}

/**
 * Mã ngắn và kiểu lỗi. nodemailer gắn `command: 'CONN'` cho cả lúc đứt hay quá giờ giữa khi truyền thư, nên
 * không dựa vào `command` để kết luận "chưa giao": chỉ kết luận khi lỗi chắc chắn nằm trước lúc gửi thư
 * (không mở được kết nối, DNS, TLS, chào hỏi, đăng nhập). Còn lại mà không có mã trả lời thì là `khong_ro`.
 */
export function phan_loai_loi(e: unknown): { loi: string; kieu: KieuLoiGui } {
  const { responseCode, code, command, syscall, timeoutType } = (e ?? {}) as LoiSmtp;
  const ma = typeof code === 'string' && /^[A-Z_]{1,30}$/.test(code) ? code : 'smtp_loi';
  const loi = typeof responseCode === 'number' ? `smtp_${responseCode}` : ma;
  const lenh = typeof command === 'string' ? command : '';
  if (lenh === 'API') return { loi, kieu: 'chan' };
  if (
    ['EAUTH', 'EDNS', 'ETLS', 'EREQUIRETLS'].includes(ma) ||
    syscall === 'connect' ||
    syscall === 'getaddrinfo' ||
    (typeof timeoutType === 'string' && timeoutType !== 'SOCKET_TIMEOUT') ||
    ['EHLO', 'HELO', 'LHLO', 'STARTTLS'].includes(lenh) ||
    lenh.startsWith('AUTH')
  ) {
    return { loi, kieu: 'ket_noi' };
  }
  if (typeof responseCode === 'number') {
    return { loi, kieu: responseCode >= 500 ? 'tu_choi' : 'tam' };
  }
  return { loi, kieu: 'khong_ro' };
}

export class SmtpEmailSender implements EmailSender {
  private readonly transport;
  readonly gioiHanNgay: number;

  constructor(private readonly env: EmailEnv) {
    this.gioiHanNgay = env.EMAIL_GIOI_HAN_NGAY;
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

  async sanSang(): Promise<{ ok: boolean; loi?: string }> {
    try {
      await this.transport.verify();
      return { ok: true };
    } catch (loi) {
      return { ok: false, loi: phan_loai_loi(loi).loi };
    }
  }

  /** Người nhận thật sau hàng rào. */
  private nguoiNhan(
    chuoi: string,
  ):
    | { ok: true; den: string[]; chuyenHuong: boolean }
    | { ok: false; loi: 'dia_chi_sai' | 'bo_qua' } {
    const e = this.env;
    const den = tach_dia_chi(chuoi);
    if (!den) return { ok: false, loi: 'dia_chi_sai' };
    // Chỉ chế độ `that` được gửi tự do; mọi chế độ khác qua danh sách cho phép (đóng khi nghi ngờ).
    if (e.EMAIL_CHE_DO !== 'that' && !den.every((d) => duoc_phep(d, e.EMAIL_CHO_PHEP))) {
      if (!e.EMAIL_CHUYEN_HUONG) return { ok: false, loi: 'bo_qua' };
      return { ok: true, den: [e.EMAIL_CHUYEN_HUONG], chuyenHuong: true };
    }
    return { ok: true, den, chuyenHuong: false };
  }

  kiemNguoiNhan(chuoi: string): KetQuaKiemNguoiNhan {
    const r = this.nguoiNhan(chuoi);
    return r.ok ? { ok: true, so: r.den.length } : r;
  }

  async gui(thu: ThuDiDen): Promise<KetQuaGui> {
    const nhan = this.nguoiNhan(thu.den);
    if (!nhan.ok) return { ok: false, loi: nhan.loi, kieu: 'chan' };
    const { den, chuyenHuong } = nhan;
    const e = this.env;
    const replyTo = thu.replyTo ?? e.EMAIL_REPLY_TO;
    if (replyTo && !la_dia_chi(replyTo)) return { ok: false, loi: 'dia_chi_sai', kieu: 'chan' };
    try {
      const r = await this.transport.sendMail({
        from: { name: e.EMAIL_FROM_NAME ?? '', address: e.EMAIL_FROM! },
        to: den.map((address) => ({ name: '', address })),
        ...(replyTo ? { replyTo: { name: '', address: replyTo } } : {}),
        subject: chuyenHuong ? `[staging] ${thu.tieuDe}` : thu.tieuDe,
        text: thu.noiDung,
        ...(thu.html ? { html: thu.html } : {}),
      });
      return { ok: true, id: r.messageId, chuyenHuong };
    } catch (loi) {
      return { ok: false, ...phan_loai_loi(loi), chuyenHuong };
    }
  }
}

/** `tat` → không có cổng; `gia` → hộp thư giả; `danh_sach`, `that` → SMTP. */
export function taoCongGui(env: EmailEnv): EmailSender | undefined {
  if (env.EMAIL_CHE_DO === 'tat') return undefined;
  if (env.EMAIL_CHE_DO === 'gia') return new HopThuGia();
  return new SmtpEmailSender(env);
}
