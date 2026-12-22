/**
 * S7-M3 lát d: Zalo lõi với `ZaloGia` (không gọi Zalo thật): token đơn luồng, OAuth, webhook, mã liên kết,
 * hộp chưa liên kết, đối soát, bí mật. Dữ liệu giả.
 */
import { createHash, randomBytes } from 'node:crypto';
import { eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createDb, createPool } from '../src/db/client.js';
import {
  auditLog,
  biMatTichHop,
  khachHang,
  khLienHe,
  lienHe,
  thongBao,
  tinDi,
  traoDoi,
  zaloSuKien,
} from '../src/db/schema/index.js';
import { chayHangNgay } from '../src/jobs/daily.js';
import { boKhoaTuEnv, doiKhoa, docBiMat, TEN_ACCESS } from '../src/tich-hop/bi-mat/bi-mat.js';
import { tinhMaLienHe } from '../src/tich-hop/zalo/ma-lien-ket.js';
import { xepTinZalo } from '../src/tich-hop/zalo/xep-tin-zalo.js';
import { doiSoat, xuLyChoXuLy } from '../src/tich-hop/zalo/su-kien.js';
import { guiTinZaloCho } from '../src/tich-hop/zalo/tin-zalo.js';
import { xoaNoiDungZalo } from '../src/tich-hop/zalo/giu-noi-dung.js';
import { tinhMac } from '../src/tich-hop/zalo/webhook.js';
import { LoiZalo } from '../src/tich-hop/zalo/zalo-client.js';
import { ZALO_CTX, type ZaloCtx } from '../src/tich-hop/zalo/zalo-ctx.js';
import { ZaloGia } from '../src/tich-hop/zalo/zalo-gia.js';
import { ZaloTokenService } from '../src/tich-hop/zalo/zalo-token.js';
import { createCrmWorld, type CrmWorld } from './support/crm.js';
import { createKhachHang } from './support/factory.js';

const APP_ID = '360846524940903967';
const OA_SECRET = 'oa-secret-gia-chi-de-test';
const KHOA = randomBytes(32).toString('base64');
const ZALO_ENV = {
  ZALO_CHE_DO: 'gia',
  ZALO_APP_ID: APP_ID,
  ZALO_OA_SECRET: OA_SECRET,
  TICH_HOP_KHOA: KHOA,
};

let w: CrmWorld;
let ctx: ZaloCtx;
let gia: ZaloGia;
let nUid = 0;
let nMsg = 0;
const uidMoi = () => String(700_000_000 + ++nUid);
let nIp = 0;
const ipMoi = () => `10.9.${Math.floor(++nIp / 250)}.${nIp % 250}`;

const lh: Record<string, string> = {};

/** Gửi webhook như Zalo: ký đúng trừ khi `loi` chỉ định. */
async function webhook(
  ev: {
    uid: string;
    text?: string;
    ten?: string;
    msgId?: string;
    event?: string;
    app?: string;
    ts?: number;
  },
  opt: { macSai?: boolean; boHeader?: boolean; ip?: string; suaThan?: boolean } = {},
) {
  const ts = String(ev.ts ?? Date.now());
  const thanObj = {
    app_id: ev.app ?? APP_ID,
    sender: { id: ev.uid },
    recipient: { id: '388613280878808645' },
    event_name: ev.event ?? 'user_send_text',
    message: { text: ev.text ?? 'xin chào', msg_id: ev.msgId ?? `m${++nMsg}` },
    timestamp: ts,
  };
  const than = JSON.stringify(thanObj);
  const mac = tinhMac(APP_ID, than, ts, OA_SECRET);
  const headers: Record<string, string> = { 'content-type': 'application/json' };
  if (!opt.boHeader)
    headers['x-zevent-signature'] = opt.macSai
      ? mac.endsWith('0')
        ? mac.replace(/.$/, '1')
        : mac.replace(/.$/, '0')
      : mac;
  const res = await w.app.inject({
    method: 'POST',
    url: '/v1/integrations/zalo/webhook',
    headers,
    remoteAddress: opt.ip ?? ipMoi(),
    payload: opt.suaThan ? than.replace('xin', 'xim') : than,
  });
  return { status: res.statusCode, body: res.body };
}

const suKienCua = (uid: string) =>
  w.tdb.db.select().from(zaloSuKien).where(eq(zaloSuKien.uid, uid)).orderBy(zaloSuKien.lucGui);

const maCua = async (nguoi: string, lienHeId: string) => {
  const r = await w.call(nguoi, 'GET', `/v1/contacts/${lienHeId}/zalo`);
  expect(r.status).toBe(200);
  return String(r.body.ma);
};

async function noiToken(): Promise<void> {
  const t = await gia.doiMa('code', 'verifier');
  await ctx.tokens.luuSauOAuth(t, '388613280878808645', 'test');
}

beforeAll(async () => {
  w = await createCrmWorld(ZALO_ENV);
  ctx = w.app.get<ZaloCtx>(ZALO_CTX);
  gia = ctx.client as ZaloGia;
  await noiToken();
  const db = w.tdb.db;
  const tao = async (code: string, khach: string) => {
    const [r] = await db
      .insert(lienHe)
      .values({ code, hoTen: `Người ${code}` })
      .returning({ id: lienHe.id });
    await db.insert(khLienHe).values({ code: `K${code}`, khachHangId: khach, lienHeId: r!.id });
    return r!.id;
  };
  lh.A = await tao('LH9001', w.kh.K1!); // NV1 thấy
  lh.C = await tao('LH9003', w.kh.K1!); // NV1 thấy
  lh.B = await tao('LH9002', w.kh.K2!); // NV1 không thấy (khách của NV2)
});
afterAll(async () => {
  await w.close();
});

describe('token đơn luồng', () => {
  it('hai tiến trình (hai pool) làm mới cùng lúc → Zalo chỉ bị gọi một lần', async () => {
    const t = await gia.doiMa('c', 'v');
    // Access sắp hết hạn (< 10 phút) nên cả hai phải làm mới.
    await ctx.tokens.luuSauOAuth({ ...t, hetHanSauGiay: 60 }, null, 'test');
    const truoc = gia.goi.lamMoiToken ?? 0;
    gia.doTreLamMoi = 250;
    const pool2 = createPool(w.tdb.url);
    try {
      const t2 = new ZaloTokenService(createDb(pool2), ctx.khoa, gia);
      const [a, b] = await Promise.all([ctx.tokens.layAccess(), t2.layAccess()]);
      expect(a).toBe(b);
      expect(a).not.toBe(t.access);
      expect((gia.goi.lamMoiToken ?? 0) - truoc).toBe(1);
    } finally {
      gia.doTreLamMoi = 0;
      await pool2.end();
    }
  });

  it('làm mới lỗi thì token cũ còn nguyên (rollback)', async () => {
    const t = await gia.doiMa('c', 'v');
    await ctx.tokens.luuSauOAuth({ ...t, hetHanSauGiay: 60 }, null, 'test');
    gia.datLoi('lamMoiToken', new LoiZalo('tam', 'zalo_mang'));
    await expect(ctx.tokens.layAccess()).rejects.toMatchObject({ ma: 'zalo_mang' });
    const con = await docBiMat(w.tdb.db, ctx.khoa, TEN_ACCESS);
    expect(con?.giaTri).toBe(t.access);
    await noiToken();
  });

  it('lỗi token trong lời gọi → làm mới và thử lại đúng một lần; lỗi thứ hai không lặp', async () => {
    const truoc = gia.goi.lamMoiToken ?? 0;
    let lan = 0;
    const kq = await ctx.tokens.goi((a) => {
      lan++;
      if (lan === 1) return Promise.reject(new LoiZalo('token', 'zalo_token_216'));
      return Promise.resolve(a);
    });
    expect(lan).toBe(2);
    expect((gia.goi.lamMoiToken ?? 0) - truoc).toBe(1);
    expect(kq).toMatch(/^gia-access-/);
    let n = 0;
    await expect(
      ctx.tokens.goi(() => {
        n++;
        return Promise.reject(new LoiZalo('token', 'zalo_token_216'));
      }),
    ).rejects.toMatchObject({ kieu: 'token' });
    expect(n).toBe(2);
  });

  it('jobs:daily bước zalo_token ép làm mới; lỗi chỉ ghi mã ngắn', async () => {
    const truoc = gia.goi.lamMoiToken ?? 0;
    const kq = await chayHangNgay(w.tdb.db, undefined, { zalo: ctx });
    expect(kq.zalo_token_bat).toBe(true);
    expect(kq.zalo_token_da_lam_moi).toBe(true);
    expect((gia.goi.lamMoiToken ?? 0) - truoc).toBe(1);
    gia.datLoi('lamMoiToken', new LoiZalo('tu_choi', 'zalo_oauth'));
    const kq2 = await chayHangNgay(w.tdb.db, undefined, { zalo: ctx });
    expect(kq2.zalo_token_loi).toBe('zalo_oauth');
    expect(kq2.zalo_token_da_lam_moi).toBe(false);
    await noiToken();
  });
});

describe('đổi khóa mã hóa', () => {
  it('mã hóa lại bằng khóa mới, chạy lại không đổi gì; dòng không giải mã được thì dừng', async () => {
    const khoaMoi = randomBytes(32).toString('base64');
    const bo = boKhoaTuEnv({ TICH_HOP_KHOA: khoaMoi, TICH_HOP_KHOA_CU: KHOA });
    const r1 = await doiKhoa(w.tdb.db, bo);
    expect(r1.da_doi).toBeGreaterThanOrEqual(2);
    expect((await docBiMat(w.tdb.db, bo, TEN_ACCESS))?.giaTri).toMatch(/^gia-access-/);
    const r2 = await doiKhoa(w.tdb.db, bo);
    expect(r2.da_doi).toBe(0);
    // Khóa thứ ba không biết khóa nào: dừng, không ghi gì.
    const la = boKhoaTuEnv({ TICH_HOP_KHOA: randomBytes(32).toString('base64') });
    await expect(doiKhoa(w.tdb.db, la)).rejects.toThrow(/không giải mã được/);
    // Trả về khóa gốc cho các test sau.
    await doiKhoa(w.tdb.db, boKhoaTuEnv({ TICH_HOP_KHOA: KHOA, TICH_HOP_KHOA_CU: khoaMoi }));
    expect((await docBiMat(w.tdb.db, ctx.khoa, TEN_ACCESS))?.giaTri).toMatch(/^gia-access-/);
  });
});

describe('OAuth PKCE', () => {
  it('start cần CAIDAT; callback đổi mã một lần, state dùng lại / lạ / hết hạn đều bị từ chối', async () => {
    expect((await w.call('NV1', 'POST', '/v1/integrations/zalo/oauth:start')).status).toBe(403);
    const s = await w.call('AD', 'POST', '/v1/integrations/zalo/oauth:start');
    expect(s.status).toBe(200);
    const u = new URL(s.body.url);
    expect(u.origin + u.pathname).toBe('https://oauth.zaloapp.com/v4/oa/permission');
    expect(u.searchParams.get('app_id')).toBe(APP_ID);
    expect(u.searchParams.get('redirect_uri')).toMatch(
      /\/v1\/integrations\/zalo\/oauth\/callback$/,
    );
    const state = u.searchParams.get('state')!;
    const challenge = u.searchParams.get('code_challenge')!;
    expect(challenge).toMatch(/^[A-Za-z0-9_-]{43}$/);
    const ttl = await ctx.redis!.ttl(`zalo:oauth:${state}`);
    expect(ttl).toBeGreaterThan(1100);
    expect(ttl).toBeLessThanOrEqual(1200);

    const doi0 = gia.goi.doiMa ?? 0;
    const goi = (q: string) =>
      w.app.inject({
        method: 'GET',
        url: `/v1/integrations/zalo/oauth/callback?${q}`,
        remoteAddress: ipMoi(),
      });
    const ok = await goi(`code=abc&oa_id=999&state=${state}`);
    expect(ok.statusCode).toBe(302);
    expect(ok.headers.location).toMatch(/\/cai-dat\/zalo\?ket-qua=thanh-cong$/);
    expect((gia.goi.doiMa ?? 0) - doi0).toBe(1);
    // Dùng lại state
    const lai = await goi(`code=abc&oa_id=999&state=${state}`);
    expect(lai.headers.location).toMatch(/ket-qua=loi$/);
    // State lạ, thiếu code, thiếu state
    for (const q of [
      `code=abc&state=${randomBytes(32).toString('base64url')}`,
      `state=${state}`,
      'code=abc',
      'code=abc&state=%3Cscript%3E',
    ]) {
      expect((await goi(q)).headers.location).toMatch(/ket-qua=loi$/);
    }
    // Hết hạn: khóa Redis biến mất
    const s2 = await w.call('AD', 'POST', '/v1/integrations/zalo/oauth:start');
    const st2 = new URL(s2.body.url).searchParams.get('state')!;
    await ctx.redis!.del(`zalo:oauth:${st2}`);
    expect((await goi(`code=abc&state=${st2}`)).headers.location).toMatch(/ket-qua=loi$/);
    expect((gia.goi.doiMa ?? 0) - doi0).toBe(1); // mọi lần từ chối đều không chạm Zalo
    // Chuyển hướng cố định, không theo tham số của người gọi
    const x = await goi('code=abc&state=x&redirect=https://evil.example');
    expect(x.headers.location).not.toContain('evil');
    const au = await w.tdb.db.select().from(auditLog).where(eq(auditLog.action, 'zalo.ket_noi'));
    expect(au.length).toBe(1);
    await noiToken();
  });
});

describe('webhook', () => {
  it('ký đúng → 200 và đúng một dòng; gửi lại cùng msg_id vẫn một dòng', async () => {
    const uid = uidMoi();
    const msgId = 'dup-1';
    expect((await webhook({ uid, msgId, text: 'một' })).status).toBe(200);
    expect((await webhook({ uid, msgId, text: 'một' })).status).toBe(200);
    expect((await webhook({ uid, msgId, text: 'một' })).status).toBe(200);
    const r = await suKienCua(uid);
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({
      maNgoai: 'z:dup-1',
      nguon: 'webhook',
      trangThai: 'cho_xu_ly',
      noiDung: 'một',
    });
  });

  it('sai chữ ký, thiếu header, thân bị sửa, app_id lạ, quá hạn → 401 cùng một thân, không ghi dòng', async () => {
    const uid = uidMoi();
    const kq = [
      await webhook({ uid }, { macSai: true }),
      await webhook({ uid }, { boHeader: true }),
      await webhook({ uid }, { suaThan: true }),
      await webhook({ uid, app: '1' }),
      await webhook({ uid, ts: Date.now() - 601_000 }),
      await webhook({ uid, ts: Date.now() + 601_000 }),
    ];
    for (const r of kq) expect(r.status).toBe(401);
    expect(new Set(kq.map((r) => r.body)).size).toBe(1);
    expect(await suKienCua(uid)).toHaveLength(0);
    // Sát biên 10 phút thì còn nhận
    expect((await webhook({ uid, ts: Date.now() - 590_000 })).status).toBe(200);
  });

  it('sự kiện không phải tin khách → 200 nhưng không ghi', async () => {
    const uid = uidMoi();
    expect((await webhook({ uid, event: 'follow' })).status).toBe(200);
    expect(await suKienCua(uid)).toHaveLength(0);
  });

  it('thân không phải JSON, thân quá 64 KB', async () => {
    const r = await w.app.inject({
      method: 'POST',
      url: '/v1/integrations/zalo/webhook',
      headers: { 'content-type': 'application/json', 'x-zevent-signature': 'x' },
      remoteAddress: ipMoi(),
      payload: '{hỏng',
    });
    expect([400, 401]).toContain(r.statusCode);
    const to = await w.app.inject({
      method: 'POST',
      url: '/v1/integrations/zalo/webhook',
      headers: { 'content-type': 'application/json' },
      remoteAddress: ipMoi(),
      payload: JSON.stringify({ x: 'a'.repeat(70_000) }),
    });
    expect(to.statusCode).toBe(413);
  });

  it('đoán chữ ký: quá 30 request sai từ một IP bị 429; request đúng từ IP khác không bị đếm', async () => {
    const ip = ipMoi();
    const uid = uidMoi();
    for (let i = 0; i < 30; i++)
      expect((await webhook({ uid }, { macSai: true, ip })).status).toBe(401);
    expect((await webhook({ uid }, { macSai: true, ip })).status).toBe(429);
    expect((await webhook({ uid }, { ip })).status).toBe(429);
    // Lưu lượng hợp lệ của Zalo không bao giờ bị đếm
    const ip2 = ipMoi();
    for (let i = 0; i < 40; i++)
      expect((await webhook({ uid: uidMoi() }, { ip: ip2 })).status).toBe(200);
  });
});

describe('mã liên kết và xử lý sự kiện', () => {
  it('mã đúng → liên kết, tin xác nhận vào hàng đợi rồi được gửi qua Zalo giả; không nêu tên ai', async () => {
    const uid = uidMoi();
    const ma = await maCua('NV1', lh.A!);
    expect(ma).toMatch(/^DNL-LH-\d{6}$/);
    await webhook({ uid, text: `Mã của tôi: ${ma.toLowerCase()}` });
    const kq = await xuLyChoXuLy(ctx);
    expect(kq['da_xu_ly:lien_ket']).toBe(1);
    const [a] = await w.tdb.db.select().from(lienHe).where(eq(lienHe.id, lh.A!));
    expect(a).toMatchObject({ zaloUid: uid });
    expect(a!.zaloTuongTacCuoi).not.toBeNull();
    const tin = await w.tdb.db.select().from(tinDi).where(eq(tinDi.den, uid));
    expect(tin).toHaveLength(1);
    expect(tin[0]).toMatchObject({
      kenh: 'zalo_tu_van',
      loai: 'xac_nhan_lien_ket',
      trangThai: 'cho',
      lienHeId: lh.A,
    });
    gia.daGui.length = 0;
    const g = await guiTinZaloCho(ctx);
    expect(g.da_gui).toBe(1);
    expect(gia.daGui).toHaveLength(1);
    expect(gia.daGui[0]!.uid).toBe(uid);
    expect(gia.daGui[0]!.text).not.toMatch(/Người|Khách thử/);
    const [da] = await w.tdb.db.select().from(tinDi).where(eq(tinDi.den, uid));
    expect(da).toMatchObject({ trangThai: 'da_gui', ketQuaMa: 'gia' });
    // Chạy lại không gửi đôi
    expect((await guiTinZaloCho(ctx)).da_gui).toBe(0);
    expect(gia.daGui).toHaveLength(1);
  });

  it('tin của uid đã liên kết → trao đổi của khách + thông báo cho người phụ trách + mở lại cửa sổ', async () => {
    const [a] = await w.tdb.db.select().from(lienHe).where(eq(lienHe.id, lh.A!));
    const uid = a!.zaloUid!;
    await webhook({ uid, text: 'Cho hỏi báo cáo thuế' });
    await xuLyChoXuLy(ctx);
    const td = await w.tdb.db.select().from(traoDoi).where(eq(traoDoi.khachHangId, w.kh.K1!));
    expect(td.map((t) => t.noiDung)).toContain('Cho hỏi báo cáo thuế');
    expect(td[0]).toMatchObject({ benGui: 'khach', kenh: 'zalo' });
    const tb = await w.tdb.db.select().from(thongBao).where(eq(thongBao.userId, w.id.NV1!));
    expect(tb.some((t) => t.loai === 'td' && t.tieuDe.startsWith('Khách nhắn Zalo'))).toBe(true);
    const r = await w.call('NV1', 'GET', `/v1/customers/${w.kh.K1}/conversations`);
    expect(r.status).toBe(200);
    expect(r.body.rows.length).toBeGreaterThan(0);
    // Khách của NV2: ngoài phạm vi của NV1 → 404
    expect((await w.call('NV1', 'GET', `/v1/customers/${w.kh.K2}/conversations`)).status).toBe(404);
    expect((await w.call('KHA', 'GET', `/v1/customers/${w.kh.K1}/conversations`)).status).toBe(403);
  });

  it('cùng uid nhắn mã của người khác: gỡ khỏi người cũ, gán người mới (Z62)', async () => {
    const [a] = await w.tdb.db.select().from(lienHe).where(eq(lienHe.id, lh.A!));
    const uid = a!.zaloUid!;
    const maC = await maCua('NV1', lh.C!);
    await webhook({ uid, text: maC });
    await xuLyChoXuLy(ctx);
    const [a2] = await w.tdb.db.select().from(lienHe).where(eq(lienHe.id, lh.A!));
    const [c2] = await w.tdb.db.select().from(lienHe).where(eq(lienHe.id, lh.C!));
    expect(a2!.zaloUid).toBeNull();
    expect(c2!.zaloUid).toBe(uid);
  });

  it('người liên hệ đã có Zalo thì uid khác nhắn mã không ghi đè (S43, đổi Z62)', async () => {
    const [truoc] = await w.tdb.db.select().from(lienHe).where(eq(lienHe.id, lh.C!));
    const uid = uidMoi();
    const dem = async () => (await w.tdb.db.select().from(thongBao)).length;
    const soThongBao = await dem();
    await webhook({ uid, text: await maCua('NV1', lh.C!) });
    await xuLyChoXuLy(ctx);
    const [sau] = await w.tdb.db.select().from(lienHe).where(eq(lienHe.id, lh.C!));
    expect(sau!.zaloUid).toBe(truoc!.zaloUid);
    const [ev] = await suKienCua(uid);
    expect(ev).toMatchObject({ trangThai: 'chua_lien_ket', ketQuaMa: 'da_lien_ket_khac' });
    expect(await dem()).toBeGreaterThan(soThongBao);
    const tin = await w.tdb.db.select().from(tinDi).where(eq(tinDi.den, uid));
    expect(tin).toHaveLength(0);
  });

  it('đổi mã làm mã cũ hết dùng; gỡ liên kết', async () => {
    const cu = await maCua('NV1', lh.A!);
    const r = await w.call('NV1', 'POST', `/v1/contacts/${lh.A}/zalo:reset-code`);
    expect(r.status).toBe(200);
    expect(r.body.ma).not.toBe(cu);
    const uid = uidMoi();
    await webhook({ uid, text: cu });
    await xuLyChoXuLy(ctx);
    const [a] = await w.tdb.db.select().from(lienHe).where(eq(lienHe.id, lh.A!));
    expect(a!.zaloUid).toBeNull();
    // gỡ liên kết của C
    const g = await w.call('NV1', 'POST', `/v1/contacts/${lh.C}/zalo:unlink`);
    expect(g.status).toBe(200);
    expect(g.body.da_lien_ket).toBe(false);
    // ngoài phạm vi → 404
    for (const url of [
      `/v1/contacts/${lh.B}/zalo`,
      `/v1/contacts/${lh.B}/zalo:reset-code`,
      `/v1/contacts/${lh.B}/zalo:unlink`,
    ]) {
      const m = url.endsWith('zalo') ? 'GET' : 'POST';
      expect((await w.call('NV1', m, url)).status).toBe(404);
    }
  });

  it('mã sai không liên kết, thành tin chưa liên kết; dò quá 5 lần thì mã đúng cũng bị bỏ qua (Q17)', async () => {
    const uid = uidMoi();
    for (let i = 0; i < 5; i++) await webhook({ uid, text: `DNL-LH-${String(111111 + i)}` });
    await xuLyChoXuLy(ctx);
    const sk = await suKienCua(uid);
    expect(sk.map((s) => s.trangThai)).toEqual(Array(5).fill('chua_lien_ket'));
    expect(sk.every((s) => s.ketQuaMa === 'ma_sai')).toBe(true);
    const ma = await maCua('NV1', lh.A!);
    await webhook({ uid, text: ma });
    await xuLyChoXuLy(ctx);
    const [a] = await w.tdb.db.select().from(lienHe).where(eq(lienHe.id, lh.A!));
    expect(a!.zaloUid).toBeNull();
    const cuoi = (await suKienCua(uid)).at(-1)!;
    expect(cuoi).toMatchObject({ trangThai: 'bo_qua', ketQuaMa: 'bi_chan_do_ma' });
    // Một uid khác vẫn dùng được mã đúng
    const uid2 = uidMoi();
    await webhook({ uid: uid2, text: ma });
    await xuLyChoXuLy(ctx);
    expect((await w.tdb.db.select().from(lienHe).where(eq(lienHe.id, lh.A!)))[0]!.zaloUid).toBe(
      uid2,
    );
  });

  it('Redis lỗi → không liên kết (fail-closed), tin vẫn được ghi nhận', async () => {
    const ma = await maCua('NV1', lh.C!);
    const uid = uidMoi();
    await webhook({ uid, text: ma });
    const that = ctx.redis;
    ctx.redis = {
      get: () => Promise.reject(new Error('redis chet')),
      incr: () => Promise.reject(new Error('redis chet')),
      expire: () => Promise.reject(new Error('redis chet')),
    } as never;
    try {
      await xuLyChoXuLy(ctx);
    } finally {
      ctx.redis = that;
    }
    const [c] = await w.tdb.db.select().from(lienHe).where(eq(lienHe.id, lh.C!));
    expect(c!.zaloUid).toBeNull();
    const [ev] = await suKienCua(uid);
    expect(ev).toMatchObject({ trangThai: 'chua_lien_ket', ketQuaMa: 'redis_loi' });
  });

  it('mã của người liên hệ đã xóa hoặc không gắn khách không dùng được', async () => {
    const [r] = await w.tdb.db
      .insert(lienHe)
      .values({ code: 'LH9777', hoTen: 'Mồ côi' })
      .returning({ id: lienHe.id });
    const km = (await docBiMat(w.tdb.db, ctx.khoa, 'zalo.khoa_ma'))!.giaTri;
    const uid = uidMoi();
    await webhook({ uid, text: `DNL-LH-${tinhMaLienHe(km, 'LH9777', null)}` });
    await xuLyChoXuLy(ctx);
    expect(
      (await w.tdb.db.select().from(lienHe).where(eq(lienHe.id, r!.id)))[0]!.zaloUid,
    ).toBeNull();
  });
});

describe('hộp chưa liên kết và gán tay', () => {
  it('thấy theo người nhắn, gán ngoài phạm vi 404, đã gắn người khác cần xác nhận, chuyển tin vào trao đổi', async () => {
    const uid = uidMoi();
    await webhook({ uid, text: 'Tôi cần tư vấn thành lập công ty', msgId: 'hop-1' });
    await webhook({ uid, text: 'Có ai không?', msgId: 'hop-2' });
    await xuLyChoXuLy(ctx);
    const hop = await w.call('NV1', 'GET', '/v1/zalo/unlinked');
    expect(hop.status).toBe(200);
    const dong = hop.body.rows.find((r: { uid: string }) => r.uid === uid);
    expect(dong).toMatchObject({ so_tin: 2, tin_cuoi: 'Có ai không?' });
    expect((await w.call('KHA', 'GET', '/v1/zalo/unlinked')).status).toBe(403);
    expect((await w.call(null, 'GET', '/v1/zalo/unlinked')).status).toBe(401);

    // Ngoài phạm vi: người liên hệ của khách NV2 → 404, không đổi gì
    const ngoai = await w.call('NV1', 'POST', `/v1/zalo/unlinked/${uid}:assign`, {
      body: { lien_he_id: lh.B },
    });
    expect(ngoai.status, JSON.stringify(ngoai.body)).toBe(404);
    expect(
      (await w.tdb.db.select().from(lienHe).where(eq(lienHe.id, lh.B!)))[0]!.zaloUid,
    ).toBeNull();
    // uid chưa từng nhắn → 404 (không gán uid tùy ý)
    expect(
      (
        await w.call('NV1', 'POST', `/v1/zalo/unlinked/123456789:assign`, {
          body: { lien_he_id: lh.A },
        })
      ).status,
    ).toBe(404);
    expect(
      (await w.call('NV1', 'POST', `/v1/zalo/unlinked/abc:assign`, { body: { lien_he_id: lh.A } }))
        .status,
    ).toBe(400);

    const ok = await w.call('NV1', 'POST', `/v1/zalo/unlinked/${uid}:assign`, {
      body: { lien_he_id: lh.A },
    });
    expect(ok.status).toBe(200);
    expect(ok.body).toMatchObject({ so_tin_chuyen: 2, so_khach: 1 });
    const td = await w.tdb.db.select().from(traoDoi).where(eq(traoDoi.khachHangId, w.kh.K1!));
    expect(td.map((t) => t.noiDung)).toEqual(
      expect.arrayContaining(['Có ai không?', 'Tôi cần tư vấn thành lập công ty']),
    );
    expect(
      (await w.call('NV1', 'GET', '/v1/zalo/unlinked')).body.rows.some(
        (r: { uid: string }) => r.uid === uid,
      ),
    ).toBe(false);

    // uid đã gắn A; gắn thêm cho C cần xác nhận
    const c1 = await w.call('NV1', 'POST', `/v1/zalo/unlinked/${uid}:assign`, {
      body: { lien_he_id: lh.C },
    });
    expect(c1.status).toBe(409);
    expect(c1.body.code ?? c1.body.type).toMatch(/uid_da_lien_ket/);
    const c2 = await w.call('NV1', 'POST', `/v1/zalo/unlinked/${uid}:assign`, {
      body: { lien_he_id: lh.C, xac_nhan: true },
    });
    expect(c2.status).toBe(200);
  });
});

describe('người liên hệ dùng chung với khách ngoài phạm vi (S67)', () => {
  /** Người liên hệ của K1 (NV1) và thêm một khách của NV2, nối theo một trong hai đường. */
  const chung = async (code: string, duong: 'kh_lien_he' | 'khach_hang') => {
    const db = w.tdb.db;
    const [r] = await db
      .insert(lienHe)
      .values({ code, hoTen: `Người ${code}` })
      .returning({ id: lienHe.id });
    await db
      .insert(khLienHe)
      .values({ code: `K1-${code}`, khachHangId: w.kh.K1!, lienHeId: r!.id });
    const khac = await createKhachHang(db, { code: `KH-${code}`, nvPhuTrach: w.id.NV2 });
    if (duong === 'kh_lien_he') {
      await db.insert(khLienHe).values({ code: `K2-${code}`, khachHangId: khac, lienHeId: r!.id });
    } else {
      await db.update(khachHang).set({ lienHeId: r!.id }).where(eq(khachHang.id, khac));
    }
    return { id: r!.id, khac };
  };
  const docLienHe = async (id: string) =>
    (await w.tdb.db.select().from(lienHe).where(eq(lienHe.id, id)))[0]!;
  const nhanVaoHop = async (noiDung: string) => {
    const uid = uidMoi();
    await webhook({ uid, text: noiDung });
    await xuLyChoXuLy(ctx);
    return uid;
  };

  it.each(['kh_lien_he', 'khach_hang'] as const)(
    'nối qua %s: nhân viên không gán, không xem hay đổi mã, không gỡ được (409)',
    async (duong) => {
      const code = duong === 'kh_lien_he' ? 'LH9601' : 'LH9602';
      const dich = await chung(code, duong);
      const uid = await nhanVaoHop(`tin chờ ${code}`);
      const cu = uidMoi();
      await w.tdb.db.update(lienHe).set({ zaloUid: cu }).where(eq(lienHe.id, dich.id));
      const truoc = await docLienHe(dich.id);

      const goi = [
        w.call('NV1', 'GET', `/v1/contacts/${dich.id}/zalo`),
        w.call('NV1', 'POST', `/v1/contacts/${dich.id}/zalo:reset-code`),
        w.call('NV1', 'POST', `/v1/contacts/${dich.id}/zalo:unlink`),
        w.call('NV1', 'POST', `/v1/zalo/unlinked/${uid}:assign`, { body: { lien_he_id: dich.id } }),
        w.call('NV1', 'POST', `/v1/zalo/unlinked/${uid}:assign`, {
          body: { lien_he_id: dich.id, xac_nhan: true },
        }),
      ];
      for (const r of await Promise.all(goi)) {
        expect([r.status, r.body.code], JSON.stringify(r.body)).toEqual([
          409,
          'lien_he_ngoai_pham_vi',
        ]);
        // Không lộ khách ngoài phạm vi, không trả mã liên kết.
        expect(JSON.stringify(r.body)).not.toMatch(new RegExp(`KH-${code}|Khách thử|${dich.khac}`));
        expect(r.body.ma).toBeUndefined();
      }
      const sau = await docLienHe(dich.id);
      expect([sau.zaloUid, sau.zaloMaMoi]).toEqual([cu, truoc.zaloMaMoi]);
      expect((await suKienCua(uid))[0]).toMatchObject({
        trangThai: 'chua_lien_ket',
        lienHeId: null,
      });
    },
  );

  it('người thấy mọi khách của người liên hệ thì gán được, tin vào trao đổi của cả hai', async () => {
    const dich = await chung('LH9603', 'kh_lien_he');
    const uid = await nhanVaoHop('tin của người đại diện hai công ty');
    const r = await w.call('TN1', 'POST', `/v1/zalo/unlinked/${uid}:assign`, {
      body: { lien_he_id: dich.id },
    });
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    expect(r.body).toMatchObject({ so_tin_chuyen: 1, so_khach: 2 });
    const td = await w.tdb.db.select().from(traoDoi).where(eq(traoDoi.khachHangId, dich.khac));
    expect(td.map((t) => t.noiDung)).toEqual(['tin của người đại diện hai công ty']);
    expect((await w.call('TN1', 'GET', `/v1/contacts/${dich.id}/zalo`)).status).toBe(200);
  });

  it('dòng liên hệ hoặc khách ngoài phạm vi đã xóa thì không còn chặn', async () => {
    const quaDong = await chung('LH9604', 'kh_lien_he');
    await w.tdb.db
      .update(khLienHe)
      .set({ deletedAt: new Date() })
      .where(eq(khLienHe.code, 'K2-LH9604'));
    const quaKhach = await chung('LH9605', 'khach_hang');
    await w.tdb.db
      .update(khachHang)
      .set({ deletedAt: new Date() })
      .where(eq(khachHang.id, quaKhach.khac));
    for (const id of [quaDong.id, quaKhach.id]) {
      const uid = await nhanVaoHop('xin gán');
      const r = await w.call('NV1', 'POST', `/v1/zalo/unlinked/${uid}:assign`, {
        body: { lien_he_id: id },
      });
      expect(r.status, JSON.stringify(r.body)).toBe(200);
      expect(r.body.so_khach).toBe(1);
    }
  });
});

describe('đối soát', () => {
  it('thêm tin thiếu, chạy lại và chạy song song không tạo trùng; không trùng với tin webhook cùng nội dung', async () => {
    const uid = uidMoi();
    const uid2 = uidMoi();
    const now = Date.now();
    // Tin đã tới bằng webhook (id khác với id của listrecentchat)
    await webhook({ uid: uid2, text: 'trùng với webhook', msgId: 'wh-x', ts: now });
    gia.tinGanDay = [
      {
        messageId: 'r3',
        src: 0,
        fromId: '388613280878808645',
        fromTen: 'OA',
        time: now,
        type: 'text',
        message: 'OA trả lời',
        url: null,
      },
      {
        messageId: 'r2',
        src: 1,
        fromId: uid2,
        fromTen: 'Khách 2',
        time: now + 30_000,
        type: 'text',
        message: 'trùng với webhook',
        url: null,
      },
      {
        messageId: 'r1',
        src: 1,
        fromId: uid,
        fromTen: 'Khách 1',
        time: now - 60_000,
        type: 'photo',
        message: '',
        url: 'https://f.example/a.jpg',
      },
    ];
    const [a, b] = await Promise.all([doiSoat(ctx), doiSoat(ctx)]);
    expect(a.moi + b.moi).toBe(1);
    const lai = await doiSoat(ctx);
    expect(lai.moi).toBe(0);
    const s1 = await suKienCua(uid);
    expect(s1).toHaveLength(1);
    expect(s1[0]).toMatchObject({
      nguon: 'doi_soat',
      noiDung: '[Ảnh gửi qua Zalo] https://f.example/a.jpg',
    });
    expect(await suKienCua(uid2)).toHaveLength(1);
    // Tin của OA không thành sự kiện
    expect(
      await w.tdb.db.select().from(zaloSuKien).where(eq(zaloSuKien.maNgoai, 'z:r3')),
    ).toHaveLength(0);
    gia.tinGanDay = [];
  });
});

describe('đối soát không giữ transaction khi gọi Zalo', () => {
  it('webhook đến giữa hai trang vẫn được ghi ngay', async () => {
    const uid = uidMoi();
    const uidWh = uidMoi();
    const goc = gia.danhSachChatGanDay.bind(gia);
    const now = Date.now();
    let trangWebhook: number | null = null;
    gia.danhSachChatGanDay = async (_a, offset) => {
      if (offset > 0) {
        // Nếu trang đầu còn nằm trong transaction mở, lời gọi này chờ khóa bộ đếm và test hết giờ.
        trangWebhook = (await webhook({ uid: uidWh })).status;
        return [];
      }
      return Array.from({ length: 10 }, (_, i) => ({
        messageId: `trang-${i}`,
        src: 1,
        fromId: uid,
        fromTen: null,
        time: now - i * 1000,
        type: 'text',
        message: `tin ${i}`,
        url: null,
      }));
    };
    try {
      expect(await doiSoat(ctx)).toEqual({ moi: 10 });
      expect(trangWebhook).toBe(200);
      expect(await suKienCua(uidWh)).toHaveLength(1);
    } finally {
      gia.danhSachChatGanDay = goc;
    }
  }, 20_000);
});

describe('trao đổi và thông báo', () => {
  it('phân trang theo thời điểm, không theo mã; con trỏ sai → 400', async () => {
    const db = w.tdb.db;
    const chen = (code: string, luc: string) =>
      db.insert(traoDoi).values({
        code,
        khachHangId: w.kh.K1!,
        benGui: 'khach',
        kenh: 'zalo',
        noiDung: code,
        luc: new Date(luc),
      });
    // Mã lớn hơn nhưng thời điểm cũ hơn (tin chuyển từ hệ cũ hoặc gán tay muộn).
    await chen('TDO-PT-1', '2030-01-02T00:00:00Z');
    await chen('TDO-PT-2', '2030-01-01T00:00:00Z');
    const url = `/v1/customers/${w.kh.K1}/conversations?limit=1`;
    const t1 = await w.call('NV1', 'GET', url);
    expect(t1.body.rows.map((r: { code: string }) => r.code)).toEqual(['TDO-PT-1']);
    const t2 = await w.call('NV1', 'GET', `${url}&cursor=${t1.body.next_cursor}`);
    expect(t2.body.rows.map((r: { code: string }) => r.code)).toEqual(['TDO-PT-2']);
    expect((await w.call('NV1', 'GET', `${url}&cursor=sai`)).status).toBe(400);
  });

  it('thông báo tin khách không chép nội dung tin (Q20)', async () => {
    const tb = await w.tdb.db.select().from(thongBao).where(eq(thongBao.loai, 'td'));
    expect(tb.length).toBeGreaterThan(0);
    for (const t of tb) expect(t.noiDung).toBeNull();
  });
});

describe('gửi khi không lấy được token', () => {
  it('tin ở lại hàng đợi, không đóng cửa sổ; kết nối lại thì gửi', async () => {
    const db = w.tdb.db;
    const uid = uidMoi();
    await db
      .update(lienHe)
      .set({ zaloUid: uid, zaloTuongTacCuoi: new Date() })
      .where(eq(lienHe.id, lh.C!));
    // `gui_sau` lấy giờ Postgres (container) nên có thể nhanh hơn giờ máy chạy test: gửi ở mốc lùi về sau.
    const sau = (phut: number) => () => new Date(Date.now() + phut * 60_000);
    // Gửi hết tin chờ của các test trước, để tin dưới đây là tin đầu hàng đợi.
    await guiTinZaloCho(ctx, sau(1));
    await xepTinZalo(db, {
      loai: 'xac_nhan_lien_ket',
      den: uid,
      noiDung: { text: 'thử' },
      khoaTrung: 'thu-token',
      lienHeId: lh.C!,
      hetHanLuc: new Date(Date.now() + 86_400_000),
    });
    const t = await gia.doiMa('c', 'v');
    await ctx.tokens.luuSauOAuth({ ...t, hetHanSauGiay: 60 }, null, 'test');
    gia.datLoi('lamMoiToken', new LoiZalo('tu_choi', 'zalo_oauth'));
    const truoc = gia.goi.guiTuVan ?? 0;
    expect(await guiTinZaloCho(ctx, sau(1))).toMatchObject({ da_gui: 0, loi: 0, khong_ro: 0 });
    expect(gia.goi.guiTuVan ?? 0).toBe(truoc);
    const [tin] = await db.select().from(tinDi).where(eq(tinDi.den, uid));
    expect(tin).toMatchObject({ trangThai: 'cho', soLan: 0, ketQuaMa: 'zalo_oauth' });
    const [c] = await db.select().from(lienHe).where(eq(lienHe.id, lh.C!));
    expect(c!.zaloTuongTacCuoi).not.toBeNull();
    await noiToken();
    expect((await guiTinZaloCho(ctx, sau(7))).da_gui).toBe(1);
  });
});

describe('bí mật và giữ nội dung', () => {
  it('không API nào trả token hay secret; DB và nhật ký không có bản rõ', async () => {
    const access = (await docBiMat(w.tdb.db, ctx.khoa, TEN_ACCESS))!.giaTri;
    const refresh = (await docBiMat(w.tdb.db, ctx.khoa, 'zalo.refresh'))!.giaTri;
    const km = (await docBiMat(w.tdb.db, ctx.khoa, 'zalo.khoa_ma'))!.giaTri;
    const toanBo: string[] = [];
    for (const [who, url] of [
      ['AD', '/v1/integrations/zalo'],
      ['AD', '/v1/integrations/zalo:test'],
      ['AD', '/v1/integrations/zalo/oauth:start'],
      ['NV1', `/v1/contacts/${lh.A}/zalo`],
      ['NV1', '/v1/zalo/unlinked'],
      ['NV1', `/v1/customers/${w.kh.K1}/conversations`],
      ['AD', '/v1/outbox'],
    ] as const) {
      const r = await w.call(
        who,
        url.endsWith(':test') || url.endsWith(':start') ? 'POST' : 'GET',
        url,
      );
      expect(r.status, url).toBe(200);
      toanBo.push(JSON.stringify(r.body));
    }
    const au = await w.tdb.db.select().from(auditLog);
    toanBo.push(JSON.stringify(au));
    const bi = await w.tdb.db.select().from(biMatTichHop);
    const mau = [access, refresh, km, OA_SECRET, KHOA];
    for (const s of toanBo) for (const m of mau) expect(s.includes(m)).toBe(false);
    for (const r of bi) for (const m of mau) expect(r.giaTri.includes(Buffer.from(m))).toBe(false);
    const tt = (await w.call('AD', 'GET', '/v1/integrations/zalo')).body;
    expect(Object.keys(tt).sort()).toEqual([
      'access_het_han',
      'cau_hinh',
      'che_do',
      'da_ket_noi',
      'oa_id',
      'refresh_het_han',
      'webhook_url',
    ]);
    expect(tt.da_ket_noi).toBe(true);
    expect((await w.call('NV1', 'GET', '/v1/integrations/zalo')).status).toBe(403);
    expect((await w.call('AD', 'POST', '/v1/integrations/zalo:test')).body).toMatchObject({
      ok: true,
      ten_oa: 'OA giả',
    });
  });

  it('nội dung tin Zalo xóa sau 90 ngày, siêu dữ liệu còn', async () => {
    const uid = uidMoi();
    const cu = new Date(Date.now() - 100 * 86_400_000);
    await w.tdb.db.insert(zaloSuKien).values({
      code: 'ZSX1',
      maNgoai: 'z:cu-1',
      nguon: 'webhook',
      uid,
      loai: 'user_send_text',
      noiDung: 'cũ',
      lucGui: cu,
    });
    expect(await xoaNoiDungZalo(w.tdb.db)).toBeGreaterThanOrEqual(1);
    const [r] = await suKienCua(uid);
    expect(r).toMatchObject({ noiDung: null, uid });
    expect(r!.xoaNoiDungLuc).not.toBeNull();
  });
});

describe('Zalo tắt', () => {
  it('ZALO_CHE_DO=tat: webhook và callback từ chối, trạng thái báo tat, không có ngữ cảnh', async () => {
    const t = await createCrmWorld();
    try {
      expect(t.app.get(ZALO_CTX)).toBeNull();
      const wh = await t.app.inject({
        method: 'POST',
        url: '/v1/integrations/zalo/webhook',
        payload: { a: 1 },
      });
      expect(wh.statusCode).toBe(503);
      const cb = await t.app.inject({
        method: 'GET',
        url: '/v1/integrations/zalo/oauth/callback?code=a&state=b',
      });
      expect(cb.statusCode).toBe(503);
      expect((await t.call('AD', 'GET', '/v1/integrations/zalo')).body).toMatchObject({
        che_do: 'tat',
        da_ket_noi: false,
      });
      expect((await t.call('AD', 'POST', '/v1/integrations/zalo/oauth:start')).status).toBe(503);

      expect(await t.tdb.db.select({ n: sql`1` }).from(zaloSuKien)).toHaveLength(0);
    } finally {
      await t.close();
    }
  });
});

// Dùng để kiểm sha256 nhanh trong thông báo lỗi khi debug.
void createHash;
