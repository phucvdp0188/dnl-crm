/**
 * Cổng gửi email (ADR-010 mục 3.1). Hiện chỉ job hằng ngày (nhắc nợ, rủi ro nợ) và lệnh `email:thu`
 * dùng; gửi tay trả link và nội dung mẫu cho nhân viên tự gửi (như báo giá `:send`). Không có cổng
 * (`EMAIL_CHE_DO=tat`) thì job không ghi "Đã gửi" và không tính mốc đã nhắc.
 */
export interface ThuDiDen {
  /** Một địa chỉ, hoặc nhiều địa chỉ cách nhau bằng `,` / `;`. */
  den: string;
  tieuDe: string;
  noiDung: string;
  /** Bỏ trống thì dùng `EMAIL_REPLY_TO`. */
  replyTo?: string;
}

export interface KetQuaGui {
  ok: boolean;
  /** Chỉ mã lỗi ngắn, không kèm nội dung thư hay địa chỉ. */
  loi?: string;
  /** Message-ID khi đã giao cho máy chủ SMTP. */
  id?: string;
  /** Hàng rào đã đổi người nhận sang `EMAIL_CHUYEN_HUONG`. */
  chuyenHuong?: boolean;
}

/** Thư đã qua hàng rào và đã giữ chỗ hạn mức, chờ gửi. */
export interface ChoGui {
  ok: true;
  /** Người nhận đã cố định lúc giữ chỗ. Chỉ gọi một lần. */
  gui(thu: Omit<ThuDiDen, 'den'>): Promise<KetQuaGui>;
}

export type KetQuaGiuCho = ChoGui | { ok: false; loi: string };

export interface EmailSender {
  /** Số email còn gửi được hôm nay; null = không giới hạn (`MailApp.getRemainingDailyQuota`). */
  quotaConLai(): Promise<number | null>;
  /** Kiểm kết nối, TLS và đăng nhập, không gửi gì. Job gọi trước khi ghi nhật ký. */
  sanSang(): Promise<{ ok: boolean; loi?: string }>;
  /**
   * Kiểm địa chỉ, hàng rào và giữ chỗ hạn mức trong ngày, chừa lại `duTru` lượt. Gọi **trước** khi ghi nhật
   * ký: không được thì không có gì để tính là đã gửi.
   */
  giuCho(den: string, duTru?: number): Promise<KetQuaGiuCho>;
  /** `giuCho` rồi gửi ngay (thư thử). */
  gui(thu: ThuDiDen): Promise<KetQuaGui>;
}

/** Hộp thư giả: ghi lại thư trong bộ nhớ, không gửi ra ngoài (test và `EMAIL_CHE_DO=gia`). */
export class HopThuGia implements EmailSender {
  readonly daGui: ThuDiDen[] = [];
  /** Test đặt true để mô phỏng lỗi gửi. */
  gayLoi = false;

  quotaConLai(): Promise<number | null> {
    return Promise.resolve(null);
  }

  sanSang(): Promise<{ ok: boolean; loi?: string }> {
    return Promise.resolve({ ok: true });
  }

  giuCho(den: string): Promise<KetQuaGiuCho> {
    return Promise.resolve({ ok: true, gui: (thu) => this.gui({ ...thu, den }) });
  }

  gui(thu: ThuDiDen): Promise<KetQuaGui> {
    if (this.gayLoi) return Promise.resolve({ ok: false, loi: 'gia_loi' });
    this.daGui.push(thu);
    return Promise.resolve({ ok: true });
  }

  xoa(): void {
    this.daGui.length = 0;
    this.gayLoi = false;
  }
}

/**
 * Nhãn ghi vào nhật ký khi thư đã giao cho máy chủ SMTP. Thư chuyển hướng (staging) mang nhãn riêng để
 * không ai nhầm là khách đã nhận; chỉ đổi nhãn, mốc nhắc vẫn tính như thư đã gửi.
 */
export const nhanDaGui = (r: KetQuaGui): string =>
  r.chuyenHuong ? 'Đã gửi (chuyển hướng staging)' : 'Đã gửi';
