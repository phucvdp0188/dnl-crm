/**
 * Phiên đăng nhập phía web (ADR-004): access token chỉ nằm trong bộ nhớ, refresh token nằm trong
 * cookie httpOnly. API xoay refresh token và thu hồi cả family khi token cũ bị dùng lại, nên mỗi
 * lúc chỉ được có một lần refresh: single-flight trong tab, Web Locks giữa các tab.
 */
import type { components } from '@dnl/contracts';

export type Me = components['schemas']['Me'];
export type PhienMoi = components['schemas']['Session'];

export interface KhoaTab {
  <T>(viec: () => Promise<T>): Promise<T>;
}

const khoaTrinhDuyet: KhoaTab = (viec) => {
  const locks = globalThis.navigator?.locks;
  return locks ? (locks.request('dnl-refresh', viec) as ReturnType<typeof viec>) : viec();
};

export interface TuyChonPhien {
  api: string;
  fetch?: typeof fetch;
  khoa?: KhoaTab;
}

export type TrangThaiPhien =
  { trang_thai: 'dang_tai' } | { trang_thai: 'khach' } | { trang_thai: 'da_dang_nhap'; me: Me };

export function taoPhien(tc: TuyChonPhien) {
  const goiFetch: typeof fetch = (...a) => (tc.fetch ?? globalThis.fetch)(...a);
  const khoa = tc.khoa ?? khoaTrinhDuyet;
  let token: string | null = null;
  let trangThai: TrangThaiPhien = { trang_thai: 'dang_tai' };
  let dangLamMoi: Promise<boolean> | null = null;
  const nguoiNghe = new Set<() => void>();

  const dat = (moi: TrangThaiPhien) => {
    trangThai = moi;
    for (const f of nguoiNghe) f();
  };

  function nhan(s: PhienMoi) {
    token = s.access_token;
    dat({ trang_thai: 'da_dang_nhap', me: s.user });
  }

  function xoa() {
    token = null;
    dat({ trang_thai: 'khach' });
  }

  /** Đổi refresh cookie lấy access token mới. `false` khi không còn phiên. */
  function lamMoi(): Promise<boolean> {
    dangLamMoi ??= khoa(async () => {
      const res = await goiFetch(`${tc.api}/v1/auth/refresh`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'content-type': 'application/json' },
        body: '{}',
      });
      if (res.ok) {
        nhan((await res.json()) as PhienMoi);
        return true;
      }
      // Lỗi máy chủ thì giữ phiên đang có, chỉ 401/403 mới coi là hết phiên.
      if (res.status === 401 || res.status === 403) xoa();
      else if (trangThai.trang_thai === 'dang_tai') xoa();
      return false;
    })
      .catch(() => {
        if (trangThai.trang_thai === 'dang_tai') xoa();
        return false;
      })
      .finally(() => {
        dangLamMoi = null;
      });
    return dangLamMoi;
  }

  /** `fetch` gắn Bearer; gặp 401 thì làm mới phiên rồi gửi lại đúng một lần. */
  async function fetchCoPhien(input: Request): Promise<Response> {
    const banSao = input.clone();
    const gui = (r: Request) => {
      if (token) r.headers.set('authorization', `Bearer ${token}`);
      return goiFetch(r);
    };
    const tokenDaDung = token;
    const res = await gui(input);
    const laAuth = /\/v1\/(auth\/(login|refresh|logout)|public\/)/.test(input.url);
    if (res.status !== 401 || laAuth) return res;
    // Yêu cầu khác có thể đã làm mới trong lúc chờ.
    if (token === tokenDaDung && !(await lamMoi())) return res;
    return gui(banSao);
  }

  return {
    nhan,
    xoa,
    lamMoi,
    fetch: fetchCoPhien,
    doc: () => trangThai,
    theoDoi(f: () => void) {
      nguoiNghe.add(f);
      return () => {
        nguoiNghe.delete(f);
      };
    },
  };
}

export type Phien = ReturnType<typeof taoPhien>;
