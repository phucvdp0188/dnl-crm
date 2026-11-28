// Sinh test vector mật khẩu bằng CHÍNH mã Auth.js của hệ cũ (chỉ đọc), không dùng hash thật.
// Chạy: node tools/legacy/gen-auth-vectors.mjs [đường-dẫn-Auth.js] [file-ra]
// Mặc định đọc E:\Home_PC\DNL_CRM_v1\Auth.js, ghi apps/api/test/fixtures/legacy-password-vectors.json.
//
// Auth.js được chạy nguyên văn trong node:vm. Chỉ giả lập `Utilities` của Apps Script:
// mảng byte có dấu (-128..127) như Java, HMAC-SHA256 và SHA-256 qua node:crypto.
import { createHash, createHmac } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { createContext, runInContext } from 'node:vm';

const src = process.argv[2] ?? 'E:\\Home_PC\\DNL_CRM_v1\\Auth.js';
const out = process.argv[3] ?? new URL('../../apps/api/test/fixtures/legacy-password-vectors.json', import.meta.url);

const toSigned = (buf) => Array.from(buf, (b) => (b > 127 ? b - 256 : b));
const toBuffer = (bytes) =>
  typeof bytes === 'string' ? Buffer.from(bytes, 'utf8') : Buffer.from(bytes.map((b) => b & 255));

const Utilities = {
  DigestAlgorithm: { SHA_256: 'sha256' },
  Charset: { UTF_8: 'utf8' },
  newBlob: (s) => ({ getBytes: () => toSigned(Buffer.from(String(s), 'utf8')) }),
  computeHmacSha256Signature: (value, key) =>
    toSigned(createHmac('sha256', toBuffer(key)).update(toBuffer(value)).digest()),
  computeDigest: (algo, value) => toSigned(createHash(algo).update(toBuffer(value)).digest()),
};

const context = createContext({ Utilities });
runInContext(readFileSync(src, 'utf8'), context, { filename: 'Auth.js' });
const { pbkdf2_, hash_, PW_ITER } = context;
if (typeof pbkdf2_ !== 'function' || typeof hash_ !== 'function') {
  throw new Error('Không tìm thấy pbkdf2_ / hash_ trong Auth.js');
}

// Mật khẩu và salt giả. Salt hệ cũ là 16 ký tự hex lấy từ UUID (`Auth.js:makePassword_`).
const passwords = [
  'matkhau123',
  'Mật khẩu có dấu ✓',
  '',
  'P@ss w0rd!#$%',
  'k'.repeat(100), // khóa HMAC dài hơn 64 byte
  '😀 emoji 4 byte',
];
const salts = ['a1b2c3d4e5f60718', '0123456789abcdef', '1234567890123456', 'muối-ü', ''];
const iterations = [1, 2, 600, PW_ITER];

const pbkdf2 = [];
for (const password of passwords) {
  for (const salt of salts) {
    for (const iter of iterations) {
      if (iter === PW_ITER || salt === salts[0] || password === passwords[0]) {
        pbkdf2.push({ salt, password, iterations: iter, stored: `pbkdf2$${iter}$${pbkdf2_(salt, password, iter)}` });
      }
    }
  }
}
const sha256 = [];
for (const password of passwords) {
  for (const salt of salts) sha256.push({ salt, password, stored: hash_(salt, password) });
}

const result = {
  _note: 'Sinh bằng tools/legacy/gen-auth-vectors.mjs từ Auth.js (hệ cũ). Mật khẩu và salt là dữ liệu giả.',
  source: { file: 'Auth.js', build: context.BUILD_?.Auth ?? null, PW_ITER },
  pbkdf2,
  sha256,
};
writeFileSync(out, JSON.stringify(result, null, 2) + '\n');
console.log(`Đã ghi ${pbkdf2.length} vector pbkdf2, ${sha256.length} vector sha256`);
