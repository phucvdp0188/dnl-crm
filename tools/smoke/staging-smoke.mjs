#!/usr/bin/env node
/**
 * Smoke test CHỈ ĐỌC cho staging (ADR-006). Không phụ thuộc gói ngoài, chỉ dùng Node 22.
 *
 *   SMOKE_BASE_URL=https://crm.mocongty.net node tools/smoke/staging-smoke.mjs
 *
 * Tùy chọn: SMOKE_USERNAME + SMOKE_PASSWORD (đọc từ môi trường, không lưu) để thử đăng nhập
 * rồi GET /v1/me. Đăng nhập chỉ tạo một phiên và một dòng nhật ký, sau đó đăng xuất; không ghi
 * dữ liệu nghiệp vụ. Dùng tài khoản thử của dữ liệu giả hoặc ẩn danh, không bao giờ tài khoản thật.
 * Thoát với mã 1 khi có mục FAIL.
 */
import tls from 'node:tls';

const goc = process.env.SMOKE_BASE_URL;
if (!goc) {
  console.error('Thiếu SMOKE_BASE_URL (ví dụ https://crm.mocongty.net).');
  process.exit(2);
}
const url = new URL(goc);
const cucBo = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
if (url.protocol !== 'https:' && !cucBo) {
  console.error('SMOKE_BASE_URL phải là HTTPS (chỉ localhost được dùng HTTP).');
  process.exit(2);
}
const base = url.origin;
console.log(`Đích: ${base}${cucBo ? ' (máy cục bộ)' : ''}`);

let loi = 0;
const ghi = (ok, ten, chiTiet = '') => {
  if (!ok) loi++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${ten}${chiTiet ? ` – ${chiTiet}` : ''}`);
};
const lay = (duong, init = {}) =>
  fetch(base + duong, { redirect: 'manual', signal: AbortSignal.timeout(15_000), ...init });

async function kiem(ten, fn) {
  try {
    await fn();
  } catch (e) {
    ghi(false, ten, e instanceof Error ? e.message : String(e));
  }
}

await kiem('GET /v1/health', async () => {
  const r = await lay('/v1/health');
  ghi(r.status === 200, 'GET /v1/health', `HTTP ${r.status}`);
});

await kiem('GET /v1/health/ready', async () => {
  const r = await lay('/v1/health/ready');
  const b = await r.json().catch(() => ({}));
  ghi(
    r.status === 200 && b.status === 'ok',
    'GET /v1/health/ready',
    `HTTP ${r.status} ${JSON.stringify(b.checks ?? b)}`,
  );
});

await kiem('GET /login', async () => {
  const r = await lay('/login');
  const loai = r.headers.get('content-type') ?? '';
  ghi(r.status === 200 && loai.includes('text/html'), 'GET /login (web)', `HTTP ${r.status}`);
  if (!cucBo) {
    ghi(Boolean(r.headers.get('strict-transport-security')), 'Header HSTS');
    ghi(r.headers.get('x-content-type-options') === 'nosniff', 'Header X-Content-Type-Options');
  }
});

await kiem('Route cần đăng nhập từ chối khi không có token', async () => {
  const r = await lay('/v1/me');
  ghi(r.status === 401, 'GET /v1/me không token → 401', `HTTP ${r.status}`);
});

if (!cucBo) {
  await kiem('Chứng chỉ TLS', async () => {
    const han = await new Promise((xong, hong) => {
      const s = tls.connect(
        { host: url.hostname, port: Number(url.port) || 443, servername: url.hostname },
        () => {
          const c = s.getPeerCertificate();
          s.end();
          xong(c.valid_to ? (new Date(c.valid_to) - Date.now()) / 86_400_000 : NaN);
        },
      );
      s.setTimeout(10_000, () => s.destroy(new Error('quá thời gian')));
      s.on('error', hong);
    });
    ghi(
      han > 14,
      'Chứng chỉ còn hạn > 14 ngày',
      Number.isNaN(han) ? 'không đọc được' : `còn ${Math.floor(han)} ngày`,
    );
  });
}

if (process.env.SMOKE_USERNAME && process.env.SMOKE_PASSWORD) {
  await kiem('Đăng nhập', async () => {
    const r = await lay('/v1/auth/login', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        username: process.env.SMOKE_USERNAME,
        password: process.env.SMOKE_PASSWORD,
        client: 'mobile', // refresh token trả trong body, không phụ thuộc cookie hay Origin
      }),
    });
    const b = await r.json().catch(() => ({}));
    ghi(r.status === 200 && Boolean(b.access_token), 'POST /v1/auth/login', `HTTP ${r.status}`);
    if (!b.access_token) return;
    const me = await lay('/v1/me', { headers: { authorization: `Bearer ${b.access_token}` } });
    ghi(me.status === 200, 'GET /v1/me có token', `HTTP ${me.status}`);
    if (b.refresh_token) {
      const out = await lay('/v1/auth/logout', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ refresh_token: b.refresh_token }),
      });
      ghi(out.status === 204, 'POST /v1/auth/logout', `HTTP ${out.status}`);
    }
  });
} else {
  console.log('SKIP  Đăng nhập (không có SMOKE_USERNAME/SMOKE_PASSWORD)');
}

console.log(loi === 0 ? '\nTất cả PASS.' : `\n${loi} mục FAIL.`);
process.exit(loi === 0 ? 0 : 1);
