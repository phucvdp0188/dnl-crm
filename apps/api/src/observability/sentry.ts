import { an_du_lieu_su_kien, SENTRY_DATA_COLLECTION } from '@dnl/domain';
import * as Sentry from '@sentry/node';
import type { Env } from '../config/env.js';

let bat = false;

/** Bật Sentry khi có `SENTRY_DSN`; không có thì không làm gì (dev, CI, test giữ nguyên hành vi). */
export function initSentry(
  env: Pick<Env, 'SENTRY_DSN' | 'SENTRY_ENVIRONMENT' | 'SENTRY_RELEASE' | 'NODE_ENV'>,
): boolean {
  if (!env.SENTRY_DSN) return false;
  Sentry.init({
    dsn: env.SENTRY_DSN,
    environment: env.SENTRY_ENVIRONMENT ?? env.NODE_ENV,
    release: env.SENTRY_RELEASE,
    dataCollection: SENTRY_DATA_COLLECTION,
    tracesSampleRate: 0,
    // Không thu body, cookie, header của request; phần còn lại bị quét trong an_du_lieu_su_kien.
    maxBreadcrumbs: 20,
    beforeSend: (su_kien) => an_du_lieu_su_kien(su_kien as never) as never,
    beforeBreadcrumb: (b) => an_du_lieu_su_kien(b as never) as never,
  });
  bat = true;
  return true;
}

/** Gửi lỗi 500 lên Sentry nếu đã bật. */
export function baoLoi(loi: unknown): void {
  if (bat) Sentry.captureException(loi);
}

export async function dongSentry(): Promise<void> {
  if (bat) await Sentry.close(2000);
}
