/**
 * Cổng gửi email của nhắc nợ tự động (Q14). Chỉ job dùng; gửi tay trả link và nội dung mẫu cho nhân
 * viên tự gửi (như báo giá `:send`). Chưa có SMTP: job chạy từ CLI **không có cổng gửi**, nên không ghi
 * "Đã gửi" và không tính mốc đã nhắc. SMTP thật làm ở phiên tích hợp trước khi chuyển hẳn module.
 */
export interface ThuDiDen {
  den: string;
  tieuDe: string;
  noiDung: string;
}

export interface KetQuaGui {
  ok: boolean;
  /** Chỉ mã lỗi ngắn, không kèm nội dung thư hay địa chỉ. */
  loi?: string;
}

export interface EmailSender {
  /** Số email còn gửi được hôm nay; null = không giới hạn (`MailApp.getRemainingDailyQuota`). */
  quotaConLai(): Promise<number | null>;
  gui(thu: ThuDiDen): Promise<KetQuaGui>;
}

/** Hộp thư giả: ghi lại thư trong bộ nhớ, không gửi ra ngoài. Chỉ để test tiêm vào job. */
export class HopThuGia implements EmailSender {
  readonly daGui: ThuDiDen[] = [];
  /** Test đặt true để mô phỏng lỗi gửi. */
  gayLoi = false;

  quotaConLai(): Promise<number | null> {
    return Promise.resolve(null);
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
