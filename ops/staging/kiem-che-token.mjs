/**
 * Kiểm Caddy không ghi token link công khai và dữ liệu cá nhân trong query vào log. Chạy trên máy dev (cần Docker):
 *
 *   node ops/staging/kiem-che-token.mjs [đường dẫn Caddyfile]
 *
 * Dựng đúng `ops/staging/Caddyfile` với STAGING_HOST=localhost và một upstream giả (`api`, `web`),
 * gửi giá trị GIẢ qua mọi đường (URL, Referer, header Next, Location, cổng 80, upstream tắt = 502),
 * rồi soát `docker logs`. Container, mạng riêng, cổng ngẫu nhiên trên 127.0.0.1; tự dọn.
 */
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import { tmpdir } from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { setTimeout as cho } from 'node:timers/promises';

const IMAGE = 'caddy:2-alpine';
const goc = path.join(import.meta.dirname, '../..');
const caddyfile = path.resolve(process.argv[2] ?? path.join(goc, 'ops/staging/Caddyfile'));

// Giá trị giả, đúng dạng thật: token 43 ký tự base64url (HMAC-SHA256).
const TOKEN = 'TokenGia_khong-that_0123456789abcdefghijklm';
const TOKEN_CUT = TOKEN.slice(0, 20); // link bị ứng dụng thư cắt cụt
const CODE = 'maOauthGia123';
const STATE = 'trangThaiGia456';
// Dữ liệu cá nhân giả trong query, mã hóa như trình duyệt gửi.
const TEN = encodeURIComponent('Nguyễn Văn Giả');
const SDT = '0900000000';
const MST = '0300000000';
const EMAIL = encodeURIComponent('khach.gia@example.test');
const USERNAME = 'nv.gia';
const PUSH = encodeURIComponent('ExponentPushToken[pushGia123]');
const NCC = 'NccGiaABC';
const LONG = 'tuKhoaLongGia';
const BI_MAT = [TOKEN, TOKEN_CUT, TOKEN.slice(-20), CODE, STATE];
BI_MAT.push(TEN, SDT, MST, EMAIL, USERNAME, PUSH, NCC, LONG);

const DUONG_DAN = [
  `/bao-gia/${TOKEN}`,
  `/doi-chieu/${TOKEN}`,
  `/duyet-bao-cao/${TOKEN}`,
  `/khao-sat/${TOKEN}`,
  `/khao-sat/${TOKEN_CUT}`,
  `/bao-gia/${TOKEN}?_rsc=1abc`,
  `/v1/public/quotes/${TOKEN}`,
  `/v1/public/quotes/${TOKEN}/pdf`,
  `/v1/public/quotes/${TOKEN}:decide`,
  `/v1/public/reconciliations/${TOKEN}:respond`,
  `/v1/public/reports/${TOKEN}:decide`,
  `/v1/public/surveys/${TOKEN}:respond`,
  `/v1/public/surveys/${TOKEN_CUT}`,
  `/trang-moi-chua-khai/${TOKEN}`,
  `/login?next=%2Fbao-gia%2F${TOKEN}`,
  `/v1/integrations/zalo/oauth/callback?code=${CODE}&state=${STATE}`,
  `/v1/customers?q=${TEN}&limit=20`,
  `/v1/search?q=${SDT}`,
  `/v1/customers.csv?ky=2026-12&q=${MST}`,
  `/v1/contacts?limit=20&Q=${EMAIL}`,
  `/v1/audit-log?actor=${USERNAME}&limit=50`,
  `/v1/me/push-tokens?token=${PUSH}`,
  `/v1/vendor-orders?nha_cung_cap=${NCC}`,
  `/login?tiep=%2Fcustomers%3Fq%3D${LONG}`,
  `/login?tiep=%2Fwork-board`,
];

const HEADER = {
  'user-agent': 'kiem-che-token/1',
  referer: `https://localhost/bao-gia/${TOKEN}`,
  'next-url': `/doi-chieu/${TOKEN}`,
  'next-router-state-tree': encodeURIComponent(JSON.stringify(['token', TOKEN_CUT])),
};

function docker(...args) {
  const r = spawnSync('docker', args, { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 });
  if (r.status !== 0) throw new Error(`docker ${args[0]} lỗi: ${r.stderr || r.error}`);
  return r.stdout + r.stderr;
}

function goi(giao_thuc, port, duong_dan, them = {}) {
  const mod = giao_thuc === 'https' ? https : http;
  return new Promise((xong, loi) => {
    const req = mod.request(
      {
        host: '127.0.0.1',
        port,
        path: duong_dan,
        // Chứng chỉ nội bộ của Caddy cho `localhost`, chỉ dùng trong bài kiểm này.
        rejectUnauthorized: false,
        servername: 'localhost',
        headers: { host: 'localhost', ...HEADER, ...them },
      },
      (res) => {
        res.resume();
        res.on('end', () => xong(res.statusCode));
      },
    );
    req.on('error', loi);
    req.end();
  });
}

const ten = `kct-${process.pid}`;
const thu_muc = mkdtempSync(path.join(tmpdir(), 'kct-'));
const loi = [];
const kiem = (dung, thong_bao) => {
  if (!dung) loi.push(thong_bao);
};

try {
  const gia = path.join(thu_muc, 'Caddyfile');
  writeFileSync(
    gia,
    `{
	admin off
	auto_https off
}
:3000, :3001 {
	@chuyen header X-Kiem-Chuyen *
	redir @chuyen {uri} 308
	respond "ok" 200
}
`,
  );
  docker('network', 'create', ten);
  docker(
    ...['run', '-d', '--name', `${ten}-gia`, '--network', ten],
    ...['--network-alias', 'api', '--network-alias', 'web'],
    ...['-v', `${gia}:/etc/caddy/Caddyfile:ro`, IMAGE],
  );
  docker(
    ...['run', '-d', '--name', `${ten}-caddy`, '--network', ten],
    ...['-e', 'STAGING_HOST=localhost', '-e', 'ACME_EMAIL=kiem@example.test'],
    ...['-p', '127.0.0.1::443', '-p', '127.0.0.1::80'],
    ...['-v', `${caddyfile}:/etc/caddy/Caddyfile:ro`, IMAGE],
  );
  const cong = (p) => Number(docker('port', `${ten}-caddy`, p).split('\n')[0].split(':').pop());
  const c443 = cong('443/tcp');
  const c80 = cong('80/tcp');

  for (let i = 0; ; i++) {
    try {
      if ((await goi('https', c443, '/')) === 200) break;
    } catch {
      /* chưa sẵn sàng */
    }
    if (i > 60) throw new Error(`Caddy không lên:\n${docker('logs', `${ten}-caddy`)}`);
    await cho(500);
  }

  for (const d of DUONG_DAN) kiem((await goi('https', c443, d)) === 200, `không trả 200: ${d}`);
  kiem(
    (await goi('https', c443, `/bao-gia/${TOKEN}`, { 'x-kiem-chuyen': '1' })) === 308,
    'không chuyển hướng 308',
  );
  await goi('https', c443, '/v1/referer', { referer: `https://localhost/customers?q=${SDT}` });
  for (const d of DUONG_DAN) await goi('http', c80, d);
  docker('rm', '-f', `${ten}-gia`);
  for (const d of DUONG_DAN) kiem((await goi('https', c443, d)) >= 500, `upstream tắt: ${d}`);
  await cho(1000);

  const log = docker('logs', `${ten}-caddy`);
  const dong = log.split('\n');
  for (const bm of BI_MAT) {
    const lo = dong.filter((l) => l.includes(bm));
    kiem(lo.length === 0, `log còn "${bm}" ở ${lo.length} dòng, ví dụ:\n${lo[0]?.slice(0, 600)}`);
  }
  const truy_cap = dong.filter((l) => l.includes('handled request'));
  const phai_co = [
    '/bao-gia/:token',
    '/doi-chieu/:token',
    '/duyet-bao-cao/:token',
    '/khao-sat/:token',
    '/v1/public/quotes/:token/pdf',
    '/v1/public/quotes/:token:decide',
    '/v1/public/surveys/:token:respond',
    '/trang-moi-chua-khai/:token',
    '/oauth/callback?code=:token&state=:token',
    // Tên tham số, đường dẫn và tham số thường phải còn để gỡ lỗi.
    '/v1/customers?q=:token&limit=20',
    '/v1/customers.csv?ky=2026-12&q=:token',
    '/v1/contacts?limit=20&Q=:token',
    '/v1/audit-log?actor=:token&limit=50',
    '/v1/me/push-tokens?token=:token',
    '/v1/vendor-orders?nha_cung_cap=:token',
    '/login?tiep=%2Fcustomers%3F:token',
    '/login?tiep=%2Fwork-board',
    'https://localhost/customers?q=:token',
  ];
  for (const s of phai_co) {
    kiem(
      truy_cap.some((l) => l.includes(s)),
      `log truy cập thiếu "${s}"`,
    );
  }
  kiem(truy_cap.length > DUONG_DAN.length * 2, `chỉ có ${truy_cap.length} dòng log truy cập`);
  kiem(
    truy_cap.some((l) => l.includes('kiem-che-token/1')),
    'log thiếu User-Agent',
  );
  kiem(
    truy_cap.some((l) => l.includes('https://localhost/bao-gia/:token')),
    'log thiếu Referer đã che',
  );
  kiem(
    dong.some((l) => l.includes('http.log.error') && l.includes('/bao-gia/:token')),
    'không thấy log lỗi 502 đã che',
  );
  if (process.env.IN_LOG) console.log(log);
  else console.log(`Mẫu:\n${truy_cap.find((l) => l.includes('/pdf'))}`);
} finally {
  spawnSync('docker', ['rm', '-fv', `${ten}-gia`, `${ten}-caddy`]);
  spawnSync('docker', ['network', 'rm', ten]);
  rmSync(thu_muc, { recursive: true, force: true });
}

if (loi.length) {
  console.error(`FAIL (${loi.length}):\n- ${loi.join('\n- ')}`);
  process.exit(1);
}
console.log('PASS: log Caddy không còn token, code, state, dữ liệu cá nhân trong query.');
