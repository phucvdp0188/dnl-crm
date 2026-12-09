import { describe, expect, it } from 'vitest';
import { dsnHopLe, taoCauHinhSentry } from './theo-doi';

const DSN = 'https://abc123@o1.ingest.sentry.io/42';

describe('taoCauHinhSentry', () => {
  it.each([[undefined], [''], ['  '], ['<DSN>'], ['abc'], ['https://sentry.io/42']])(
    'DSN %j → tắt hẳn',
    (dsn) => {
      expect(taoCauHinhSentry({ EXPO_PUBLIC_SENTRY_DSN: dsn })).toBeNull();
    },
  );
  it('DSN hợp lệ: tắt thu thập, replay, ảnh chụp, tracing', () => {
    const c = taoCauHinhSentry({ EXPO_PUBLIC_SENTRY_DSN: DSN })!;
    expect(dsnHopLe(DSN)).toBe(true);
    expect(c.dataCollection).toMatchObject({
      userInfo: false,
      cookies: false,
      httpHeaders: false,
      httpBodies: [],
      urlQueryParams: false,
    });
    expect(c).toMatchObject({
      sendDefaultPii: false,
      tracesSampleRate: 0,
      attachScreenshot: false,
      attachViewHierarchy: false,
      environment: 'production',
    });
    expect(c).not.toHaveProperty('replaysSessionSampleRate');
    expect(c).not.toHaveProperty('integrations');
  });
  it('beforeSend gỡ header, body, email, SĐT, người dùng', () => {
    const c = taoCauHinhSentry({ EXPO_PUBLIC_SENTRY_DSN: DSN })!;
    const ra = JSON.stringify(
      c.beforeSend({
        message: 'lỗi cho a@b.vn gọi 0912345678',
        user: { id: 7, email: 'a@b.vn' },
        request: {
          url: 'https://x/v1/a?token=1',
          headers: { authorization: 'Bearer z' },
          data: { ten: 'K' },
        },
      } as never),
    );
    for (const s of ['a@b.vn', '0912345678', 'Bearer', 'token=1', '"data"', 'headers'])
      expect(ra).not.toContain(s);
  });
});
