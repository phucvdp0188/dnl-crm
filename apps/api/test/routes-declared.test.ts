import { METHOD_METADATA, PATH_METADATA } from '@nestjs/common/constants.js';
import { ModulesContainer } from '@nestjs/core';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { AUTHENTICATED, PUBLIC, REQUIRE_PERMISSIONS } from '../src/auth/decorators.js';
import { testEnv } from './support/test-env.js';

/**
 * ADR-004: "Mọi endpoint mới phải khai báo quyền và scope; CI có kiểm tra endpoint thiếu khai báo."
 * Duyệt mọi controller đã đăng ký; handler nào thiếu @Public / @Authenticated / @RequirePermission thì fail.
 * Không cần Postgres hay Redis (chỉ khởi tạo module, không kết nối).
 */
describe('mọi route phải khai báo quyền', () => {
  let app: NestFastifyApplication;

  beforeAll(async () => {
    app = await createApp({ env: testEnv(), logger: false });
  });

  afterAll(async () => {
    await app.close();
  });

  it('không có handler nào thiếu khai báo', () => {
    const missing: string[] = [];
    const publicRoutes: string[] = [];
    let count = 0;
    for (const mod of app.get(ModulesContainer).values()) {
      for (const wrapper of mod.controllers.values()) {
        const cls = wrapper.metatype as (new (...a: never[]) => object) | null;
        if (!cls) continue;
        const proto = cls.prototype as Record<string, unknown>;
        for (const name of Object.getOwnPropertyNames(proto)) {
          const handler = proto[name];
          if (name === 'constructor' || typeof handler !== 'function') continue;
          if (Reflect.getMetadata(METHOD_METADATA, handler) === undefined) continue;
          count++;
          const label = `${cls.name}.${name} (${String(Reflect.getMetadata(PATH_METADATA, cls))})`;
          const declared = [PUBLIC, AUTHENTICATED, REQUIRE_PERMISSIONS].some(
            (k) =>
              Reflect.getMetadata(k, handler) !== undefined ||
              Reflect.getMetadata(k, cls) !== undefined,
          );
          if (!declared) missing.push(label);
          if (Reflect.getMetadata(PUBLIC, handler) || Reflect.getMetadata(PUBLIC, cls))
            publicRoutes.push(label);
        }
      }
    }
    expect(count).toBeGreaterThan(0);
    expect(missing).toEqual([]);
    // Route công khai phải được duyệt có chủ đích: thêm vào danh sách này khi cần.
    expect(publicRoutes.sort()).toEqual([
      'AuthController.login (auth)',
      'AuthController.logout (auth)',
      'AuthController.refresh (auth)',
      'HealthController.get (health)',
      'HealthController.ready (health)',
      'PublicDoiChieuController.pdf (public/reconciliations)',
      'PublicDoiChieuController.respond (public/reconciliations)',
      'PublicDoiChieuController.view (public/reconciliations)',
      'PublicKhaoSatController.respond (public/surveys)',
      'PublicKhaoSatController.view (public/surveys)',
      'PublicQuotesController.decide (public/quotes)',
      'PublicQuotesController.pdf (public/quotes)',
      'PublicQuotesController.view (public/quotes)',
      'PublicReportsController.decide (public/reports)',
      'PublicReportsController.view (public/reports)',
      'WebsitePublicController.nhan (integrations)',
      'ZaloPublicController.callback (integrations/zalo)',
      'ZaloPublicController.webhook (integrations/zalo)',
    ]);
  });
});
