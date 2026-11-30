import { describe, expect, it } from 'vitest';
import { taoPhien } from './phien';

const API = 'http://api.test';
const phienMoi = (token: string) =>
  Response.json({
    access_token: token,
    token_type: 'Bearer',
    expires_in: 900,
    refresh_expires_at: '2099-01-01T00:00:00Z',
    user: { id: 'u1', permissions: [] },
  });

/** API giả: chỉ nhận token mới nhất, đếm số lần refresh. */
function apiGia(conPhien = true) {
  const dem = { refresh: 0, goi: [] as (string | null)[] };
  const fetchGia: typeof fetch = async (input) => {
    const url = input instanceof Request ? input.url : String(input);
    if (url.endsWith('/v1/auth/refresh')) {
      dem.refresh++;
      await new Promise((r) => setTimeout(r, 5));
      return conPhien ? phienMoi(`t${dem.refresh}`) : new Response('{}', { status: 401 });
    }
    const req = input as Request;
    const auth = req.headers.get('authorization');
    dem.goi.push(auth);
    const body = req.method === 'POST' ? await req.text() : '';
    return auth === `Bearer t${dem.refresh}` && dem.refresh > 0
      ? new Response(body || 'ok')
      : new Response('{}', { status: 401 });
  };
  return { dem, fetchGia };
}

const khongKhoa = <T>(viec: () => Promise<T>) => viec();

describe('taoPhien', () => {
  it('nhiều yêu cầu 401 cùng lúc chỉ refresh một lần rồi gửi lại', async () => {
    const { dem, fetchGia } = apiGia();
    const p = taoPhien({ api: API, fetch: fetchGia, khoa: khongKhoa });
    const kq = await Promise.all(
      [1, 2, 3].map((i) => p.fetch(new Request(`${API}/v1/leads?i=${i}`))),
    );
    expect(kq.map((r) => r.status)).toEqual([200, 200, 200]);
    expect(dem.refresh).toBe(1);
    expect(p.doc().trang_thai).toBe('da_dang_nhap');
  });

  it('gửi lại giữ nguyên nội dung POST', async () => {
    const { fetchGia } = apiGia();
    const p = taoPhien({ api: API, fetch: fetchGia, khoa: khongKhoa });
    const res = await p.fetch(new Request(`${API}/v1/leads`, { method: 'POST', body: 'noi-dung' }));
    expect(await res.text()).toBe('noi-dung');
  });

  it('hết phiên thì trả 401 và chuyển sang khách, không lặp', async () => {
    const { dem, fetchGia } = apiGia(false);
    const p = taoPhien({ api: API, fetch: fetchGia, khoa: khongKhoa });
    const res = await p.fetch(new Request(`${API}/v1/leads`));
    expect(res.status).toBe(401);
    expect(dem).toMatchObject({ refresh: 1, goi: [null] });
    expect(p.doc().trang_thai).toBe('khach');
  });

  it('401 của đăng nhập và trang công khai không kích hoạt refresh', async () => {
    const { dem, fetchGia } = apiGia();
    const p = taoPhien({ api: API, fetch: fetchGia, khoa: khongKhoa });
    await p.fetch(new Request(`${API}/v1/auth/login`, { method: 'POST', body: '{}' }));
    await p.fetch(new Request(`${API}/v1/public/quotes/abc`));
    expect(dem.refresh).toBe(0);
  });
});
