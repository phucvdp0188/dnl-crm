import { describe, expect, it } from 'vitest';
import {
  chia_lo,
  cho_truoc_lan_ke_giay,
  gui_lo,
  tao_tin_push,
  trong_gio_yen_lang,
  type FetchFn,
} from './expo-client.js';

const UUID = '0b3f6a52-1c2d-4e5f-8a9b-1234567890ab';
const TOKEN = 'ExponentPushToken[abc_def-123]';
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

describe('tao_tin_push', () => {
  it('tiêu đề cố định theo loại, data chỉ có loại và đường dẫn id', () => {
    const t = tao_tin_push(TOKEN, 'cv', `tasks/${UUID}`);
    expect(t.title).toBe('Bạn có công việc mới');
    expect(t.data).toEqual({ loai: 'cv', link: `tasks/${UUID}` });
    expect(Object.keys(t).sort()).toEqual(['data', 'priority', 'sound', 'title', 'to', 'ttl']);
  });

  it('link lạ (không phải loại/uuid) bị bỏ, không lọt dữ liệu khách vào data', () => {
    expect(tao_tin_push(TOKEN, 'ch', 'leads?q=Nguyen Van A').data.link).toBeNull();
    expect(tao_tin_push(TOKEN, 'ch', 'leads').data.link).toBeNull();
    expect(tao_tin_push(TOKEN, 'khong-biet', null).title).toBe('Bạn có thông báo mới');
  });
});

describe('chia_lo', () => {
  it('tối đa 100 tin mỗi lô', () => {
    const lo = chia_lo(Array.from({ length: 250 }, (_, i) => i));
    expect(lo.map((l) => l.length)).toEqual([100, 100, 50]);
    expect(chia_lo([])).toEqual([]);
  });
});

describe('trong_gio_yen_lang (giờ Việt Nam = UTC+7)', () => {
  const luc = (gio: number, phut = 0) => new Date(Date.UTC(2026, 11, 9, gio - 7, phut));
  it('qua nửa đêm: 21:00 đến trước 07:00', () => {
    expect(trong_gio_yen_lang(luc(20, 59), '21:00-07:00')).toBe(false);
    expect(trong_gio_yen_lang(luc(21), '21:00-07:00')).toBe(true);
    expect(trong_gio_yen_lang(luc(23, 30), '21:00-07:00')).toBe(true);
    expect(trong_gio_yen_lang(luc(2), '21:00-07:00')).toBe(true);
    expect(trong_gio_yen_lang(luc(6, 59), '21:00-07:00')).toBe(true);
    expect(trong_gio_yen_lang(luc(7), '21:00-07:00')).toBe(false);
  });
  it('trong một ngày và rỗng', () => {
    expect(trong_gio_yen_lang(luc(12), '12:00-13:00')).toBe(true);
    expect(trong_gio_yen_lang(luc(13), '12:00-13:00')).toBe(false);
    expect(trong_gio_yen_lang(luc(3), '')).toBe(false);
  });
});

describe('cho_truoc_lan_ke_giay', () => {
  it('lùi dần', () => {
    expect([0, 1, 2, 3].map(cho_truoc_lan_ke_giay)).toEqual([0, 30, 120, 600]);
  });
});

describe('gui_lo', () => {
  const cau_hinh = { url: 'http://expo.test/send', accessToken: 'bi-mat' };
  const tin = [tao_tin_push(TOKEN, 'cv', null), tao_tin_push(TOKEN, 'ch', null)];

  it('ok: đọc ticket, gửi Bearer khi có access token', async () => {
    let init: RequestInit | undefined;
    const f: FetchFn = async (_u, i) => {
      init = i;
      return json(200, {
        data: [
          { status: 'ok', id: 'x' },
          { status: 'error', details: { error: 'DeviceNotRegistered' } },
        ],
      });
    };
    const r = await gui_lo(cau_hinh, tin, f);
    expect(r).toEqual({
      loai: 'ok',
      tickets: [{ status: 'ok' }, { status: 'error', details: { error: 'DeviceNotRegistered' } }],
    });
    expect((init!.headers as Record<string, string>).authorization).toBe('Bearer bi-mat');
    expect(JSON.parse(init!.body as string)).toHaveLength(2);
  });

  it('429, 5xx, lỗi mạng → thử lại; 4xx, phản hồi sai → lỗi; mã không chứa nội dung', async () => {
    const mau = (f: FetchFn) => gui_lo(cau_hinh, tin, f);
    expect(await mau(async () => json(429, {}))).toEqual({ loai: 'thu_lai', ma: 'http_429' });
    expect(await mau(async () => json(503, { errors: [TOKEN] }))).toEqual({
      loai: 'thu_lai',
      ma: 'http_503',
    });
    expect(
      await mau(async () => {
        throw new TypeError(`fetch failed ${TOKEN}`);
      }),
    ).toEqual({ loai: 'thu_lai', ma: 'mang' });
    expect(await mau(async () => json(400, { errors: [TOKEN] }))).toEqual({
      loai: 'loi',
      ma: 'http_400',
    });
    expect(await mau(async () => json(200, { data: [] }))).toEqual({
      loai: 'loi',
      ma: 'phan_hoi_sai',
    });
    expect(await mau(async () => new Response('khong phai json', { status: 200 }))).toEqual({
      loai: 'loi',
      ma: 'phan_hoi_sai',
    });
  });
});
