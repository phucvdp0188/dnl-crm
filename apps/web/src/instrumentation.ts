import { an_du_lieu_su_kien, SENTRY_DATA_COLLECTION } from '@dnl/domain';
import * as Sentry from '@sentry/nextjs';
import { an_token } from './lib/an-token';

/** Phía server (Node): bật khi có SENTRY_DSN lúc chạy; không có thì tắt. Không gửi dữ liệu cá nhân. */
export function register() {
  const dsn = process.env.SENTRY_DSN;
  if (!dsn || process.env.NEXT_RUNTIME !== 'nodejs') return;
  Sentry.init({
    dsn,
    environment: process.env.SENTRY_ENVIRONMENT ?? process.env.NODE_ENV,
    release: process.env.SENTRY_RELEASE,
    dataCollection: SENTRY_DATA_COLLECTION,
    tracesSampleRate: 0,
    beforeSend: (su_kien) => an_token(an_du_lieu_su_kien(su_kien as never)) as never,
    beforeBreadcrumb: (b) => an_token(an_du_lieu_su_kien(b as never)) as never,
  });
}

export const onRequestError = Sentry.captureRequestError;
