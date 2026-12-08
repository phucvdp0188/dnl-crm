import { describe, expect, it } from 'vitest';
import { khoBoNho } from './kho-token';
import { LoiApi } from './loi-api';
import { taoPhien } from './phien';

const API = 'http://api.test';
const me = (doi = false) => ({
  id: 'u1',
  actor_type: 'staff',
  must_change_password: doi,
  permissions: [],
});
const phienMoi = (n: number, doi = false) =>
  Response.json({
    access_token: `t${n}`,
    token_type: 'Bearer',
    expires_in: 900,
    refresh_token: `r${n}`,
    refresh_expires_at: '2099-01-01T00:00:00Z',
    user: me(doi),
  });

/** API giả: refresh token chỉ dùng được một lần (xoay vòng); dùng lại thì thu hồi cả family. */
function apiGia(opts: { refreshLoi?: number; mang?: boolean } = {}) {
  const dem = {
    refresh: 0,
    dangNhap: 0,
    logout: 0,
    goi: [] as (string | null)[],
    rtDaDung: [] as string[],
  };
  let hopLe = 'r0';
  let thuHoi = false;
  let accessHopLe: string | null = 't0';
  const phat = (n: number, doi = false) => {
    accessHopLe = `t${n}`;
    return phienMoi(n, doi);
  };
  const fetchGia: typeof fetch = async (input, init) => {
    if (opts.mang) throw new TypeError('Network request failed');
    const req = input instanceof Request ? input : new Request(String(input), init);
    const url = req.url;
    if (url.endsWith('/v1/auth/login')) {
      dem.dangNhap++;
      const b = (await req.json()) as { username: string; password: string; client: string };
      if (b.password !== 'dung' || b.client !== 'mobile') {
        return Response.json(
          { code: 'invalid_credentials', detail: 'Sai tên đăng nhập hoặc mật khẩu.' },
          { status: 401 },
        );
      }
      hopLe = 'r1';
      return phat(1);
    }
    if (url.endsWith('/v1/auth/refresh')) {
      dem.refresh++;
      await new Promise((r) => setTimeout(r, 5));
      if (opts.refreshLoi) return new Response('{}', { status: opts.refreshLoi });
      const b = (await req.json()) as { refresh_token: string };
      dem.rtDaDung.push(b.refresh_token);
      if (thuHoi || b.refresh_token !== hopLe) {
        thuHoi = true;
        return new Response('{}', { status: 401 });
      }
      const n = Number(hopLe.slice(1)) + 1;
      hopLe = `r${n}`;
      return phat(n);
    }
    if (url.endsWith('/v1/auth/logout')) {
      dem.logout++;
      return new Response(null, { status: 204 });
    }
    const auth = req.headers.get('authorization');
    dem.goi.push(auth);
    const body = req.method === 'POST' ? await req.text() : '';
    return auth === `Bearer ${accessHopLe}`
      ? new Response(body || 'ok')
      : new Response('{}', { status: 401 });
  };
  return {
    dem,
    fetchGia,
    /** Access token hiện có hết hạn; refresh token vẫn dùng được. */
    hetHanAccess: () => {
      accessHopLe = null;
    },
    /** Phiên bị thu hồi phía máy chủ (family bị hủy). */
    thuHoiPhien: () => {
      thuHoi = true;
      accessHopLe = null;
    },
  };
}

const tao = (kho = khoBoNho('r0'), a = apiGia()) => ({
  kho,
  a,
  p: taoPhien({ api: API, kho, fetch: a.fetchGia }),
});

describe('khởi động', () => {
  it('không có refresh token thì là khách', async () => {
    const { p, a } = tao(khoBoNho(null));
    await p.khoiDong();
    expect(p.doc().trang_thai).toBe('khach');
    expect(a.dem.refresh).toBe(0);
  });

  it('có refresh token thì đổi lấy phiên và lưu token mới', async () => {
    const { p, kho } = tao();
    await p.khoiDong();
    expect(p.doc().trang_thai).toBe('da_dang_nhap');
    expect(kho.gia_tri()).toBe('r1');
  });

  it('401 khi refresh: xóa kho và về khách', async () => {
    const { p, kho } = tao(khoBoNho('r0'), apiGia({ refreshLoi: 401 }));
    await p.khoiDong();
    expect(p.doc().trang_thai).toBe('khach');
    expect(kho.gia_tri()).toBeNull();
  });

  it('mất mạng lúc mở app: báo lỗi khởi động, KHÔNG xóa refresh token', async () => {
    const { p, kho } = tao(khoBoNho('r0'), apiGia({ mang: true }));
    await p.khoiDong();
    expect(p.doc().trang_thai).toBe('loi_khoi_dong');
    expect(kho.gia_tri()).toBe('r0');
  });

  it('máy chủ lỗi 503 lúc mở app: giữ token, cho thử lại', async () => {
    const { p, kho } = tao(khoBoNho('r0'), apiGia({ refreshLoi: 503 }));
    await p.khoiDong();
    expect(p.doc().trang_thai).toBe('loi_khoi_dong');
    expect(kho.gia_tri()).toBe('r0');
  });
});

describe('đăng nhập, đăng xuất', () => {
  it('đăng nhập gửi client=mobile, lưu refresh token', async () => {
    const { p, kho } = tao(khoBoNho(null));
    await p.khoiDong();
    await p.dangNhap('an', 'dung');
    expect(p.doc().trang_thai).toBe('da_dang_nhap');
    expect(kho.gia_tri()).toBe('r1');
  });

  it('sai mật khẩu ném LoiApi với câu của máy chủ, vẫn là khách', async () => {
    const { p } = tao(khoBoNho(null));
    await p.khoiDong();
    const loi = await p.dangNhap('an', 'sai').catch((e: unknown) => e);
    expect(loi).toBeInstanceOf(LoiApi);
    expect((loi as LoiApi).message).toBe('Sai tên đăng nhập hoặc mật khẩu.');
    expect(p.doc().trang_thai).toBe('khach');
  });

  it('mất mạng khi đăng nhập ném lỗi mat_ket_noi', async () => {
    const { p } = tao(khoBoNho(null), apiGia({ mang: true }));
    await p.khoiDong();
    const loi = (await p.dangNhap('an', 'dung').catch((e: unknown) => e)) as LoiApi;
    expect(loi.code).toBe('mat_ket_noi');
  });

  it('đăng xuất thu hồi phía máy chủ và xóa kho', async () => {
    const { p, kho, a } = tao();
    await p.khoiDong();
    await p.dangXuat();
    expect(a.dem.logout).toBe(1);
    expect(kho.gia_tri()).toBeNull();
    expect(p.doc().trang_thai).toBe('khach');
  });

  it('đăng xuất lúc mất mạng vẫn xóa phiên ở máy', async () => {
    const kho = khoBoNho('r0');
    const p = taoPhien({
      api: API,
      kho,
      fetch: (async () => {
        throw new TypeError('offline');
      }) as typeof fetch,
    });
    await p.dangXuat();
    expect(kho.gia_tri()).toBeNull();
    expect(p.doc().trang_thai).toBe('khach');
  });

  it('báo cho người nghe mỗi lần đổi trạng thái', async () => {
    const { p } = tao(khoBoNho(null));
    let dem = 0;
    const huy = p.theoDoi(() => dem++);
    await p.khoiDong();
    huy();
    await p.dangNhap('an', 'dung');
    expect(dem).toBeGreaterThan(0);
    const sau = dem;
    await p.dangXuat();
    expect(dem).toBe(sau);
  });
});

describe('yêu cầu có phiên', () => {
  const goi = (p: ReturnType<typeof tao>['p'], path = '/v1/me') =>
    p.fetch(new Request(`${API}${path}`));

  it('gắn Bearer của phiên hiện tại', async () => {
    const { p, a } = tao(khoBoNho(null));
    await p.khoiDong();
    await p.dangNhap('an', 'dung');
    expect((await goi(p)).status).toBe(200);
    expect(a.dem.goi.at(-1)).toBe('Bearer t1');
    expect(a.dem.refresh).toBe(0);
  });

  it('access token hết hạn: refresh một lần rồi gửi lại, ra dữ liệu', async () => {
    const { p, a, kho } = tao(khoBoNho(null));
    await p.khoiDong();
    await p.dangNhap('an', 'dung');
    a.hetHanAccess();
    const res = await goi(p);
    expect(res.status).toBe(200);
    expect(a.dem.refresh).toBe(1);
    expect(kho.gia_tri()).toBe('r2');
  });

  it('nhiều yêu cầu cùng lúc gặp 401: đúng một lần refresh, không dùng lại token đã xoay', async () => {
    const { p, a } = tao(khoBoNho(null));
    await p.khoiDong();
    await p.dangNhap('an', 'dung');
    a.hetHanAccess();
    const kq = await Promise.all([goi(p), goi(p), goi(p), goi(p)]);
    expect(kq.map((r) => r.status)).toEqual([200, 200, 200, 200]);
    expect(a.dem.refresh).toBe(1);
    expect(new Set(a.dem.rtDaDung).size).toBe(a.dem.rtDaDung.length);
  });

  it('phiên bị thu hồi: refresh bị từ chối, xóa kho, về khách, không thử vô hạn', async () => {
    const { p, a, kho } = tao(khoBoNho(null));
    await p.khoiDong();
    await p.dangNhap('an', 'dung');
    a.thuHoiPhien();
    const res = await goi(p);
    expect(res.status).toBe(401);
    expect(a.dem.refresh).toBe(1);
    expect(p.doc().trang_thai).toBe('khach');
    expect(kho.gia_tri()).toBeNull();
  });

  it('mất mạng khi refresh giữa phiên: không đăng xuất, giữ refresh token', async () => {
    let mang = true;
    const goc = apiGia();
    const kho = khoBoNho('r0');
    const p = taoPhien({
      api: API,
      kho,
      fetch: ((i: RequestInfo | URL, init?: RequestInit) => {
        const url = i instanceof Request ? i.url : String(i);
        if (!mang && url.endsWith('/v1/auth/refresh')) throw new TypeError('offline');
        return goc.fetchGia(i, init);
      }) as typeof fetch,
    });
    await p.khoiDong();
    mang = false;
    goc.hetHanAccess();
    const res = await p.fetch(new Request(`${API}/v1/me`));
    expect(res.status).toBe(401);
    expect(p.doc().trang_thai).toBe('da_dang_nhap');
    expect(kho.gia_tri()).toBe('r1');
  });

  it('không refresh cho chính các endpoint auth', async () => {
    const { p, a } = tao(khoBoNho(null));
    await p.khoiDong();
    const res = await p.fetch(
      new Request(`${API}/v1/auth/login`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ username: 'an', password: 'sai', client: 'mobile' }),
      }),
    );
    expect(res.status).toBe(401);
    expect(a.dem.refresh).toBe(0);
  });
});

describe('đổi mật khẩu', () => {
  it('nhận phiên mới và lưu refresh token mới, hết must_change_password', async () => {
    const kho = khoBoNho(null);
    const fetchGia: typeof fetch = async (input) => {
      const req = input as Request;
      if (req.url.endsWith('/v1/auth/login')) return phienMoi(1, true);
      if (req.url.endsWith('/v1/auth/change-password')) {
        const b = (await req.json()) as { client: string; new_password: string };
        return b.client === 'mobile' && req.headers.get('authorization') === 'Bearer t1'
          ? phienMoi(2, false)
          : new Response('{}', { status: 400 });
      }
      return new Response('{}', { status: 404 });
    };
    const p = taoPhien({ api: API, kho, fetch: fetchGia });
    await p.khoiDong();
    await p.dangNhap('an', 'tam');
    const s1 = p.doc();
    expect(s1.trang_thai === 'da_dang_nhap' && s1.me.must_change_password).toBe(true);
    await p.doiMatKhau('tam', 'mat-khau-moi-1');
    const s2 = p.doc();
    expect(s2.trang_thai === 'da_dang_nhap' && s2.me.must_change_password).toBe(false);
    expect(kho.gia_tri()).toBe('r2');
  });

  it('sai mật khẩu cũ: ném LoiApi, giữ phiên', async () => {
    const fetchGia: typeof fetch = async (input) => {
      const req = input as Request;
      if (req.url.endsWith('/v1/auth/login')) return phienMoi(1, true);
      return Response.json(
        { code: 'wrong_old_password', detail: 'Mật khẩu hiện tại không đúng.' },
        { status: 400 },
      );
    };
    const p = taoPhien({ api: API, kho: khoBoNho(null), fetch: fetchGia });
    await p.dangNhap('an', 'tam');
    const loi = (await p.doiMatKhau('x', 'mat-khau-moi-1').catch((e: unknown) => e)) as LoiApi;
    expect(loi.message).toBe('Mật khẩu hiện tại không đúng.');
    expect(p.doc().trang_thai).toBe('da_dang_nhap');
  });
});

describe('mở app khi mất mạng với hồ sơ đã lưu (offline)', () => {
  const khoMeGia = (dau: ReturnType<typeof me> | null) => {
    let v = dau as never as import('./phien').Me | null;
    return {
      doc: async () => v,
      ghi: async (m: import('./phien').Me) => {
        v = m;
      },
      xoa: async () => {
        v = null;
      },
      gia_tri: () => v,
    };
  };
  const taoOff = (khoMe: ReturnType<typeof khoMeGia>, a = apiGia({ mang: true })) => ({
    khoMe,
    p: taoPhien({ api: API, kho: khoBoNho('r0'), khoMe, fetch: a.fetchGia }),
  });

  it('mất mạng + có hồ sơ nhân viên: vào app, giữ refresh token', async () => {
    const { p } = taoOff(khoMeGia(me()));
    await p.khoiDong();
    expect(p.doc().trang_thai).toBe('da_dang_nhap');
  });

  it('mất mạng + hồ sơ buộc đổi mật khẩu hoặc không có hồ sơ: vẫn là lỗi khởi động', async () => {
    const a = taoOff(khoMeGia(me(true)));
    await a.p.khoiDong();
    expect(a.p.doc().trang_thai).toBe('loi_khoi_dong');
    const b = taoOff(khoMeGia(null));
    await b.p.khoiDong();
    expect(b.p.doc().trang_thai).toBe('loi_khoi_dong');
  });

  it('401 khi refresh vẫn là khách và xóa hồ sơ đã lưu', async () => {
    const khoMe = khoMeGia(me());
    const { p } = taoOff(khoMe, apiGia({ refreshLoi: 401 }));
    await p.khoiDong();
    expect(p.doc().trang_thai).toBe('khach');
    expect(khoMe.gia_tri()).toBeNull();
  });

  it('đăng nhập hay làm mới thành công thì lưu hồ sơ; đăng xuất xóa', async () => {
    const khoMe = khoMeGia(null);
    const a = apiGia();
    const p = taoPhien({ api: API, kho: khoBoNho('r0'), khoMe, fetch: a.fetchGia });
    await p.khoiDong();
    expect(khoMe.gia_tri()).not.toBeNull();
    await p.dangXuat();
    expect(khoMe.gia_tri()).toBeNull();
  });
});
