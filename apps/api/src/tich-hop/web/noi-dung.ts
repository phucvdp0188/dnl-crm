/**
 * Plugin (như Apps Script) có thể gửi JSON với bất kỳ `Content-Type` nào, hoặc không có. Chỉ cho route
 * WordPress: đổi sang một kiểu riêng và nhận nguyên Buffer; route khác giữ cách đọc thân như cũ.
 */
import type { FastifyInstance } from 'fastify';
import { DUONG_DAN_WORDPRESS } from './ky.js';

const KIEU_THO = 'application/x-dnl-wordpress';

export function nhanMoiContentType(fastify: FastifyInstance): void {
  fastify.addContentTypeParser(KIEU_THO, { parseAs: 'buffer' }, (_req, than, done) =>
    done(null, than),
  );
  fastify.addHook('onRequest', (req, _reply, done) => {
    if (req.method === 'POST' && req.routeOptions.url === DUONG_DAN_WORDPRESS) {
      req.headers['content-type'] = KIEU_THO;
    }
    done();
  });
}
