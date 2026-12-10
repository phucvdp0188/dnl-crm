import { an_du_lieu_su_kien, SENTRY_DATA_COLLECTION } from '@dnl/domain';
import * as Sentry from '@sentry/nextjs';
import { an_token } from './lib/an-token';

// NEXT_PUBLIC_SENTRY_DSN được gắn vào bundle LÚC BUILD (build arg của apps/web/Dockerfile).
// Không có thì không khởi tạo gì: dev và CI giữ nguyên hành vi.
const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN;
if (dsn) {
  Sentry.init({
    dsn,
    environment: process.env.NEXT_PUBLIC_SENTRY_ENVIRONMENT ?? process.env.NODE_ENV,
    dataCollection: SENTRY_DATA_COLLECTION,
    tracesSampleRate: 0,
    // Không bật Session Replay (ghi màn hình sẽ chứa dữ liệu khách).
    beforeSend: (su_kien) => an_token(an_du_lieu_su_kien(su_kien as never)) as never,
    beforeBreadcrumb: (b) => an_token(an_du_lieu_su_kien(b as never)) as never,
  });
}

export const onRouterTransitionStart = Sentry.captureRouterTransitionStart;
