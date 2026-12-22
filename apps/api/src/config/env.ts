import { z } from 'zod';
import { duoc_phep, la_dia_chi, la_may_chu_noi_bo } from '../tich-hop/email/dia-chi.js';

const boolean = z.enum(['true', 'false', '1', '0']).transform((v) => v === 'true' || v === '1');

const duration = z.coerce.number().int().positive();

/** Chuỗi rỗng trong file env nghĩa là chưa đặt. */
const rong = (v: unknown) => (typeof v === 'string' && v.trim() === '' ? undefined : v);
const chuoi = z.preprocess(rong, z.string().trim().optional());
const diaChi = z.preprocess(
  rong,
  z.string().trim().refine(la_dia_chi, 'phải là một địa chỉ email').optional(),
);

/**
 * Email (ADR-010 mục 6, 7). Tách riêng vì CLI `jobs:daily`, `email:thu` chỉ cần phần này.
 * Mặc định `tat`: không có cổng gửi. `SMTP_PASS` là bí mật: không commit, không log.
 */
const emailShape = {
  EMAIL_CHE_DO: z.preprocess(rong, z.enum(['tat', 'gia', 'danh_sach', 'that']).default('tat')),
  SMTP_HOST: chuoi,
  SMTP_PORT: z.preprocess(rong, z.coerce.number().int().min(1).max(65535).default(587)),
  /** true = TLS ngay (cổng 465); false = STARTTLS (cổng 587). */
  SMTP_SECURE: z.preprocess(rong, boolean.default(false)),
  SMTP_USER: chuoi,
  SMTP_PASS: chuoi,
  EMAIL_FROM: diaChi,
  EMAIL_FROM_NAME: chuoi,
  EMAIL_REPLY_TO: diaChi,
  EMAIL_GIOI_HAN_NGAY: z.preprocess(rong, z.coerce.number().int().positive().default(100)),
  /** Địa chỉ email đầy đủ, cách nhau bằng dấu phẩy. Không nhận `@tên-miền`. */
  EMAIL_CHO_PHEP: z
    .string()
    .default('')
    .transform((s) =>
      s
        .split(',')
        .map((x) => x.trim().toLowerCase())
        .filter(Boolean),
    )
    .refine(
      (ds) => ds.every(la_dia_chi),
      'mỗi mục phải là một địa chỉ email đầy đủ (không nhận @tên-miền)',
    ),
  EMAIL_CHUYEN_HUONG: diaChi,
  /**
   * `EMAIL_CHE_DO=that` với máy chủ SMTP ngoài máy này cần đúng giá trị `XAC_NHAN_GUI_THAT` (cố ý dài
   * để không bật nhầm). Mailpit trên máy dev không cần.
   */
  EMAIL_XAC_NHAN_GUI_THAT: chuoi,
  /** `compose.staging.yaml` đặt cố định `staging`: môi trường đó không bao giờ được gửi thật. */
  MOI_TRUONG: chuoi,
  /** Có ở đây để CLI cũng chặn được `gia` trên môi trường chạy thật. */
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
};

export const XAC_NHAN_GUI_THAT = 'gui-that-toi-khach-hang';

const emailSchema = z.object(emailShape);

export type EmailEnv = z.infer<typeof emailSchema>;

/** Hàng rào kiểm lúc khởi động: cấu hình thiếu thì dừng hẳn, không tự đoán. */
function kiemEmail(e: EmailEnv): void {
  const dung = (m: string) => {
    throw new Error(`Cấu hình môi trường không hợp lệ: ${m}`);
  };
  // Hộp thư giả ghi "Đã gửi" mà không gửi gì: đặt nhầm thì nhật ký sai và mốc nhắc bị tiêu.
  if (e.EMAIL_CHE_DO === 'gia' && (e.NODE_ENV === 'production' || e.MOI_TRUONG === 'staging')) {
    dung('EMAIL_CHE_DO=gia chỉ dùng cho dev và test, bị cấm trên staging và production');
  }
  if (e.EMAIL_CHE_DO !== 'danh_sach' && e.EMAIL_CHE_DO !== 'that') return;
  if (!e.SMTP_HOST || !e.EMAIL_FROM) dung('gửi email cần SMTP_HOST và EMAIL_FROM');
  if (!e.SMTP_USER !== !e.SMTP_PASS) dung('đặt cả SMTP_USER và SMTP_PASS, hoặc để trống cả hai');
  if (e.EMAIL_CHE_DO === 'that') {
    if (e.MOI_TRUONG === 'staging')
      dung('EMAIL_CHE_DO=that bị cấm trên staging (MOI_TRUONG=staging)');
    if (!la_may_chu_noi_bo(e.SMTP_HOST!) && e.EMAIL_XAC_NHAN_GUI_THAT !== XAC_NHAN_GUI_THAT) {
      dung(
        `EMAIL_CHE_DO=that gửi tới khách thật: cần EMAIL_XAC_NHAN_GUI_THAT=${XAC_NHAN_GUI_THAT}`,
      );
    }
    return;
  }
  if (!e.EMAIL_CHO_PHEP.length) dung('EMAIL_CHE_DO=danh_sach cần EMAIL_CHO_PHEP');
  if (e.EMAIL_CHUYEN_HUONG && !duoc_phep(e.EMAIL_CHUYEN_HUONG, e.EMAIL_CHO_PHEP)) {
    dung('EMAIL_CHUYEN_HUONG phải nằm trong EMAIL_CHO_PHEP');
  }
}

const loiCauHinh = (error: z.ZodError) =>
  new Error(
    `Cấu hình môi trường không hợp lệ: ${error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ')}`,
  );

export function loadEmailEnv(source: NodeJS.ProcessEnv = process.env): EmailEnv {
  const parsed = emailSchema.safeParse(source);
  if (!parsed.success) throw loiCauHinh(parsed.error);
  kiemEmail(parsed.data);
  return parsed.data;
}

/**
 * Zalo OA và mã hóa bí mật tích hợp (ADR-010 mục 4, 6, 7). Mặc định `tat`: webhook và callback từ chối.
 * `ZALO_APP_SECRET`, `ZALO_OA_SECRET`, `TICH_HOP_KHOA*` là bí mật: không commit, không log.
 */
const khoa32 = (ten: string) =>
  z.preprocess(
    rong,
    z
      .string()
      .trim()
      .refine((v) => Buffer.from(v, 'base64').length === 32, `${ten} phải là 32 byte mã hóa base64`)
      .optional(),
  );

const zaloShape = {
  ZALO_CHE_DO: z.preprocess(rong, z.enum(['tat', 'gia', 'that']).default('tat')),
  ZALO_APP_ID: z.preprocess(
    rong,
    z
      .string()
      .trim()
      .regex(/^\d{1,30}$/, 'App ID gồm chữ số')
      .optional(),
  ),
  ZALO_APP_SECRET: chuoi,
  ZALO_OA_SECRET: chuoi,
  TICH_HOP_KHOA: khoa32('TICH_HOP_KHOA'),
  TICH_HOP_KHOA_CU: khoa32('TICH_HOP_KHOA_CU'),
};

export interface ZaloEnvLike {
  ZALO_CHE_DO: 'tat' | 'gia' | 'that';
  ZALO_APP_ID?: string | undefined;
  ZALO_APP_SECRET?: string | undefined;
  ZALO_OA_SECRET?: string | undefined;
  TICH_HOP_KHOA?: string | undefined;
  NODE_ENV: 'development' | 'test' | 'production';
  MOI_TRUONG?: string | undefined;
}

/** Hàng rào Zalo: `that` không bao giờ chạy ở staging (R10: hai hệ cùng làm mới một refresh token). */
function kiemZalo(e: ZaloEnvLike): void {
  const dung = (m: string) => {
    throw new Error(`Cấu hình môi trường không hợp lệ: ${m}`);
  };
  if (e.ZALO_CHE_DO === 'gia' && e.NODE_ENV === 'production') {
    dung('ZALO_CHE_DO=gia bị cấm trên production');
  }
  if (e.ZALO_CHE_DO === 'that' && e.MOI_TRUONG === 'staging') {
    dung('ZALO_CHE_DO=that bị cấm trên staging (MOI_TRUONG=staging): không nối OA thật');
  }
  if (e.ZALO_CHE_DO === 'tat') return;
  if (!e.TICH_HOP_KHOA) dung('Zalo cần TICH_HOP_KHOA');
  if (!e.ZALO_APP_ID || !e.ZALO_OA_SECRET) dung('Zalo cần ZALO_APP_ID và ZALO_OA_SECRET');
  if (e.ZALO_CHE_DO === 'that' && !e.ZALO_APP_SECRET) dung('ZALO_CHE_DO=that cần ZALO_APP_SECRET');
}

const zaloSchema = z.object({
  ...zaloShape,
  NODE_ENV: emailShape.NODE_ENV,
  MOI_TRUONG: emailShape.MOI_TRUONG,
});
export type ZaloEnv = z.infer<typeof zaloSchema>;

/** CLI (`jobs:daily`, `zalo:test`, `tich-hop:doi-khoa`) chỉ cần phần này. */
export function loadZaloEnv(source: NodeJS.ProcessEnv = process.env): ZaloEnv {
  const parsed = zaloSchema.safeParse(source);
  if (!parsed.success) throw loiCauHinh(parsed.error);
  kiemZalo(parsed.data);
  return parsed.data;
}

/**
 * Website WordPress (ADR-010 mục 5): khóa HMAC của plugin. Trống = chưa kết nối. `_CU` là khóa cũ, chỉ dùng
 * trong lúc xoay khóa. Bí mật: không commit, không log, không API nào trả ra.
 */
const khoaWeb = (ten: string) =>
  z.preprocess(rong, z.string().trim().min(32, `${ten} phải dài ít nhất 32 ký tự`).optional());

const schema = z.object({
  ...emailShape,
  WEB_KET_NOI_KHOA: khoaWeb('WEB_KET_NOI_KHOA'),
  WEB_KET_NOI_KHOA_CU: khoaWeb('WEB_KET_NOI_KHOA_CU'),
  ...zaloShape,
  HOST: z.string().default('127.0.0.1'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3001),
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
  REDIS_URL: z.url({ protocol: /^rediss?$/ }),
  /** Tiền tố khóa Redis, để nhiều môi trường/test dùng chung một Redis. */
  REDIS_PREFIX: z.string().default('dnl:'),
  /** Khóa ký access JWT (HS256). Lấy từ secret manager, tối thiểu 32 byte. */
  JWT_ACCESS_SECRET: z
    .string()
    .refine(
      (s) => Buffer.byteLength(s, 'utf8') >= 32,
      'JWT_ACCESS_SECRET phải dài ít nhất 32 byte',
    ),
  JWT_ISSUER: z.string().default('dnl-crm'),
  JWT_AUDIENCE: z.string().default('dnl-crm-api'),
  ACCESS_TOKEN_TTL_SEC: duration.default(15 * 60),
  /** Web: trượt 6 giờ, tối đa 7 ngày (ADR-004 bổ sung S2). */
  REFRESH_WEB_IDLE_SEC: duration.default(6 * 3600),
  REFRESH_WEB_MAX_SEC: duration.default(7 * 24 * 3600),
  /** Mobile: trượt 30 ngày, tối đa 90 ngày. */
  REFRESH_MOBILE_IDLE_SEC: duration.default(30 * 24 * 3600),
  REFRESH_MOBILE_MAX_SEC: duration.default(90 * 24 * 3600),
  /** Danh sách origin của web, cách nhau bằng dấu phẩy. Dùng cho CORS và kiểm Origin ở endpoint dùng cookie. */
  CORS_ORIGINS: z
    .string()
    .default('http://localhost:3000')
    .transform((s) =>
      s
        .split(',')
        .map((x) => x.trim())
        .filter(Boolean),
    ),
  COOKIE_SECURE: boolean.default(true),
  /** Địa chỉ web, để dựng link công khai gửi khách (`<WEB_BASE_URL>/bao-gia/<token>`). */
  WEB_BASE_URL: z.url({ protocol: /^https?$/ }).default('http://localhost:3000'),
  /** Số proxy tin cậy phía trước (0 = không tin X-Forwarded-For). */
  TRUST_PROXY_HOPS: z.coerce.number().int().min(0).default(0),
  /** Ngưỡng khóa tạm theo IP (theo tên đăng nhập luôn là 5 như hệ cũ). */
  LOGIN_IP_THRESHOLD: z.coerce.number().int().min(5).default(20),
  ARGON2_MEMORY_KIB: z.coerce.number().int().min(8192).default(19456),
  ARGON2_TIME_COST: z.coerce.number().int().min(1).default(2),
  /**
   * Kho file S3-compatible (ADR-003; Cloudflare R2). Đủ cả bốn hoặc để trống cả: trống thì route file
   * trả 503. Khóa là bí mật: không commit, không log.
   */
  FILE_S3_ENDPOINT: z.preprocess(
    (v) => (v === '' ? undefined : v),
    z.url({ protocol: /^https?$/ }).optional(),
  ),
  FILE_S3_REGION: z.preprocess((v) => (v === '' ? undefined : v), z.string().default('auto')),
  FILE_S3_BUCKET: z.preprocess(
    (v) => (v === '' ? undefined : v),
    z
      .string()
      .regex(/^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/, 'tên bucket không hợp lệ')
      .optional(),
  ),
  FILE_S3_ACCESS_KEY_ID: z.preprocess((v) => (v === '' ? undefined : v), z.string().optional()),
  FILE_S3_SECRET_ACCESS_KEY: z.preprocess((v) => (v === '' ? undefined : v), z.string().optional()),
  /** Sentry (tùy chọn): có DSN thì bật, không có thì tắt hẳn. Không gửi dữ liệu cá nhân (ADR-002). */
  SENTRY_DSN: z.preprocess(
    (v) => (v === '' ? undefined : v),
    z
      .url({
        protocol: /^https?$/,
        error:
          'phải là DSN của Sentry: một dòng bắt đầu bằng https://, không có dấu nháy, khoảng trắng hay <>; để trống thì tắt Sentry',
      })
      .optional(),
  ),
  SENTRY_ENVIRONMENT: z.preprocess((v) => (v === '' ? undefined : v), z.string().optional()),
  SENTRY_RELEASE: z.preprocess((v) => (v === '' ? undefined : v), z.string().optional()),
  /** Push Expo (S6i): mặc định tắt. Bật cần dev build + FCM phía mobile. */
  PUSH_EXPO_ENABLED: boolean.default(false),
  PUSH_EXPO_URL: z.url({ protocol: /^https?$/ }).default('https://exp.host/--/api/v2/push/send'),
  /** Expo "enhanced security" (tùy chọn). Là bí mật: không commit, không log. */
  PUSH_EXPO_ACCESS_TOKEN: z.preprocess((v) => (v === '' ? undefined : v), z.string().optional()),
  /** Nhóm thông báo được gửi push; mặc định tối thiểu: giao việc, đến lượt, nhắc hẹn. */
  PUSH_LOAI: z
    .string()
    .default('cv,buoc,ch')
    .transform((v) =>
      v
        .split(',')
        .map((x) => x.trim())
        .filter(Boolean),
    )
    .pipe(z.array(z.enum(['bg', 'hd', 'ch', 'da', 'cv', 'buoc']))),
  /** Giờ yên lặng `HH:MM-HH:MM` (giờ Việt Nam, có thể qua nửa đêm); rỗng = không có. */
  PUSH_YEN_LANG: z
    .string()
    .default('21:00-07:00')
    .refine(
      (v) => v === '' || /^([01]\d|2[0-3]):[0-5]\d-([01]\d|2[0-3]):[0-5]\d$/.test(v),
      'PUSH_YEN_LANG phải dạng HH:MM-HH:MM hoặc để trống',
    ),
});

export type Env = z.infer<typeof schema>;

export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const parsed = schema.safeParse(source);
  if (!parsed.success) throw loiCauHinh(parsed.error);
  kiemEmail(parsed.data);
  kiemZalo(parsed.data);
  if (parsed.data.REFRESH_WEB_IDLE_SEC > parsed.data.REFRESH_WEB_MAX_SEC) {
    throw new Error('REFRESH_WEB_IDLE_SEC không được lớn hơn REFRESH_WEB_MAX_SEC');
  }
  if (parsed.data.REFRESH_MOBILE_IDLE_SEC > parsed.data.REFRESH_MOBILE_MAX_SEC) {
    throw new Error('REFRESH_MOBILE_IDLE_SEC không được lớn hơn REFRESH_MOBILE_MAX_SEC');
  }
  const kho = [
    parsed.data.FILE_S3_ENDPOINT,
    parsed.data.FILE_S3_BUCKET,
    parsed.data.FILE_S3_ACCESS_KEY_ID,
    parsed.data.FILE_S3_SECRET_ACCESS_KEY,
  ];
  if (kho.some(Boolean) && !kho.every(Boolean)) {
    throw new Error('Kho file: đặt đủ FILE_S3_ENDPOINT, BUCKET, ACCESS_KEY_ID, SECRET_ACCESS_KEY');
  }
  if (parsed.data.NODE_ENV === 'production' && kho[0]?.startsWith('http://')) {
    throw new Error('FILE_S3_ENDPOINT phải là https khi chạy production');
  }
  return parsed.data;
}

export const ENV = Symbol('ENV');
