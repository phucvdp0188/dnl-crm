import { describe, expect, it } from 'vitest';
import { loadEmailEnv, loadEnv } from './env.js';

const base = {
  DATABASE_URL: 'postgres://u:p@localhost:5433/db',
  REDIS_URL: 'redis://localhost:6379',
  JWT_ACCESS_SECRET: 'x'.repeat(32),
};

describe('loadEnv', () => {
  it('giá trị mặc định theo ADR-004', () => {
    const env = loadEnv(base);
    expect(env.ACCESS_TOKEN_TTL_SEC).toBe(900);
    expect(env.REFRESH_WEB_IDLE_SEC).toBe(6 * 3600);
    expect(env.REFRESH_WEB_MAX_SEC).toBe(7 * 86400);
    expect(env.REFRESH_MOBILE_IDLE_SEC).toBe(30 * 86400);
    expect(env.REFRESH_MOBILE_MAX_SEC).toBe(90 * 86400);
    expect(env.COOKIE_SECURE).toBe(true);
    expect(env.TRUST_PROXY_HOPS).toBe(0);
    expect(env.LOGIN_IP_THRESHOLD).toBe(20);
  });

  it('Sentry: để trống thì tắt, DSN hợp lệ thì nhận, DSN sai thì nêu cách sửa', () => {
    expect(loadEnv({ ...base, SENTRY_DSN: '' }).SENTRY_DSN).toBeUndefined();
    const dsn = 'https://khoa@o1.ingest.sentry.io/2';
    expect(loadEnv({ ...base, SENTRY_DSN: dsn }).SENTRY_DSN).toBe(dsn);
    for (const sai of ['<DSN của dnl-api>', `"${dsn}"`, 'ftp://khoa@o1/2']) {
      expect(() => loadEnv({ ...base, SENTRY_DSN: sai })).toThrow(/SENTRY_DSN: phải là DSN/);
    }
  });

  it('push Expo: mặc định tắt, nhóm tối thiểu, giờ yên lặng 21:00-07:00; giá trị sai bị từ chối', () => {
    const env = loadEnv(base);
    expect(env.PUSH_EXPO_ENABLED).toBe(false);
    expect(env.PUSH_LOAI).toEqual(['cv', 'buoc', 'ch']);
    expect(env.PUSH_YEN_LANG).toBe('21:00-07:00');
    expect(env.PUSH_EXPO_ACCESS_TOKEN).toBeUndefined();
    const bat = loadEnv({
      ...base,
      PUSH_EXPO_ENABLED: 'true',
      PUSH_LOAI: 'cv, bg',
      PUSH_YEN_LANG: '',
    });
    expect(bat.PUSH_EXPO_ENABLED).toBe(true);
    expect(bat.PUSH_LOAI).toEqual(['cv', 'bg']);
    expect(bat.PUSH_YEN_LANG).toBe('');
    expect(() => loadEnv({ ...base, PUSH_LOAI: 'cv,khac' })).toThrow(/PUSH_LOAI/);
    expect(() => loadEnv({ ...base, PUSH_YEN_LANG: '25:00-07:00' })).toThrow(/PUSH_YEN_LANG/);
  });

  it('dừng khi thiếu hoặc khóa JWT quá ngắn', () => {
    expect(() => loadEnv({ ...base, JWT_ACCESS_SECRET: 'ngan' })).toThrow(/JWT_ACCESS_SECRET/);
    expect(() =>
      loadEnv({ REDIS_URL: base.REDIS_URL, JWT_ACCESS_SECRET: base.JWT_ACCESS_SECRET }),
    ).toThrow(/DATABASE_URL/);
    expect(() => loadEnv({ ...base, DATABASE_URL: 'http://x' })).toThrow(/DATABASE_URL/);
  });

  it('thời hạn trượt không vượt tối đa', () => {
    expect(() => loadEnv({ ...base, REFRESH_WEB_IDLE_SEC: '9999999' })).toThrow();
  });

  it('CORS_ORIGINS tách theo dấu phẩy', () => {
    expect(loadEnv({ ...base, CORS_ORIGINS: 'http://a, https://b' }).CORS_ORIGINS).toEqual([
      'http://a',
      'https://b',
    ]);
  });
});

describe('cấu hình email (ADR-010 mục 6)', () => {
  const smtp = { SMTP_HOST: 'smtp.example.com', EMAIL_FROM: 'a@example.com' };

  it('mặc định tắt; chuỗi rỗng như chưa đặt', () => {
    const e = loadEmailEnv({ EMAIL_CHE_DO: '', SMTP_PORT: '', EMAIL_FROM: '', SMTP_SECURE: '' });
    expect(e).toMatchObject({
      EMAIL_CHE_DO: 'tat',
      SMTP_PORT: 587,
      SMTP_SECURE: false,
      EMAIL_GIOI_HAN_NGAY: 100,
      EMAIL_CHO_PHEP: [],
    });
    expect(loadEnv(base).EMAIL_CHE_DO).toBe('tat');
  });

  it('that với máy chủ ngoài cần đúng giá trị xác nhận (cả API lẫn CLI)', () => {
    const sai = { EMAIL_CHE_DO: 'that', ...smtp };
    for (const them of [
      {},
      { EMAIL_XAC_NHAN_GUI_THAT: 'co' },
      { EMAIL_XAC_NHAN_GUI_THAT: 'yes' },
    ]) {
      expect(() => loadEmailEnv({ ...sai, ...them })).toThrow(/EMAIL_XAC_NHAN_GUI_THAT/);
      expect(() => loadEnv({ ...base, ...sai, ...them })).toThrow(/EMAIL_XAC_NHAN_GUI_THAT/);
    }
    expect(
      loadEmailEnv({ ...sai, EMAIL_XAC_NHAN_GUI_THAT: 'gui-that-toi-khach-hang' }).EMAIL_CHE_DO,
    ).toBe('that');
  });

  it('that với máy chủ trên máy này (Mailpit) không cần xác nhận', () => {
    for (const host of ['localhost', '127.0.0.1', '::1']) {
      expect(loadEmailEnv({ EMAIL_CHE_DO: 'that', EMAIL_FROM: 'a@example.com', SMTP_HOST: host }).EMAIL_CHE_DO).toBe('that'); // prettier-ignore
    }
  });

  it('MOI_TRUONG=staging từ chối that, kể cả khi đã xác nhận hoặc dùng Mailpit', () => {
    const xacNhan = { EMAIL_CHE_DO: 'that', MOI_TRUONG: 'staging', EMAIL_FROM: 'a@example.com' };
    for (const them of [
      { ...smtp, EMAIL_XAC_NHAN_GUI_THAT: 'gui-that-toi-khach-hang' },
      { SMTP_HOST: '127.0.0.1' },
    ]) {
      expect(() => loadEmailEnv({ ...xacNhan, ...them })).toThrow(/cấm trên staging/);
      expect(() => loadEnv({ ...base, ...xacNhan, ...them })).toThrow(/cấm trên staging/);
    }
    // Staging vẫn dùng được danh_sach.
    expect(
      loadEmailEnv({
        EMAIL_CHE_DO: 'danh_sach',
        MOI_TRUONG: 'staging',
        ...smtp,
        EMAIL_CHO_PHEP: 'a@example.com',
      }).EMAIL_CHE_DO,
    ).toBe('danh_sach');
  });

  it('gia (ghi "Đã gửi" mà không gửi) bị cấm trên staging và production, còn dev và test thì được', () => {
    for (const them of [
      { NODE_ENV: 'production' },
      { MOI_TRUONG: 'staging' },
      { NODE_ENV: 'test', MOI_TRUONG: 'staging' },
    ]) {
      expect(() => loadEmailEnv({ EMAIL_CHE_DO: 'gia', ...them })).toThrow(/EMAIL_CHE_DO=gia/);
      expect(() => loadEnv({ ...base, EMAIL_CHE_DO: 'gia', ...them })).toThrow(/EMAIL_CHE_DO=gia/);
    }
    for (const NODE_ENV of ['development', 'test']) {
      expect(loadEmailEnv({ EMAIL_CHE_DO: 'gia', NODE_ENV }).EMAIL_CHE_DO).toBe('gia');
    }
    expect(loadEmailEnv({ NODE_ENV: 'production', MOI_TRUONG: 'staging' }).EMAIL_CHE_DO).toBe(
      'tat',
    );
  });

  it('danh_sach cần danh sách địa chỉ đầy đủ, chuyển hướng phải nằm trong danh sách, cần máy chủ và người gửi', () => {
    const ds = { EMAIL_CHE_DO: 'danh_sach', ...smtp };
    expect(() => loadEmailEnv(ds)).toThrow(/EMAIL_CHO_PHEP/);
    for (const sai of ['rac', '@example.com', '@gmail.com', 'a%b@example.com']) {
      expect(() => loadEmailEnv({ ...ds, EMAIL_CHO_PHEP: sai }), sai).toThrow(/EMAIL_CHO_PHEP/);
    }
    expect(() =>
      loadEmailEnv({ ...ds, EMAIL_CHO_PHEP: 'b@example.com', EMAIL_CHUYEN_HUONG: 'c@example.com' }),
    ).toThrow(/EMAIL_CHUYEN_HUONG phải nằm trong/);
    expect(() =>
      loadEmailEnv({ EMAIL_CHE_DO: 'danh_sach', EMAIL_CHO_PHEP: 'b@example.com' }),
    ).toThrow(/SMTP_HOST/);
    expect(() =>
      loadEmailEnv({ ...ds, EMAIL_CHO_PHEP: 'b@example.com', SMTP_USER: 'resend' }),
    ).toThrow(/SMTP_PASS/);
    expect(loadEmailEnv({ ...ds, EMAIL_CHO_PHEP: ' B@Example.com ' }).EMAIL_CHO_PHEP).toEqual([
      'b@example.com',
    ]);
  });

  it('chế độ lạ bị từ chối, không rơi về gửi thật', () => {
    expect(() => loadEmailEnv({ EMAIL_CHE_DO: 'THAT' })).toThrow(/EMAIL_CHE_DO/);
  });
});
