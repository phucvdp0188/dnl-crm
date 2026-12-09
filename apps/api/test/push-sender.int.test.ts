/** Gửi push Expo (S6i) với Expo giả: không có cuộc gọi mạng nào. */
import { eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { guiThongBao } from '../src/common/thong-bao.js';
import { loadEnv } from '../src/config/env.js';
import { chayHangNgay } from '../src/jobs/daily.js';
import { pushToken, thongBao } from '../src/db/schema/index.js';
import type { FetchFn } from '../src/notifications/expo-client.js';
import { guiPushCho } from '../src/notifications/push-sender.service.js';
import { createCrmWorld, type CrmWorld } from './support/crm.js';

let w: CrmWorld;
beforeAll(async () => {
  w = await createCrmWorld();
});
afterAll(() => w?.close());

const base = {
  DATABASE_URL: 'postgres://u:p@localhost:5433/db',
  REDIS_URL: 'redis://localhost:6379',
  JWT_ACCESS_SECRET: 'x'.repeat(32),
};
const bat = (extra: Record<string, string> = {}) =>
  loadEnv({ ...base, PUSH_EXPO_ENABLED: 'true', PUSH_YEN_LANG: '', ...extra });
const BAN_NGAY = new Date('2026-12-09T05:00:00Z'); // 12:00 giờ Việt Nam
const UUID = '0b3f6a52-1c2d-4e5f-8a9b-1234567890ab';
const tk = (n: string) => `ExponentPushToken[s6i_${n}]`;

interface Goi {
  to: string;
  title: string;
  data: Record<string, unknown>;
}
function expoGia(tra: (tin: Goi[], lan: number) => Response) {
  const goi: Goi[][] = [];
  const f: FetchFn = async (_u, init) => {
    const tin = JSON.parse(init.body as string) as Goi[];
    goi.push(tin);
    return tra(tin, goi.length);
  };
  return { f, goi };
}
const ok = (tin: Goi[]) =>
  new Response(JSON.stringify({ data: tin.map(() => ({ status: 'ok', id: 'x' })) }), {
    status: 200,
  });

const ds = () => w.tdb.db.select().from(thongBao).where(eq(thongBao.userId, w.id.NV1!));
const dsToken = (user: string) =>
  w.tdb.db.select().from(pushToken).where(eq(pushToken.userId, w.id[user]!));

beforeEach(async () => {
  await w.tdb.db.delete(thongBao).where(eq(thongBao.userId, w.id.NV1!));
  await w.tdb.db.delete(pushToken).where(eq(pushToken.userId, w.id.NV1!));
});

async function tao(loai: 'cv' | 'bg' | 'ch', extra: object = {}) {
  await guiThongBao(w.tdb.db, {
    den: [w.id.NV1],
    nguoiGui: w.id.QL!,
    loai,
    tieuDe: 'Công việc CV1: Hồ sơ khách Nguyễn Văn A, SĐT 0901234567',
    noiDung: 'Tiền 12.000.000 MST 0312345678',
    link: `tasks/${UUID}`,
    ...extra,
  });
}
const dangKy = (n: string) =>
  w.tdb.db.insert(pushToken).values({ userId: w.id.NV1!, token: tk(n), platform: 'android' });

describe('gửi push', () => {
  it('tắt (mặc định): không gọi Expo, thông báo vẫn còn chờ', async () => {
    await dangKy('a');
    await tao('cv');
    const e = expoGia(ok);
    const kq = await guiPushCho(w.tdb.db, loadEnv(base), e.f, BAN_NGAY);
    expect(kq.da_gui).toBe(0);
    expect(e.goi).toHaveLength(0);
    expect((await ds())[0]!.pushTrangThai).toBe('cho');
  });

  it('gửi: tiêu đề cố định, data chỉ loại và link, không dữ liệu khách', async () => {
    await dangKy('a');
    await dangKy('b');
    await tao('cv');
    const e = expoGia(ok);
    const kq = await guiPushCho(w.tdb.db, bat(), e.f, BAN_NGAY);
    expect(kq).toMatchObject({ da_gui: 1, loi: 0 });
    expect(e.goi).toHaveLength(1);
    expect(e.goi[0]!.map((t) => t.to).sort()).toEqual([tk('a'), tk('b')]);
    const tin = e.goi[0]![0]!;
    expect(tin.title).toBe('Bạn có công việc mới');
    expect(tin.data).toEqual({ loai: 'cv', link: `tasks/${UUID}` });
    const tho = JSON.stringify(e.goi);
    for (const dl of ['Nguyễn', '0901234567', '0312345678', '12.000.000', 'CV1']) {
      expect(tho).not.toContain(dl);
    }
    const [r] = await ds();
    expect(r).toMatchObject({ pushTrangThai: 'da_gui', pushSoLan: 1 });
    // Chạy lại không gửi lần hai.
    const lai = expoGia(ok);
    await guiPushCho(w.tdb.db, bat(), lai.f, BAN_NGAY);
    expect(lai.goi).toHaveLength(0);
  });

  it('chỉ nhóm được bật; người không có token thì bỏ qua', async () => {
    await tao('bg', { khoaTrung: 'k1' });
    await tao('cv', { khoaTrung: 'k2' });
    const e = expoGia(ok);
    const kq = await guiPushCho(w.tdb.db, bat(), e.f, BAN_NGAY);
    expect(kq).toMatchObject({ da_gui: 0, bo_qua: 1 });
    const theo = Object.fromEntries((await ds()).map((r) => [r.loai, r.pushTrangThai]));
    expect(theo).toEqual({ bg: 'cho', cv: 'bo_qua' });
    await dangKy('a');
    const bg = expoGia(ok);
    await guiPushCho(w.tdb.db, bat({ PUSH_LOAI: 'cv,bg' }), bg.f, BAN_NGAY);
    expect(bg.goi[0]![0]!.title).toBe('Khách đã phản hồi báo giá');
  });

  it('giờ yên lặng: giữ lại, sang 07:00 mới gửi', async () => {
    await dangKy('a');
    await tao('ch');
    const e = expoGia(ok);
    const cfg = bat({ PUSH_YEN_LANG: '21:00-07:00' });
    const dem = new Date('2026-12-08T23:00:00Z'); // 06:00 giờ Việt Nam
    expect((await guiPushCho(w.tdb.db, cfg, e.f, dem)).trong_gio_yen_lang).toBe(true);
    expect(e.goi).toHaveLength(0);
    const sang = new Date('2026-12-09T00:00:00Z'); // 07:00
    expect((await guiPushCho(w.tdb.db, cfg, e.f, sang)).da_gui).toBe(1);
  });

  it('DeviceNotRegistered xóa đúng token chết, token còn lại vẫn nhận', async () => {
    await dangKy('song');
    await dangKy('chet');
    await tao('cv');
    const e = expoGia(
      (tin) =>
        new Response(
          JSON.stringify({
            data: tin.map((t) =>
              t.to === tk('chet')
                ? {
                    status: 'error',
                    message: `${t.to} chết`,
                    details: { error: 'DeviceNotRegistered' },
                  }
                : { status: 'ok', id: 'x' },
            ),
          }),
          { status: 200 },
        ),
    );
    const kq = await guiPushCho(w.tdb.db, bat(), e.f, BAN_NGAY);
    expect(kq).toMatchObject({ da_gui: 1, token_chet: 1 });
    expect((await dsToken('NV1')).map((t) => t.token)).toEqual([tk('song')]);
  });

  it('mọi token chết → bỏ qua', async () => {
    await dangKy('chet');
    await tao('cv');
    const e = expoGia(
      (tin) =>
        new Response(
          JSON.stringify({
            data: tin.map(() => ({ status: 'error', details: { error: 'DeviceNotRegistered' } })),
          }),
          { status: 200 },
        ),
    );
    const kq = await guiPushCho(w.tdb.db, bat(), e.f, BAN_NGAY);
    expect(kq).toMatchObject({ da_gui: 0, bo_qua: 1, token_chet: 1 });
    expect(await dsToken('NV1')).toHaveLength(0);
    expect((await ds())[0]!.pushTrangThai).toBe('bo_qua');
  });

  it('Expo lỗi 503: thử lại có lùi, quá 3 lần thì lỗi; thông báo vẫn nguyên', async () => {
    await dangKy('a');
    await tao('cv');
    const e = expoGia(() => new Response('{}', { status: 503 }));
    let gio = BAN_NGAY;
    const kq1 = await guiPushCho(w.tdb.db, bat(), e.f, gio);
    expect(kq1).toMatchObject({ thu_lai: 1, ma_loi: { http_503: 1 } });
    // Chưa đủ 30 giây thì chưa thử lại.
    await guiPushCho(w.tdb.db, bat(), e.f, new Date(gio.getTime() + 5_000));
    expect(e.goi).toHaveLength(1);
    gio = new Date(gio.getTime() + 60_000);
    expect((await guiPushCho(w.tdb.db, bat(), e.f, gio)).thu_lai).toBe(1);
    gio = new Date(gio.getTime() + 300_000);
    expect((await guiPushCho(w.tdb.db, bat(), e.f, gio)).loi).toBe(1);
    const [r] = await ds();
    expect(r).toMatchObject({ pushTrangThai: 'loi', pushSoLan: 3 });
    expect(r!.tieuDe).toContain('Công việc CV1');
  });

  it('Expo sập hẳn (ném lỗi mạng) cũng không ném ra ngoài', async () => {
    await dangKy('a');
    await tao('cv');
    const f: FetchFn = async () => {
      throw new TypeError('fetch failed');
    };
    const kq = await guiPushCho(w.tdb.db, bat(), f, BAN_NGAY);
    expect(kq).toMatchObject({ thu_lai: 1, ma_loi: { mang: 1 } });
  });
});

describe('dọn token chết', () => {
  it('khóa tài khoản xóa token push của người đó', async () => {
    await dangKy('a');
    const r = await w.call('AD', 'POST', `/v1/user-accounts/${w.id.NV1}:lock`);
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    expect(await dsToken('NV1')).toHaveLength(0);
    await w.call('AD', 'POST', `/v1/user-accounts/${w.id.NV1}:unlock`);
  });

  it('jobs:daily xóa token lâu không thấy và đóng thông báo chờ quá hạn; chạy lại không đổi', async () => {
    await dangKy('cu');
    await dangKy('moi');
    await w.tdb.db
      .update(pushToken)
      .set({ lastSeenAt: sql`now() - interval '91 days'` })
      .where(eq(pushToken.token, tk('cu')));
    await tao('cv');
    await w.tdb.db
      .update(thongBao)
      .set({ createdAt: sql`now() - interval '25 hours'` })
      .where(eq(thongBao.userId, w.id.NV1!));
    const lan1 = await chayHangNgay(w.tdb.db);
    expect(lan1).toMatchObject({ push_token_het_han: 1, push_dong_qua_han: 1 });
    expect((await dsToken('NV1')).map((t) => t.token)).toEqual([tk('moi')]);
    expect((await ds())[0]!.pushTrangThai).toBe('bo_qua');
    const lan2 = await chayHangNgay(w.tdb.db);
    expect(lan2).toMatchObject({ push_token_het_han: 0, push_dong_qua_han: 0 });
  });
});
