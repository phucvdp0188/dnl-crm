/**
 * Cổng gửi email (ADR-010 mục 3.1). Nghiệp vụ không gọi `gui`: nó kiểm người nhận rồi xếp tin vào `sys.tin_di`
 * (`../hang-doi/xep-tin.ts`), `TinDiWorker` gửi. Hạn mức ngày đếm từ bảng đó, không đếm ở cổng. Gửi tay trả link
 * và nội dung mẫu cho nhân viên tự gửi (như báo giá `:send`). Không có cổng (`EMAIL_CHE_DO=tat`) thì job không xếp
 * gì, không ghi "Đã gửi" và không tính mốc đã nhắc.
 */
export interface ThuDiDen {
  /** Một địa chỉ, hoặc nhiều địa chỉ cách nhau bằng `,` / `;`. */
  den: string;
  tieuDe: string;
  noiDung: string;
  /** Bản HTML song song của `noiDung` (`mau-thu.ts`). */
  html?: string;
  /** Bỏ trống thì dùng `EMAIL_REPLY_TO`. */
  replyTo?: string;
}

/**
 * Lỗi gửi thuộc loại nào, để hàng đợi biết có được thử lại không:
 * - `chan`: hàng rào hoặc địa chỉ, chưa gửi và không thử lại;
 * - `ket_noi`: chắc chắn chưa giao (kết nối, DNS, TLS, đăng nhập), thử lại được;
 * - `tam`: máy chủ từ chối tạm (4xx), thử lại được;
 * - `tu_choi`: máy chủ từ chối hẳn (5xx);
 * - `khong_ro`: không biết thư đã đi chưa, **không** tự gửi lại.
 */
export type KieuLoiGui = 'chan' | 'ket_noi' | 'tam' | 'tu_choi' | 'khong_ro';

export interface KetQuaGui {
  ok: boolean;
  /** Chỉ mã lỗi ngắn, không kèm nội dung thư hay địa chỉ. */
  loi?: string;
  /** Có khi `ok = false`. */
  kieu?: KieuLoiGui;
  /** Message-ID khi đã giao cho máy chủ SMTP. */
  id?: string;
  /** Hàng rào đã đổi người nhận sang `EMAIL_CHUYEN_HUONG`. */
  chuyenHuong?: boolean;
  /** Hộp thư giả: không gửi gì ra ngoài. */
  gia?: boolean;
}

export type KetQuaKiemNguoiNhan =
  /** `so`: số người thực nhận sau hàng rào, mỗi người một lượt hạn mức. */
  { ok: true; so: number } | { ok: false; loi: 'dia_chi_sai' | 'bo_qua' };

export interface EmailSender {
  /** Trần số lượt gửi mỗi ngày; null = không giới hạn. */
  readonly gioiHanNgay: number | null;
  /** Kiểm địa chỉ và hàng rào, không kết nối, không gửi. Gọi trước khi ghi nhật ký và xếp tin. */
  kiemNguoiNhan(den: string): KetQuaKiemNguoiNhan;
  /** Kiểm kết nối, TLS và đăng nhập, không gửi gì. Hàng đợi gọi trước khi lấy tin. */
  sanSang(): Promise<{ ok: boolean; loi?: string }>;
  /** Gửi ngay một thư qua hàng rào. */
  gui(thu: ThuDiDen): Promise<KetQuaGui>;
}

/** Hộp thư giả: ghi lại thư trong bộ nhớ, không gửi ra ngoài (test và `EMAIL_CHE_DO=gia`). */
export class HopThuGia implements EmailSender {
  readonly daGui: ThuDiDen[] = [];
  /** Test đặt true để mô phỏng máy chủ từ chối. */
  gayLoi = false;
  gioiHanNgay: number | null = null;

  kiemNguoiNhan(den: string): KetQuaKiemNguoiNhan {
    return { ok: true, so: den.split(/[,;]/).filter((x) => x.trim()).length || 1 };
  }

  sanSang(): Promise<{ ok: boolean; loi?: string }> {
    return Promise.resolve({ ok: true });
  }

  gui(thu: ThuDiDen): Promise<KetQuaGui> {
    if (this.gayLoi) return Promise.resolve({ ok: false, loi: 'gia_loi', kieu: 'tu_choi' });
    this.daGui.push(thu);
    return Promise.resolve({ ok: true, gia: true });
  }

  xoa(): void {
    this.daGui.length = 0;
    this.gayLoi = false;
    this.gioiHanNgay = null;
  }
}

/**
 * Nhãn ghi vào nhật ký khi thư đã giao cho máy chủ SMTP. Thư chuyển hướng (staging) mang nhãn riêng để
 * không ai nhầm là khách đã nhận; chỉ đổi nhãn, mốc nhắc vẫn tính như thư đã gửi.
 */
export const nhanDaGui = (r: Pick<KetQuaGui, 'chuyenHuong'>): string =>
  r.chuyenHuong ? 'Đã gửi (chuyển hướng staging)' : 'Đã gửi';
