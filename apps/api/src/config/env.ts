import { z } from 'zod';

const boolean = z.enum(['true', 'false', '1', '0']).transform((v) => v === 'true' || v === '1');

const duration = z.coerce.number().int().positive();

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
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
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
    throw new Error(`Cấu hình môi trường không hợp lệ: ${issues}`);
  }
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
