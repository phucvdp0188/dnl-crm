/**
 * Lọc dữ liệu cá nhân khỏi sự kiện lỗi trước khi gửi ra ngoài (Sentry; dùng chung cho api, web, mobile).
 * Lớp bảo vệ chính là KHÔNG gửi header, cookie, body, query; phần quét chuỗi bên dưới chỉ là lớp phụ
 * (không nhận ra được tên khách hay địa chỉ).
 */

const DA_AN = '[đã ẩn]';

/** Tên khóa có giá trị là bí mật: bỏ nguyên giá trị. */
const KHOA_BI_MAT = /pass|mat_khau|token|authorization|cookie|secret|api[_-]?key|dsn|otp/i;

/** Token của trang và API công khai nằm trong đường dẫn: ai có token là mở được. */
const TOKEN_CONG_KHAI =
  /(\/(?:bao-gia|doi-chieu|duyet-bao-cao|khao-sat|public\/(?:quotes|reconciliations|reports|surveys))\/)[^/?#:\s"']+/g;

/** Presigned URL của kho file (ADR-003): ai có chữ ký là tải hoặc ghi được đến khi hết hạn. */
const CHU_KY_URL = /(X-Amz-(?:Signature|Credential|Security-Token)=)[^&\s"']+/gi;

/** Callback OAuth (Zalo): `code`, `state` trong query là bí mật một lần; bỏ cả query. */
const QUERY_OAUTH = /(\/oauth\/callback\?)[^#\s"']+/g;

// Thứ tự quan trọng: dài trước ngắn để không cắt dở.
const MAU: readonly RegExp[] = [
  /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, // email
  /(?<![\d])(?:\+84|0084|0)\d{9}(?![\d])/g, // SĐT VN (10 số bắt đầu 0, hoặc +84 + 9 số)
  /(?<![\d])\d{13}(?![\d])/g, // MST chi nhánh
  /(?<![\d])\d{12}(?![\d])/g, // CCCD
  /(?<![\d])\d{10}(?![\d])/g, // MST
];

export function an_chuoi(s: string): string {
  let r = s
    .replace(TOKEN_CONG_KHAI, '$1:token')
    .replace(QUERY_OAUTH, `$1${DA_AN}`)
    .replace(CHU_KY_URL, `$1${DA_AN}`);
  for (const m of MAU) r = r.replace(m, DA_AN);
  return r;
}

function an_gia_tri(v: unknown, sau: number): unknown {
  if (typeof v === 'string') return an_chuoi(v);
  if (sau > 8 || v === null || typeof v !== 'object') return v;
  if (Array.isArray(v)) return v.map((x) => an_gia_tri(x, sau + 1));
  const ra: Record<string, unknown> = {};
  for (const [k, x] of Object.entries(v)) {
    ra[k] = KHOA_BI_MAT.test(k) ? DA_AN : an_gia_tri(x, sau + 1);
  }
  return ra;
}

/** Sự kiện Sentry (hình dạng rộng rãi, để không phụ thuộc kiểu của SDK). */
export type SuKienLoi = Record<string, unknown>;

/**
 * Xóa header, cookie, body, query, thông tin người dùng (chỉ giữ `id`) và quét mọi chuỗi còn lại.
 * Dùng làm `beforeSend` / `beforeSendTransaction`; trả sự kiện mới, không sửa bản gốc.
 */
export function an_du_lieu_su_kien<T extends SuKienLoi>(su_kien: T): T {
  const ra = an_gia_tri(su_kien, 0) as SuKienLoi;
  const req = ra['request'];
  if (req && typeof req === 'object') {
    const { url, method } = req as Record<string, unknown>;
    // Token trong đường dẫn đã được `an_chuoi` che; ở đây chỉ bỏ query.
    const sach = typeof url === 'string' ? url.replace(/[?#].*$/, '') : undefined;
    ra['request'] = { ...(sach ? { url: sach } : {}), ...(method ? { method } : {}) };
  }
  const user = (su_kien as SuKienLoi)['user'];
  if (user && typeof user === 'object') {
    const id = (user as Record<string, unknown>)['id'];
    if (id === undefined) delete ra['user'];
    else ra['user'] = { id: String(id) };
  }
  return ra as T;
}

/**
 * Giá trị `dataCollection` của Sentry SDK v11: mặc định SDK thu header, cookie, body, query và thông tin
 * người dùng, nên phải tắt tường minh. Dùng cho mọi `Sentry.init` (api, web, mobile).
 */
export const SENTRY_DATA_COLLECTION = {
  userInfo: false,
  cookies: false,
  httpHeaders: false,
  httpBodies: [] as never[],
  urlQueryParams: false,
} as const;
