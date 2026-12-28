/**
 * Cổng `ZaloClient` (ADR-010 mục 4.1). Bản thật `ZaloThat`, bản giả `ZaloGia`. Cổng chỉ nhận access token
 * qua tham số; việc lấy và làm mới token ở `ZaloTokenService`. Lỗi luôn là `LoiZalo` với mã ngắn, không kèm
 * thông điệp nguyên văn của Zalo, uid hay nội dung tin.
 */

/** Mã lỗi token theo `Zalo.js:ZALO_TOKEN_ERR` (Z8). */
export const MA_LOI_TOKEN: readonly number[] = [-216, -124, -14014, -14011, -14012, -118];

export type KieuLoiZalo =
  /** Token hết hạn hoặc sai: làm mới rồi thử lại một lần. */
  | 'token'
  /** Lỗi mạng, quá giờ, Zalo 5xx: tạm thời. */
  | 'tam'
  /** Zalo từ chối (ngoài cửa sổ, người dùng chặn…): không thử lại. */
  | 'tu_choi';

export class LoiZalo extends Error {
  constructor(
    readonly kieu: KieuLoiZalo,
    /** Mã ngắn, an toàn để ghi log và `sys.tin_di.ket_qua_ma`. */
    readonly ma: string,
  ) {
    super(ma);
    this.name = 'LoiZalo';
  }
}

export interface TokenZalo {
  access: string;
  refresh: string;
  /** Số giây access token còn hiệu lực. */
  hetHanSauGiay: number;
}

export interface ThongTinOa {
  ten: string | null;
  oaId: string | null;
}

export interface TinZaloChat {
  messageId: string;
  /** `1` = khách gửi OA; `0` = OA gửi khách. */
  src: number;
  fromId: string;
  fromTen: string | null;
  /** Mili-giây. */
  time: number;
  type: string;
  message: string;
  url: string | null;
}

export interface NutZalo {
  tieuDe: string;
  url: string;
}

export interface MauZnsZalo {
  templateId: string;
  ten: string;
  /** Trạng thái Zalo trả (`ENABLE`…). */
  trangThai: string;
}

export interface ChiTietMauZns {
  ten: string;
  /** `TRANSACTION`, `CUSTOMER_CARE`, `PROMOTION` hoặc 1/2/3; rỗng nếu không trả. */
  tag: string;
  /** Đồng/tin; 0 nếu không trả. */
  donGia: number;
  thamSo: string[];
  trangThai: string;
}

/** Hạn mức ZNS trong ngày Zalo cấp cho OA. */
export interface HanMucZns {
  tong: number;
  con: number;
}

export interface ZaloClient {
  readonly che_do: 'gia' | 'that';
  /** Đổi `code` OAuth (PKCE) lấy cặp token đầu tiên. */
  doiMa(code: string, verifier: string): Promise<TokenZalo>;
  /** Refresh token chỉ dùng một lần (Z6). */
  lamMoiToken(refresh: string): Promise<TokenZalo>;
  layThongTinOa(access: string): Promise<ThongTinOa>;
  guiTuVan(
    access: string,
    uid: string,
    text: string,
    nut?: NutZalo,
  ): Promise<{ msgId: string | null }>;
  /** ZNS theo số điện thoại `84…` bằng mẫu đã được Zalo duyệt (có phí). */
  guiZns(
    access: string,
    sdt: string,
    templateId: string,
    data: Record<string, string>,
    trackingId: string,
  ): Promise<{ msgId: string | null }>;
  /** Mẫu ZNS đang hoạt động của OA (tối đa 100). */
  danhSachMauZns(access: string): Promise<MauZnsZalo[]>;
  chiTietMauZns(access: string, templateId: string): Promise<ChiTietMauZns>;
  hanMucZns(access: string): Promise<HanMucZns>;
  /** `count` tối đa 10 (giới hạn của Zalo). */
  danhSachChatGanDay(access: string, offset: number, count: number): Promise<TinZaloChat[]>;
}
