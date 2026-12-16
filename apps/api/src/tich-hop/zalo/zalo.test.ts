/** S7-M3 lát d: phần thuần của Zalo (mã hóa, chữ ký webhook, PKCE, mã liên kết, hàng rào cấu hình). Không DB. */
import { createHash, randomBytes } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { loadEnv, loadZaloEnv } from '../../config/env.js';
import { giaiMa, khoaTuBase64, maHoa } from '../bi-mat/ma-hoa.js';
import { taoPkce } from './oauth.js';
import { timTheoMa, tinhMaLienHe } from './ma-lien-ket.js';
import { chuanHoaNoiDung, chuKyDung, docSuKien, tinhMac, type SuKienTho } from './webhook.js';

const khoa = () => khoaTuBase64(randomBytes(32).toString('base64'));

describe('AES-256-GCM (ma-hoa)', () => {
  it('mã hóa rồi giải mã đúng; mỗi lần IV khác nhau', () => {
    const k = khoa();
    const a = maHoa(k, 'zalo.access', 'token-bi-mat');
    const b = maHoa(k, 'zalo.access', 'token-bi-mat');
    expect(a.equals(b)).toBe(false);
    expect(a.includes(Buffer.from('token-bi-mat'))).toBe(false);
    expect(giaiMa(k, 'zalo.access', a)).toBe('token-bi-mat');
  });
  it('sai khóa, sai tên dòng (AAD) hoặc sửa một byte đều lỗi, không lộ dữ liệu', () => {
    const k = khoa();
    const m = maHoa(k, 'zalo.access', 'x');
    expect(() => giaiMa(khoa(), 'zalo.access', m)).toThrow('giai_ma_loi');
    expect(() => giaiMa(k, 'zalo.refresh', m)).toThrow('giai_ma_loi');
    const sua = Buffer.from(m);
    sua[sua.length - 1]! ^= 1;
    expect(() => giaiMa(k, 'zalo.access', sua)).toThrow('giai_ma_loi');
    expect(() => giaiMa(k, 'zalo.access', Buffer.alloc(5))).toThrow('giai_ma_loi');
  });
  it('khóa phải 32 byte', () => {
    expect(() => khoaTuBase64(Buffer.alloc(16).toString('base64'))).toThrow();
  });
  it('dấu vân tay khóa khác nhau theo khóa, ổn định theo cùng khóa', () => {
    const b = randomBytes(32).toString('base64');
    expect(khoaTuBase64(b).phienBan).toBe(khoaTuBase64(b).phienBan);
    expect(khoa().phienBan).not.toBe(khoa().phienBan);
  });
});

describe('chữ ký webhook (X-ZEvent-Signature)', () => {
  const APP = '360846524940903967';
  const SECRET = 'oa-secret-gia';
  const than = JSON.stringify({
    app_id: APP,
    sender: { id: '246845883529197922' },
    recipient: { id: '388613280878808645' },
    event_name: 'user_send_text',
    message: { text: 'xin chào', msg_id: 'm1' },
    timestamp: '1790000000000',
  });
  it('mac = sha256(appId + data + timestamp + secret), hex', () => {
    const mac = tinhMac(APP, than, '1790000000000', SECRET);
    expect(mac).toBe(
      createHash('sha256').update(`${APP}${than}1790000000000${SECRET}`).digest('hex'),
    );
  });
  it('đúng, hoa/thường, có tiền tố mac=; sai, thiếu, khác độ dài đều từ chối', () => {
    const mac = tinhMac(APP, than, '1790000000000', SECRET);
    expect(chuKyDung(mac, mac)).toBe(true);
    expect(chuKyDung(mac.toUpperCase(), mac)).toBe(true);
    expect(chuKyDung(`mac=${mac}`, mac)).toBe(true);
    expect(chuKyDung(`${mac.slice(0, -1)}0`, mac)).toBe(false);
    expect(chuKyDung(mac.slice(1), mac)).toBe(false);
    expect(chuKyDung(undefined, mac)).toBe(false);
    expect(chuKyDung('', mac)).toBe(false);
  });
  it('thân bị sửa một ký tự thì mac khác', () => {
    expect(tinhMac(APP, than, '1', SECRET)).not.toBe(
      tinhMac(APP, than.replace('xin', 'xim'), '1', SECRET),
    );
  });
  it('đọc sự kiện: giữ chuỗi timestamp gốc; từ chối thân hỏng hoặc thiếu trường', () => {
    const d = docSuKien(than);
    expect(d.ok && d.timestamp).toBe('1790000000000');
    expect(docSuKien('{không phải json').ok).toBe(false);
    expect(docSuKien('{"app_id":"1"}').ok).toBe(false);
    expect(
      docSuKien(
        JSON.stringify({ app_id: '1', event_name: 'x', sender: { id: '' }, timestamp: '1' }),
      ).ok,
    ).toBe(false);
  });
  it('Z73: tin không phải chữ có nhãn và url', () => {
    const ev = (event_name: string, extra: object): SuKienTho => ({
      app_id: APP,
      event_name,
      sender: { id: '1' },
      timestamp: '1',
      message: { msg_id: 'm', ...extra },
    });
    expect(chuanHoaNoiDung(ev('user_send_text', { text: 'chào' }))).toBe('chào');
    expect(
      chuanHoaNoiDung(
        ev('user_send_image', {
          attachments: [{ type: 'image', payload: { url: 'https://f.example/a.jpg' } }],
        }),
      ),
    ).toBe('[Ảnh gửi qua Zalo] https://f.example/a.jpg');
    // url không phải http(s) bị bỏ
    expect(
      chuanHoaNoiDung(
        ev('user_send_file', { attachments: [{ payload: { url: 'javascript:x' } }] }),
      ),
    ).toBe('[File gửi qua Zalo]');
  });
});

describe('PKCE', () => {
  it('verifier 43 ký tự base64url, challenge = base64url(sha256(verifier)) không padding', () => {
    const { verifier, challenge } = taoPkce();
    expect(verifier).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(challenge).toBe(createHash('sha256').update(verifier, 'ascii').digest('base64url'));
    expect(challenge).not.toContain('=');
    expect(taoPkce().verifier).not.toBe(verifier);
  });
  it('vector RFC 7636', () => {
    // Phụ lục B của RFC 7636.
    const v = 'dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk';
    expect(createHash('sha256').update(v, 'ascii').digest('base64url')).toBe(
      'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM',
    );
  });
});

describe('mã liên kết', () => {
  const km = randomBytes(32).toString('base64');
  it('6 số, ổn định, đổi theo muối, mã và khóa', () => {
    const a = tinhMaLienHe(km, 'LH00001', null);
    expect(a).toMatch(/^\d{6}$/);
    expect(tinhMaLienHe(km, 'LH00001', null)).toBe(a);
    expect(tinhMaLienHe(km, 'LH00001', 'muoi-moi')).not.toBe(a);
    expect(tinhMaLienHe(km, 'LH00002', null)).not.toBe(a);
    expect(tinhMaLienHe(randomBytes(32).toString('base64'), 'LH00001', null)).not.toBe(a);
  });
  it('tra ngược: đúng một người thì khớp, hai người trùng mã hoặc không ai thì null', () => {
    const ds = [
      { id: 'a', code: 'LH1', zaloMaMoi: null },
      { id: 'b', code: 'LH2', zaloMaMoi: null },
    ];
    expect(timTheoMa(km, tinhMaLienHe(km, 'LH2', null), ds)?.id).toBe('b');
    expect(timTheoMa(km, '000000', [{ id: 'x', code: 'LH9', zaloMaMoi: null }])).toBeNull();
    const trung = [
      { id: 'a', code: 'LH1', zaloMaMoi: null },
      { id: 'a2', code: 'LH1', zaloMaMoi: null },
    ];
    expect(timTheoMa(km, tinhMaLienHe(km, 'LH1', null), trung)).toBeNull();
  });
});

describe('hàng rào cấu hình Zalo (R10)', () => {
  const k = randomBytes(32).toString('base64');
  const co = { ZALO_APP_ID: '123', ZALO_OA_SECRET: 's', TICH_HOP_KHOA: k };
  it('mặc định tat, không cần gì', () => {
    expect(loadZaloEnv({}).ZALO_CHE_DO).toBe('tat');
  });
  it('gia cần khóa, App ID, OA secret', () => {
    expect(() => loadZaloEnv({ ZALO_CHE_DO: 'gia' })).toThrow(/TICH_HOP_KHOA/);
    expect(() => loadZaloEnv({ ZALO_CHE_DO: 'gia', TICH_HOP_KHOA: k })).toThrow(/ZALO_APP_ID/);
    expect(loadZaloEnv({ ZALO_CHE_DO: 'gia', ...co }).ZALO_CHE_DO).toBe('gia');
  });
  it('that cần thêm App secret và bị cấm trên staging', () => {
    expect(() => loadZaloEnv({ ZALO_CHE_DO: 'that', ...co })).toThrow(/ZALO_APP_SECRET/);
    expect(() =>
      loadZaloEnv({ ZALO_CHE_DO: 'that', ...co, ZALO_APP_SECRET: 'x', MOI_TRUONG: 'staging' }),
    ).toThrow(/staging/);
    expect(loadZaloEnv({ ZALO_CHE_DO: 'that', ...co, ZALO_APP_SECRET: 'x' }).ZALO_CHE_DO).toBe(
      'that',
    );
  });
  it('gia bị cấm trên production', () => {
    expect(() => loadZaloEnv({ ZALO_CHE_DO: 'gia', ...co, NODE_ENV: 'production' })).toThrow(
      /production/,
    );
  });
  it('khóa sai độ dài bị từ chối', () => {
    expect(() => loadZaloEnv({ ZALO_CHE_DO: 'gia', ...co, TICH_HOP_KHOA: 'abc' })).toThrow(
      /32 byte/,
    );
  });
  it('loadEnv cũng kiểm (staging + that)', () => {
    const goc = {
      DATABASE_URL: 'postgres://a:b@localhost:5432/x',
      REDIS_URL: 'redis://localhost:6379',
      JWT_ACCESS_SECRET: randomBytes(32).toString('base64url'),
    };
    expect(() =>
      loadEnv({ ...goc, ZALO_CHE_DO: 'that', ...co, ZALO_APP_SECRET: 'x', MOI_TRUONG: 'staging' }),
    ).toThrow(/staging/);
  });
});
