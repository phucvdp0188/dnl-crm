/**
 * Phiên đăng nhập phía mobile (ADR-004): access token chỉ nằm trong bộ nhớ, refresh token nằm trong
 * SecureStore. API xoay refresh token và thu hồi cả family khi token cũ bị dùng lại, nên mỗi lúc
 * chỉ được có một lần refresh (single-flight), và token mới được lưu NGAY khi nhận, trước khi dùng.
 */
import type { components } from '@dnl/contracts';
import type { KhoToken } from './kho-token';
import { doiThuLaiSau, LoiApi, MAT_KET_NOI, thanhLoi } from './loi-api';

export type Me = components['schemas']['Me'];
export type PhienMoi = components['schemas']['Session'];

/** Bản lưu hồ sơ người dùng ở máy (S6b offline): để mở app khi mất mạng vẫn vào được và xem dữ liệu đã lưu. */
export interface KhoMe {
  doc(): Promise<Me | null>;
  ghi(me: Me): Promise<void>;
  xoa(): Promise<void>;
}

export interface TuyChonPhien {
  api: string;
  kho: KhoToken;
  khoMe?: KhoMe;
  fetch?: typeof fetch;
}

export type TrangThaiPhien =
  | { trang_thai: 'dang_tai' }
  /** Mở app lúc mất mạng hoặc máy chủ lỗi: còn refresh token nên không bắt đăng nhập lại. */
  | { trang_thai: 'loi_khoi_dong' }
  | { trang_thai: 'khach' }
  | { trang_thai: 'da_dang_nhap'; me: Me };

const LA_AUTH = /\/v1\/(auth\/(login|refresh|logout)|public\/)/;

export function taoPhien(tc: TuyChonPhien) {
  const goiFetch: typeof fetch = (...a) => (tc.fetch ?? globalThis.fetch)(...a);
  let token: string | null = null;
  let refreshToken: string | null = null;
  let trangThai: TrangThaiPhien = { trang_thai: 'dang_tai' };
  let dangLamMoi: Promise<boolean> | null = null;
  const nguoiNghe = new Set<() => void>();

  const dat = (moi: TrangThaiPhien) => {
    trangThai = moi;
    for (const f of nguoiNghe) f();
  };

  /** Nhận phiên mới: lưu refresh token trước, rồi mới cho dùng access token. */
  async function nhan(s: PhienMoi) {
    if (s.refresh_token) {
      refreshToken = s.refresh_token;
      try {
        await tc.kho.ghi(s.refresh_token);
      } catch {
        // Không lưu được thì phiên này vẫn dùng tiếp trong bộ nhớ; lần mở app sau sẽ phải đăng nhập lại.
      }
    }
    token = s.access_token;
    dat({ trang_thai: 'da_dang_nhap', me: s.user });
    await tc.khoMe?.ghi(s.user).catch(() => undefined);
  }

  /**
   * Mở app lúc mất mạng hoặc máy chủ lỗi: nếu còn hồ sơ nhân viên đã lưu và không bị buộc đổi mật khẩu thì vào
   * app không có access token. Yêu cầu đầu tiên bị 401 sẽ tự làm mới phiên khi có mạng trở lại.
   */
  async function vaoNgoaiTuyen(): Promise<boolean> {
    if (trangThai.trang_thai !== 'dang_tai' || !tc.khoMe) return false;
    const me = await tc.khoMe.doc().catch(() => null);
    if (!me || me.actor_type !== 'staff' || me.must_change_password) return false;
    dat({ trang_thai: 'da_dang_nhap', me });
    return true;
  }

  async function xoa() {
    token = null;
    refreshToken = null;
    try {
      await tc.kho.xoa();
    } catch {
      // Xóa kho lỗi vẫn phải đăng xuất khỏi bộ nhớ.
    }
    await tc.khoMe?.xoa().catch(() => undefined);
    dat({ trang_thai: 'khach' });
  }

  /** Đổi refresh token lấy access token mới. `false` khi không còn phiên hoặc không liên lạc được. */
  function lamMoi(): Promise<boolean> {
    dangLamMoi ??= (async () => {
      const rt = refreshToken ?? (await tc.kho.doc());
      if (!rt) {
        await xoa();
        return false;
      }
      const res = await goiFetch(`${tc.api}/v1/auth/refresh`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ refresh_token: rt }),
      });
      if (res.ok) {
        await nhan((await res.json()) as PhienMoi);
        return true;
      }
      // Chỉ 401/403 mới là hết phiên; lỗi máy chủ thì giữ phiên và kho token.
      if (res.status === 401 || res.status === 403) await xoa();
      else if (!(await vaoNgoaiTuyen()) && trangThai.trang_thai === 'dang_tai') {
        dat({ trang_thai: 'loi_khoi_dong' });
      }
      return false;
    })()
      .catch(async () => {
        if (!(await vaoNgoaiTuyen()) && trangThai.trang_thai === 'dang_tai') {
          dat({ trang_thai: 'loi_khoi_dong' });
        }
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
    if (res.status !== 401 || LA_AUTH.test(input.url)) return res;
    // Yêu cầu khác có thể đã làm mới trong lúc chờ.
    if (token === tokenDaDung && !(await lamMoi())) return res;
    return gui(banSao);
  }

  async function goiAuth(duong: string, body: unknown, bearer = false): Promise<PhienMoi> {
    let res: Response;
    try {
      const req = new Request(`${tc.api}${duong}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      });
      res = await (bearer ? fetchCoPhien(req) : goiFetch(req));
    } catch {
      throw new LoiApi(0, 'mat_ket_noi', MAT_KET_NOI);
    }
    if (!res.ok) {
      const loi: unknown = await res.json().catch(() => null);
      throw thanhLoi(loi, res.status, doiThuLaiSau(res));
    }
    return (await res.json()) as PhienMoi;
  }

  return {
    /** Mở app: có refresh token thì đổi lấy phiên, không thì về màn hình đăng nhập. */
    async khoiDong() {
      dat({ trang_thai: 'dang_tai' });
      const rt = await tc.kho.doc().catch(() => null);
      if (!rt) {
        dat({ trang_thai: 'khach' });
        return;
      }
      refreshToken = rt;
      await lamMoi();
    },
    async dangNhap(username: string, password: string) {
      await nhan(await goiAuth('/v1/auth/login', { username, password, client: 'mobile' }));
    },
    async doiMatKhau(matKhauCu: string, matKhauMoi: string) {
      await nhan(
        await goiAuth(
          '/v1/auth/change-password',
          { old_password: matKhauCu, new_password: matKhauMoi, client: 'mobile' },
          true,
        ),
      );
    },
    async dangXuat() {
      const rt = refreshToken ?? (await tc.kho.doc().catch(() => null));
      if (rt) {
        // Thu hồi phía máy chủ nếu được; lỗi mạng không cản việc đăng xuất ở máy.
        await goiAuth('/v1/auth/logout', { refresh_token: rt }).catch(() => null);
      }
      await xoa();
    },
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
